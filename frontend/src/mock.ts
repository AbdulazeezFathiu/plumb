/* In-memory fake of the Plumb API, for VITE_MOCK=1.
 *
 * Answers with real Response objects so api.ts runs the same code path as in
 * production. The evidence chain is a real sha256 chain (WebCrypto), so the
 * verify button and the hashes on screen behave the way the backend's do.
 *
 * Knobs, read once from the URL and remembered for the tab:
 *   ?mock=out      start signed out
 *   ?mock=noplan   signed in, no plan chosen yet (plan "none")
 *   ?mock=billing503  checkout answers 503 "billing not configured"
 *   ?mock=reset    back to the default (signed in, Founding plan)
 */
import type {
  CalendarItem,
  Channel,
  Decision,
  EvidenceEvent,
  Finding,
  Firm,
  Promoter,
  Review,
  RosterFirm,
  ScanResult,
  User,
  Vendor,
} from './api';

const flags = (() => {
  let stored: Record<string, boolean> = {};
  try {
    stored = JSON.parse(sessionStorage.getItem('plumb-mock') || '{}');
  } catch {
    /* ignore */
  }
  const q = new URLSearchParams(location.search).get('mock');
  if (q === 'reset') stored = {};
  if (q === 'out') stored.out = true;
  if (q === 'noplan') stored.noplan = true;
  if (q === 'billing503') stored.billing503 = true;
  try {
    sessionStorage.setItem('plumb-mock', JSON.stringify(stored));
  } catch {
    /* ignore */
  }
  return stored;
})();

/* ------------------------------------------------------------- utilities */

async function sha256(s: string): Promise<string> {
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback for non-secure contexts: not sha256, but stable and 64 hex chars.
  let h1 = 0x811c9dc5;
  let out = '';
  for (let r = 0; r < 8; r++) {
    for (let i = 0; i < s.length; i++) h1 = Math.imul(h1 ^ s.charCodeAt(i) ^ r, 16777619);
    out += (h1 >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}';
}

const iso = (d: Date) => d.toISOString();
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const ago = (days: number, hours = 10) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hours, 14, 0, 0);
  return iso(d);
};

const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? null : JSON.stringify(data), {
    status: data === undefined && status === 200 ? 204 : status,
    headers: { 'Content-Type': 'application/json' },
  });
const err = (status: number, detail: string) => json({ detail }, status);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let nextId = 100;
const id = () => String(nextId++);

/* --------------------------------------------------------- the rule pass */

const RULES: { re: RegExp; f: Omit<Finding, 'excerpt' | 'location'> }[] = [
  {
    re: /\b(best|top[- ]rated|#1|number one|guaranteed?|risk[- ]free|no risk|beat the market)\b/i,
    f: {
      rule_id: 'GP-1',
      severity: 'high',
      title: 'Unsubstantiated superlative or guarantee',
      detail:
        'Claims like "best", "guaranteed" or "beat the market" must be substantiated or removed. Keep the substantiation in your records, or rewrite the sentence as a plain description of the service.',
      citation: 'Rule 206(4)-1(a)(1)-(2); Risk Alert 17 Apr 2024',
    },
  },
  {
    re: /(five star wealth manager|forbes|barron'?s|best-in-state|top advisor|award)/i,
    f: {
      rule_id: 'TR-1',
      severity: 'high',
      title: 'Rating shown without its date',
      detail: 'State the date the rating was given and the period of time it is based on, next to the rating itself.',
      citation: 'Rule 206(4)-1(c)(2)(i); Risk Alert 16 Dec 2025',
    },
  },
  {
    re: /(five star wealth manager|forbes|barron'?s|best-in-state|top advisor|award)/i,
    f: {
      rule_id: 'TR-3',
      severity: 'medium',
      title: 'Rating without the identity of who created it',
      detail: 'Name the third party that created and tabulated the rating, and whether you paid to obtain or use it.',
      citation: 'Rule 206(4)-1(c)(2)(ii); Risk Alert 16 Dec 2025',
    },
  },
  {
    re: /("[^"]{20,}"\s*[-,]\s*[A-Z][a-z]+|testimonial|our clients say|what clients say|google reviews?|★|stars?\b)/i,
    f: {
      rule_id: 'TE-1',
      severity: 'high',
      title: 'Testimonial without client status disclosure',
      detail:
        'Add a clear and prominent statement next to the testimonial that the person is a current client, and whether they were paid or received anything for it.',
      citation: 'Rule 206(4)-1(b)(1)(i); Risk Alert 16 Dec 2025',
    },
  },
  {
    re: /\b(gross of fees|returned \d+%|\d+(\.\d+)?% (annual|return))/i,
    f: {
      rule_id: 'PF-1',
      severity: 'medium',
      title: 'Performance without net-of-fee figures',
      detail: 'Show net performance with at least equal prominence, calculated over the same period and method as any gross figure.',
      citation: 'Rule 206(4)-1(d)(1)',
    },
  },
  {
    re: /\b(SEC[- ](approved|endorsed|certified))\b/i,
    f: {
      rule_id: 'GP-3',
      severity: 'high',
      title: 'Implies SEC approval',
      detail: 'Registration with the SEC does not imply approval or skill. Remove the phrase.',
      citation: 'Rule 206(4)-1(a)(3); Advisers Act s.208(a)',
    },
  },
];

function reviewText(text: string, channel: Channel): Finding[] {
  const out: Finding[] = [];
  for (const { re, f } of RULES) {
    const m = text.match(re);
    if (!m || m.index === undefined) continue;
    const start = Math.max(0, m.index - 80);
    const excerpt = (start > 0 ? '…' : '') + text.slice(start, m.index + m[0].length + 120).trim() + '…';
    out.push({ ...f, excerpt: excerpt.slice(0, 300), location: channel === 'website' ? 'page body' : 'paragraph 1' });
  }
  if (channel === 'website' && !/form crs|relationship summary/i.test(text)) {
    out.push({
      rule_id: 'RD-1',
      severity: 'medium',
      title: 'No visible link to Form CRS',
      detail: 'A retail-facing adviser must post the relationship summary prominently on its public website, in a way that is easy to find.',
      citation: 'Form CRS instructions, General Instruction 8; Rule 204-5',
      excerpt: null,
      location: null,
    });
  }
  return out;
}

/* ----------------------------------------------------------------- state */

const user: User = { id: 1, email: 'dana@harborlinewealth.com', name: 'Dana Whitfield' };
let firm: Firm = {
  id: 1,
  name: 'Harborline Wealth Partners LLC',
  crd: '318842',
  website: 'https://harborlinewealth.com',
  city: 'Portland',
  state: 'ME',
  registration: 'sec',
  fiscal_year_end: '12-31',
  has_retail_clients: true,
  files_13f: false,
  has_private_funds: false,
  has_custody: true,
  iar_ce_state: true,
  plan: flags.noplan ? 'none' : 'founding',
  plan_status: flags.noplan ? 'none' : 'active',
  plan_renews_at: flags.noplan ? null : day(320),
  created_at: ago(46),
};
let signedIn = !flags.out;
let foundingRemaining = 17;

const chain: EvidenceEvent[] = [];
async function append(kind: string, summary: string, payload: Record<string, unknown>, at?: string) {
  const prev = chain.length ? chain[chain.length - 1].hash : '0'.repeat(64);
  const created_at = at ?? iso(new Date());
  const event = { seq: chain.length + 1, created_at, kind, summary, actor: user.email, payload };
  const hash = await sha256(prev + canonical(event));
  const full: EvidenceEvent = { ...event, prev_hash: prev, hash };
  chain.push(full);
  return full;
}

const SAMPLE_HOME = `Harborline Wealth Partners is Portland's top-rated fee-only adviser. Named a Five Star Wealth Manager, we help families retire with confidence.

"Dana rebuilt our plan after my husband passed. I sleep at night again." - Margaret, Cape Elizabeth

Our balanced strategy returned 11.2% annual over the last five years.`;

const SAMPLE_NEWS = `October letter. Markets moved sideways this quarter while bond yields eased. We rebalanced client portfolios back to target and harvested losses where it made sense. Nothing here is a recommendation to buy or sell any security. Our Form CRS is available at harborlinewealth.com/crs.`;

const SAMPLE_LINKEDIN = `Proud to share that Harborline was featured in Forbes this month. Thank you to every client who trusts us with their family's future.`;

const reviews: Review[] = [];
const promoters: Promoter[] = [
  {
    id: id(),
    name: 'Margaret L.',
    kind: 'testimonial',
    is_client: true,
    compensated: false,
    compensation_desc: null,
    compensation_12m_usd: 0,
    agreement_on_file: false,
    agreement_date: null,
    disclosure_text: 'Margaret is a current client and was not paid for this statement.',
    notes: 'Website home page, since Mar 2026.',
  },
  {
    id: id(),
    name: 'Coastal CPA Group',
    kind: 'endorsement',
    is_client: false,
    compensated: true,
    compensation_desc: 'Referral fee, 10% of first-year advisory fee',
    compensation_12m_usd: 2400,
    agreement_on_file: false,
    agreement_date: null,
    disclosure_text: null,
    notes: 'Agreement drafted, not yet signed.',
  },
  {
    id: id(),
    name: 'Five Star Wealth Manager',
    kind: 'rating',
    is_client: null,
    compensated: true,
    compensation_desc: 'Licensing fee for logo use',
    compensation_12m_usd: 1295,
    agreement_on_file: false,
    agreement_date: null,
    disclosure_text: 'Awarded Feb 2026 by Five Star Professional, based on 2025 data. Fee paid for use of the logo.',
    rating_provider: 'Five Star Professional',
    rating_date: '2026-02-11',
    rating_period: '1 Jan to 31 Dec 2025',
  },
];
const vendors: Vendor[] = [
  {
    id: id(),
    name: 'Redtail CRM',
    service: 'CRM, client contact records',
    touches_customer_info: true,
    due_diligence_date: '2026-06-02',
    notice_72h_evidence: 'contract',
    breach_notice_72h: true,
    next_review_date: day(218),
  },
  {
    id: id(),
    name: 'Schwab Advisor Services',
    service: 'Custodian',
    touches_customer_info: true,
    due_diligence_date: '2026-05-20',
    notice_72h_evidence: 'terms',
    breach_notice_72h: true,
    next_review_date: day(205),
  },
  {
    id: id(),
    name: 'Smarsh',
    service: 'Email and text archiving',
    touches_customer_info: true,
    due_diligence_date: '2025-09-14',
    notice_72h_evidence: 'none',
    breach_notice_72h: false,
    next_review_date: day(-12),
    notes: 'Asked for a written attestation of 72-hour breach notice.',
  },
  {
    id: id(),
    name: 'Google Workspace',
    service: 'Email, documents',
    touches_customer_info: true,
    due_diligence_date: null,
    notice_72h_evidence: 'none',
    breach_notice_72h: false,
    next_review_date: day(30),
  },
];

let calendar: CalendarItem[] = [];
function generateCalendar(): CalendarItem[] {
  const year = new Date().getUTCFullYear();
  const items: Omit<CalendarItem, 'id'>[] = [
    { title: 'Marketing review log, quarterly self-review', due_date: day(9), source: 'Rule 206(4)-7; Rule 204-2(a)(11)', approximate: false },
    { title: 'IARD renewal, preliminary statement available', due_date: '2026-11-09', source: 'FINRA 2027 Renewal Program (Regulatory Notice 26-22)', approximate: false },
    { title: 'IARD renewal, preliminary statement payment due', due_date: '2026-12-07', source: 'FINRA 2027 Renewal Program (Regulatory Notice 26-22)', approximate: false },
    { title: 'IAR continuing education, 12 credits per IAR, adopting states only', due_date: `${year}-12-31`, source: 'NASAA IAR CE Model Rule (states that adopted it)', approximate: false },
    { title: 'Code of ethics, Q4 transaction reports', due_date: `${year + 1}-01-30`, source: 'Rule 204A-1(b)(2)', approximate: false },
    { title: 'Code of ethics, annual holdings reports', due_date: `${year + 1}-02-14`, source: 'Rule 204A-1(b)(1)', approximate: false },
    { title: 'Custody surprise examination', due_date: `${year + 1}-02-27`, source: 'Rule 206(4)-2(a)(4)', approximate: false },
    { title: 'Annual updating amendment to Form ADV', due_date: `${year + 1}-03-31`, source: 'Rule 204-1(a)(1)', approximate: false },
    { title: 'Deliver brochure or summary of material changes', due_date: `${year + 1}-04-30`, source: 'Rule 204-3(b)(2)', approximate: false },
    { title: 'Code of ethics, Q1 transaction reports', due_date: `${year + 1}-04-30`, source: 'Rule 204A-1(b)(2)', approximate: false },
    { title: 'Business continuity plan test', due_date: `${year + 1}-06-15`, source: 'Rule 206(4)-7 (adopting release)', approximate: false },
    { title: 'Reg S-P incident response and vendor oversight review', due_date: `${year + 1}-06-03`, source: 'Regulation S-P, Rule 248.30(a)', approximate: false },
    { title: 'Annual compliance program review', due_date: `${year + 1}-09-15`, source: 'Rule 206(4)-7(b)', approximate: false },
    { title: 'Form CRS, re-file within 30 days of a material change', due_date: day(0), source: 'Rule 204-5(b)(2)', approximate: false, standing: true },
  ];
  return items.map((i) => ({ ...i, id: id(), completed_at: null, completion_note: null }));
}

const seeded = (async () => {
  calendar = generateCalendar();
  calendar.push({
    id: id(),
    title: 'Code of ethics, Q3 transaction reports',
    due_date: day(-1),
    source: 'Rule 204A-1(b)(2)',
    approximate: false,
    completed_at: ago(2),
    completion_note: 'Both access persons submitted. Reviewed, nothing unusual. Saved to drive /Compliance/CoE/2026-Q3.',
  });
  await append('firm.created', 'Firm record created, plan Founding', { firm: firm.name }, ago(46, 9));
  await append('calendar.generated', 'Compliance calendar generated, 14 items', { items: 14 }, ago(46, 9));

  const seed = async (title: string, channel: Channel, text: string, at: number, decision?: Decision, notes?: string) => {
    const r: Review = {
      id: id(),
      title,
      channel,
      content_text: text,
      url: null,
      findings: reviewText(text, channel),
      status: 'pending',
      content_sha256: await sha256(text),
      created_at: ago(at, 9),
      created_by: user.email,
    };
    reviews.unshift(r);
    await append('review.created', `Review opened: ${title}`, { review_id: r.id, content_sha256: r.content_sha256 }, r.created_at);
    if (decision) {
      r.status = decision;
      r.decision = decision;
      r.notes = notes ?? '';
      r.decided_at = ago(at - 1, 15);
      r.decided_by = user.email;
      const ev = await append(
        'review.decided',
        `Review decided: ${title}, ${decision.replace(/_/g, ' ')}`,
        { review_id: r.id, decision, content_sha256: r.content_sha256 },
        r.decided_at,
      );
      r.event_hash = ev.hash;
    }
    return r;
  };
  await seed('Website home page', 'website', SAMPLE_HOME, 40, 'approved_with_changes', 'Remove "top-rated". Add client status and non-payment disclosure under Margaret quote. Add rating date, period and provider under the Five Star badge. Show net returns.');
  await seed('October client letter', 'newsletter', SAMPLE_NEWS, 21, 'approved', 'No claims, no performance. Form CRS linked.');
  await append('promoter.added', 'Promoter added: Coastal CPA Group', { name: 'Coastal CPA Group' }, ago(18, 11));
  await append('vendor.added', 'Vendor added: Smarsh', { name: 'Smarsh' }, ago(14, 11));
  await seed('LinkedIn post, Forbes feature', 'social', SAMPLE_LINKEDIN, 3);
  await append('calendar.completed', 'Completed: Code of ethics, Q3 transaction reports', {}, ago(2, 16));
})();

/* ------------------------------------------------------------------ scans */

const scans = new Map<string, { result: ScanResult; polls: number }>();
const ROSTER: RosterFirm[] = [
  { crd: '318842', name: 'Harborline Wealth Partners LLC', city: 'Portland', state: 'ME', website: 'harborlinewealth.com', employees: 3 },
  { crd: '301177', name: 'Harbor View Advisory Group', city: 'Annapolis', state: 'MD', website: 'harborviewag.com', employees: 2 },
  { crd: '322905', name: 'Harbinger Financial Planning', city: 'Boise', state: 'ID', website: null, employees: 1 },
  { crd: '289341', name: 'Hartwell & Rowe Capital', city: 'Hartford', state: 'CT', website: 'hartwellrowe.com', employees: 5 },
  { crd: '310456', name: 'Cedar Ridge Wealth Management', city: 'Asheville', state: 'NC', website: 'cedarridgewm.com', employees: 4 },
  { crd: '325118', name: 'Cedarline Advisors LLC', city: 'Austin', state: 'TX', website: 'cedarline.com', employees: 2 },
  { crd: '297003', name: 'Northgate Fiduciary Partners', city: 'Minneapolis', state: 'MN', website: 'northgatefp.com', employees: 3 },
  { crd: '316720', name: 'Bluestem Financial Advisors', city: 'Lawrence', state: 'KS', website: 'bluestemfa.com', employees: 2 },
];

function fakeScan(url: string): ScanResult {
  const host = url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const base = `https://${host}`;
  const name = host
    .replace(/^www\./, '')
    .split('.')[0]
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const findings: Finding[] = [
    {
      rule_id: 'TE-5',
      severity: 'high',
      title: 'Embedded Google reviews without disclosures',
      detail:
        'Star ratings and client reviews are pulled in from Google with no statement of client status, compensation or conflicts. Add the disclosures next to the widget, or remove it.',
      citation: 'Rule 206(4)-1(b)(1); Risk Alert 16 Dec 2025',
      excerpt: '★★★★★ 4.9 from 37 Google reviews. "Best decision we ever made for our retirement." - Tom R.',
      location: `${base}/`,
    },
    {
      rule_id: 'TR-1',
      severity: 'high',
      title: 'Rating shown without its date',
      detail: 'The Five Star Wealth Manager badge has no date. State when it was awarded and the period it covers, beside the badge.',
      citation: 'Rule 206(4)-1(c)(2)(i); Risk Alert 16 Dec 2025',
      excerpt: 'Five Star Wealth Manager. Recognized for excellence in client service.',
      location: `${base}/about`,
    },
    {
      rule_id: 'TR-4',
      severity: 'medium',
      title: 'No disclosure of fees paid for the rating',
      detail: 'Say whether the firm paid to be considered for the rating or to use its logo. Most award programs charge a licensing fee.',
      citation: 'Rule 206(4)-1(c)(2)(iii)',
      excerpt: 'Five Star Wealth Manager. Recognized for excellence in client service.',
      location: `${base}/about`,
      source: 'llm',
    },
    {
      rule_id: 'GP-1',
      severity: 'medium',
      title: 'Unsubstantiated claim',
      detail: '"Proven strategies that protect your wealth" is a material claim. Keep substantiation on file or soften it to a description of the process.',
      citation: 'Rule 206(4)-1(a)(2)',
      excerpt: 'Proven strategies that protect your wealth in any market.',
      location: `${base}/services`,
    },
    {
      rule_id: 'RD-2',
      severity: 'low',
      title: 'No link to Form ADV Part 2 or adviserinfo.sec.gov',
      detail: 'Best practice is a link in the footer to your brochure and your IAPD page, so a reader can verify registration.',
      citation: 'Rule 204-3; IAPD',
      excerpt: null,
      location: null,
    },
  ];
  return {
    id: '',
    status: 'running',
    url: base,
    pages: [
      { url: `${base}/`, title: `${name} | Fee-only financial planning`, status: 200 },
      { url: `${base}/about`, title: 'About us', status: 200 },
      { url: `${base}/services`, title: 'Services', status: 200 },
      { url: `${base}/team`, title: 'Our team', status: 200 },
      { url: `${base}/insights`, title: 'Insights', status: 200 },
      { url: `${base}/contact`, title: 'Contact', status: 200 },
    ],
    findings,
    firm_name_guess: name,
    emails_found: [`hello@${host.replace(/^www\./, '')}`],
    form_crs_link: null,
    scanned_at: iso(new Date()),
  };
}

/* ----------------------------------------------------------------- zip it */

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** A stored (uncompressed) zip, enough for the mock binder to open in Finder. */
function zip(files: Record<string, string>): Blob {
  const te = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = te.encode(text);
    const fname = te.encode(name);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, fname.length, true);
    parts.push(new Uint8Array(local.buffer), fname, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, fname.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), fname);
    offset += 30 + fname.length + data.length;
  }
  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/zip' });
}

function csv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [keys.join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\n');
}

/* ----------------------------------------------------------------- router */

async function verifyChain() {
  let prev = '0'.repeat(64);
  for (const e of chain) {
    const { prev_hash, hash, ...rest } = e;
    if (prev_hash !== prev || (await sha256(prev + canonical(rest))) !== hash) {
      return { ok: false, length: chain.length, broken_at: e.seq };
    }
    prev = hash;
  }
  return { ok: true, length: chain.length, broken_at: null };
}

const WRITE_NEEDS_PLAN = /^\/api\/(reviews|promoters|vendors|calendar)/;

export async function mockFetch(method: string, rawPath: string, body?: unknown): Promise<Response> {
  await seeded;
  await wait(method === 'GET' ? 90 : 220);
  const url = new URL(rawPath, 'http://mock');
  const path = url.pathname;
  const b = (body ?? {}) as Record<string, any>;
  const seg = path.split('/').filter(Boolean); // ['api', ...]

  // ---------------------------------------------------------------- public
  if (path === '/api/health') return json({ ok: true });
  if (path === '/api/pricing')
    return json({ monthly_usd: 249, founding_usd_per_year: 1990, founding_remaining: foundingRemaining, founding_total: 20, guarantee_days: 30, founding_closes: '2027-01-31', founding_open: true });
  if (path === '/api/call-request' && method === 'POST') return json({ ok: true });
  if (path === '/api/call-slots') {
    // weekdays 14:00-18:00 UTC, from two days out, 15-minute slots
    const slots: string[] = [];
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    for (let i = 2; i < 21; i++) {
      const day = new Date(d.getTime() + i * 86400000);
      if (day.getUTCDay() === 0 || day.getUTCDay() > 4) continue;
      for (let m = 14 * 60; m < 18 * 60; m += 15) slots.push(new Date(day.getTime() + m * 60000).toISOString().replace('.000Z', 'Z'));
    }
    return json({ slots, slot_minutes: 15, horizon_days: 21, host_timezone: 'Africa/Lagos' });
  }
  if (path === '/api/call-booking' && method === 'POST') return json({ ok: true, start: b.start, status: 'booked', email: b.email });
  if (path.startsWith('/api/call-booking/') && method === 'POST')
    return json({ ok: true, start: new Date(Date.now() + 3 * 86400000).toISOString(), status: 'cancelled' });
  if (path.startsWith('/api/call-booking/')) return json({ ok: true, start: new Date(Date.now() + 3 * 86400000).toISOString(), status: 'booked' });
  if (path === '/api/firms/search') {
    const q = (url.searchParams.get('q') || '').toLowerCase();
    return json(q.length < 2 ? [] : ROSTER.filter((f) => f.name.toLowerCase().includes(q) || String(f.crd).startsWith(q)).slice(0, 10));
  }
  if (path === '/api/scan' && method === 'POST') {
    const u = String(b.url || '').trim();
    if (!/^(https?:\/\/)?[\w-]+(\.[\w-]+)+/.test(u)) return err(422, 'That does not look like a website address.');
    const sid = Math.random().toString(36).slice(2, 10);
    const result = { ...fakeScan(u.startsWith('http') ? u : 'https://' + u), id: sid };
    scans.set(sid, { result, polls: 0 });
    return json({ id: sid });
  }
  if (path === '/api/events') return new Response(null, { status: 204 });
  if (seg[1] === 'scan' && seg[2] && seg[3] === 'email' && method === 'POST') {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email || ''))) return err(422, 'email: value is not a valid email address');
    return json({ ok: true });
  }
  if (seg[1] === 'scan' && seg[2] && method === 'GET') {
    let s = scans.get(seg[2]);
    if (!s) {
      // A shared link opened in a fresh tab: make up a finished one.
      s = { result: { ...fakeScan('https://example-advisers.com'), id: seg[2], status: 'done' }, polls: 99 };
      scans.set(seg[2], s);
    }
    s.polls++;
    const r = s.result;
    if (s.polls < 3) return json({ ...r, status: 'running', pages: r.pages.slice(0, s.polls * 2), findings: [] });
    return json({ ...r, status: 'done' });
  }

  // ------------------------------------------------------------------ auth
  if (path === '/api/auth/signup') {
    if (!b.email || !b.password) return err(422, 'Email and password are required.');
    if (String(b.password).length < 10) return err(422, 'Use at least 10 characters for the password.');
    signedIn = true;
    user.email = b.email;
    firm = { ...firm, name: b.firm_name || firm.name, crd: b.crd ?? null, plan: 'none', plan_status: 'none', plan_renews_at: null };
    await append('firm.created', 'Firm record created', { firm: firm.name });
    return json({ user, firm }, 201);
  }
  if (path === '/api/auth/login') {
    if (!b.email || !b.password) return err(422, 'Email and password are required.');
    if (b.password === 'wrong') return err(401, 'That email and password do not match.');
    signedIn = true;
    return json({ user, firm });
  }
  if (path === '/api/auth/logout') {
    signedIn = false;
    return json(undefined);
  }
  if (path === '/api/auth/forgot') return json(undefined);
  if (path === '/api/auth/reset') {
    if (!b.token) return err(400, 'This reset link has expired. Ask for a new one.');
    return json(undefined);
  }

  // ------------------------------------------------------- signed in only
  if (!signedIn) return err(401, 'Not signed in.');
  if (path === '/api/auth/me') return json({ user, firm });

  const active = firm.plan !== 'none' && firm.plan_status !== 'cancelled';
  if (method !== 'GET' && WRITE_NEEDS_PLAN.test(path) && !active) {
    return err(402, 'No active plan. Your records are still readable and exportable.');
  }

  if (path === '/api/firm') {
    if (method === 'PATCH') {
      firm = { ...firm, ...b };
      await append('firm.updated', 'Firm profile updated', b);
    }
    return json(firm);
  }

  // reviews
  if (path === '/api/reviews' && method === 'GET') return json(reviews);
  if (path === '/api/reviews/file' && method === 'POST' && b instanceof FormData) {
    const f = b.get('file') as File | null;
    const text = `[Text extracted from ${f?.name ?? 'file'}]\n\n${SAMPLE_HOME}`;
    const r: Review = {
      id: id(),
      title: String(b.get('title') || 'Untitled'),
      channel: (String(b.get('channel') || 'other') as Review['channel']),
      content_text: text,
      url: null,
      findings: reviewText(text, String(b.get('channel') || 'other') as Review['channel']),
      status: 'pending',
      content_sha256: await sha256(text),
      attachment_name: f?.name ?? null,
      created_at: iso(new Date()),
      created_by: user.email,
      supersedes_id: b.get('supersedes_id') ? String(b.get('supersedes_id')) : null,
    };
    reviews.unshift(r);
    await append('review.created', `Review opened: ${r.title}`, { review_id: r.id, content_sha256: r.content_sha256 });
    return json(r, 201);
  }
  if (path === '/api/reviews' && method === 'POST') {
    const text = b.content_text || (b.url ? `Fetched from ${b.url}\n\n${SAMPLE_HOME}` : '');
    const r: Review = {
      id: id(),
      title: b.title || 'Untitled',
      channel: b.channel || 'other',
      content_text: text,
      url: b.url || null,
      findings: reviewText(text, b.channel || 'other'),
      status: 'pending',
      content_sha256: await sha256(text),
      created_at: iso(new Date()),
      created_by: user.email,
      supersedes_id: b.supersedes_id ?? null,
    };
    if (b.supersedes_id) {
      const old = reviews.find((x) => String(x.id) === String(b.supersedes_id));
      if (old) old.superseded_by_id = r.id;
    }
    reviews.unshift(r);
    await append('review.created', `Review opened: ${r.title}`, { review_id: r.id, content_sha256: r.content_sha256 });
    return json(r, 201);
  }
  if (seg[1] === 'reviews' && seg[2]) {
    const r = reviews.find((x) => String(x.id) === seg[2]);
    if (!r) return err(404, 'No such review.');
    if (seg[3] === 'decision') {
      if (r.status !== 'pending') return err(409, 'This review is already decided and cannot be changed. Create a revised version instead.');
      r.status = b.decision;
      r.decision = b.decision;
      r.notes = b.notes;
      r.decided_at = iso(new Date());
      r.decided_by = user.email;
      const ev = await append('review.decided', `Review decided: ${r.title}, ${String(b.decision).replace(/_/g, ' ')}`, {
        review_id: r.id,
        decision: b.decision,
        content_sha256: r.content_sha256,
      });
      r.event_hash = ev.hash;
      return json(r);
    }
    if (seg[3] === 'upload') {
      const f = b instanceof FormData ? (b.get('file') as File | null) : null;
      const text = f ? `[Text extracted from ${f.name}]\n\n${SAMPLE_HOME}` : SAMPLE_HOME;
      r.content_text = text;
      r.findings = reviewText(text, r.channel);
      r.content_sha256 = await sha256(text);
      return json(r);
    }
    return json(r);
  }

  // promoters + vendors share a shape
  for (const [name, store] of [
    ['promoters', promoters],
    ['vendors', vendors],
  ] as const) {
    if (seg[1] !== name) continue;
    const arr = store as unknown as { id: string | number; name: string }[];
    if (!seg[2]) {
      if (method === 'GET') return json(arr);
      const row = { ...b, id: id(), created_at: iso(new Date()) } as unknown as { id: string; name: string };
      arr.push(row);
      await append(`${name.slice(0, -1)}.added`, `${name === 'promoters' ? 'Promoter' : 'Vendor'} added: ${row.name}`, b);
      return json(row, 201);
    }
    const i = arr.findIndex((x) => String(x.id) === seg[2]);
    if (i < 0) return err(404, 'Not found.');
    if (method === 'DELETE') {
      const [gone] = arr.splice(i, 1);
      await append(`${name.slice(0, -1)}.removed`, `${name === 'promoters' ? 'Promoter' : 'Vendor'} removed: ${gone.name}`, { id: gone.id });
      return json(undefined);
    }
    if (method === 'PATCH' || method === 'PUT') {
      arr[i] = { ...arr[i], ...b, id: arr[i].id };
      await append(`${name.slice(0, -1)}.updated`, `${name === 'promoters' ? 'Promoter' : 'Vendor'} updated: ${arr[i].name}`, b);
      return json(arr[i]);
    }
    return json(arr[i]);
  }

  // calendar
  if (path === '/api/calendar' && method === 'GET') return json(calendar);
  if (path === '/api/calendar' && method === 'POST') {
    const item: CalendarItem = { id: id(), title: b.title, due_date: b.due_date, notes: b.notes ?? null, source: b.source || 'Custom item', approximate: false, custom: true };
    calendar.push(item);
    await append('calendar.added', `Custom deadline added: ${item.title}`, b);
    return json(item, 201);
  }
  if (path === '/api/calendar/regenerate') {
    const keep = calendar.filter((c) => c.custom || c.completed_at);
    calendar = [...keep, ...generateCalendar()];
    await append('calendar.generated', 'Compliance calendar regenerated from firm profile', {});
    return json(calendar);
  }
  if (seg[1] === 'calendar' && seg[3] === 'complete') {
    const c = calendar.find((x) => String(x.id) === seg[2]);
    if (!c) return err(404, 'Not found.');
    c.completed_at = iso(new Date());
    c.completion_note = b.note;
    await append('calendar.completed', `Completed: ${c.title}`, { note: b.note });
    return json(c);
  }

  // evidence
  if (path === '/api/evidence') {
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = Number(url.searchParams.get('limit') || 50);
    const newest = [...chain].reverse();
    return json({ items: newest.slice(offset, offset + limit), total: chain.length });
  }
  if (path === '/api/evidence/verify') return json(await verifyChain());

  // export
  if (path === '/api/export') {
    const v = await verifyChain();
    const blob = zip({
      'index.html': `<!doctype html><title>${firm.name} exam binder</title><h1>${firm.name}</h1><p>Exported ${iso(new Date())}. Chain ${v.ok ? 'verified' : 'BROKEN'}, ${v.length} events.</p>`,
      'reviews.csv': csv(reviews.map(({ findings, ...r }) => ({ ...r, findings: findings.length }))),
      'promoters.csv': csv(promoters as unknown as Record<string, unknown>[]),
      'vendors.csv': csv(vendors as unknown as Record<string, unknown>[]),
      'calendar.csv': csv(calendar as unknown as Record<string, unknown>[]),
      'evidence_chain.json': JSON.stringify(chain, null, 2),
      'verification.json': JSON.stringify(v, null, 2),
    });
    return new Response(blob, {
      status: 200,
      headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="plumb-exam-binder-${day(0)}.zip"` },
    });
  }

  // billing
  if (path === '/api/billing/checkout') {
    if (flags.billing503) return err(503, 'billing not configured');
    firm = { ...firm, plan: b.plan, plan_status: 'active', plan_renews_at: day(b.plan === 'founding' ? 365 : 30) };
    if (b.plan === 'founding') foundingRemaining--;
    await append('billing.plan', `Plan started: ${b.plan}`, { plan: b.plan });
    return json({ url: '/app?checkout=success' });
  }
  if (path === '/api/billing/portal') {
    if (flags.billing503) return err(503, 'billing not configured');
    return json({ url: '/app/billing?portal=1' });
  }

  return err(404, `Mock has no route for ${method} ${path}`);
}
