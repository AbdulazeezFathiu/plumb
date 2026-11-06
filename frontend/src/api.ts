/* Typed client for the Plumb API (SPEC.md, "API").
 *
 * Every call goes through request(): cookies ride along (credentials:
 * 'include'), every non-GET carries X-Requested-With: plumb (the backend's
 * CSRF check), and errors come back as ApiError with the server's `detail`.
 *
 * Two statuses are handled globally rather than per page:
 *   401 -> the app shell sends the user to /login
 *   402 -> the shell shows "no active plan, records stay readable"
 * Pages that expect a 401 (the public pages asking "am I signed in?") pass
 * { quiet: true } so nothing redirects.
 *
 * With VITE_MOCK=1 the network is replaced by the in-memory fake in mock.ts,
 * which answers with real Response objects so the code path is identical.
 */

export type Severity = 'high' | 'medium' | 'low';
export type Channel = 'website' | 'social' | 'newsletter' | 'email' | 'pitch_deck' | 'video' | 'print' | 'other';
export type Decision = 'approved' | 'approved_with_changes' | 'rejected';
export type Plan = 'none' | 'monthly' | 'founding';

export interface Finding {
  rule_id: string;
  severity: Severity;
  title: string;
  detail: string;
  citation: string;
  excerpt: string | null;
  location: string | null;
  /** "deterministic" (rules) or "llm" when the language-model pass raised it. */
  source?: 'deterministic' | 'rules' | 'llm' | string;
  /** Plain-English fix, when the engine gives one separately from `detail`. */
  fix?: string | null;
  /** The LLM pass thinks this deterministic finding may be a false positive (it is kept). */
  llm_disputed?: boolean;
  llm_note?: string | null;
  /** RD-1 when we could not tell whether the firm is SEC-registered. */
  conditional?: boolean;
  /** The exact trigger text inside the excerpt. */
  match?: string | null;
  /** The fix in one line, for compact (phone) views. */
  short_fix?: string | null;
  /** Other pages where the same excerpt raised the same rule. */
  also_at?: string[];
}

/** One place an item was found: the snippet, and every page it appeared on. */
export interface ScanOccurrence {
  excerpt: string | null;
  match?: string | null;
  locations: string[];
}

/** One thing on the page (an award, a testimonial, a sentence) with every rule note about it. */
export interface ScanItem {
  severity: Severity;
  title: string;
  excerpt: string | null;
  match?: string | null;
  location: string | null;
  rule_ids: string[];
  conditional?: boolean;
  source?: string;
  findings: Finding[];
  /** The same checks raised in several places fold into one item; one entry per snippet. */
  occurrences?: ScanOccurrence[];
  /** Every page the item appears on. */
  locations?: string[];
}

/** How much of the site the check could read. "limited" = too little to call the site clean. */
export interface ScanCoverage {
  level: 'ok' | 'limited' | 'none';
  reason: 'javascript' | 'thin' | 'one_page' | 'pages_failed' | 'blocked' | 'robots' | 'unreadable' | null;
  pages_ok: number;
  pages_failed: number;
  chars?: number | null;
}

export type Registration = 'sec' | 'state' | 'unsure';
export type TextChannel = 'social' | 'website' | 'newsletter' | 'email' | 'other';

export interface TextCheckResult {
  channel: TextChannel;
  chars: number;
  checked_at: string;
  findings: Finding[];
  items: ScanItem[];
  counts: Record<Severity, number>;
  /** "Fix my post": a corrected draft built from the findings, no AI. Null when nothing was flagged. */
  suggested?: SuggestedPost | null;
}

export interface SuggestedPost {
  text: string;
  changes: string[];
  note: string;
}

const SEV_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

/** Client-side fallback for results without server-side items (mock mode, very old reports). */
export function groupFindings(findings: Finding[]): ScanItem[] {
  const groups = new Map<string, Finding[]>();
  for (const f of findings) {
    const ex = (f.excerpt ?? '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 160);
    const k = ex ? `i|${ex}|${(f.location ?? '').replace(/\/$/, '')}` : `r|${f.rule_id}|${f.location ?? ''}`;
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  const items: ScanItem[] = [];
  const folded = new Map<string, ScanItem>();
  for (const fs0 of groups.values()) {
    const fs = [...fs0].sort((a, b) => (SEV_RANK[a.severity] ?? 9) - (SEV_RANK[b.severity] ?? 9) || a.rule_id.localeCompare(b.rule_id));
    const fams = new Set(fs.map((f) => f.rule_id.split('-')[0]));
    const one = fams.size === 1 ? [...fams][0] : '';
    const title =
      fs.length === 1
        ? fs[0].title
        : one === 'TR'
          ? 'Award or rating shown without the required disclosures'
          : one === 'TE'
            ? 'Testimonial without the required disclosures'
            : fams.size === 2 && fams.has('TE') && fams.has('TR')
              ? 'Review or testimonial shown without the required disclosures'
              : one === 'PF'
                ? 'Performance shown without the required presentation'
                : fs[0].title;
    const locs: string[] = [];
    fs.forEach((f) => [f.location, ...(f.also_at ?? [])].forEach((l) => l && !locs.includes(l) && locs.push(l)));
    const it: ScanItem = {
      severity: fs[0].severity,
      title,
      excerpt: fs[0].excerpt,
      match: fs.find((f) => f.match)?.match ?? null,
      location: fs[0].location,
      rule_ids: fs.map((f) => f.rule_id),
      conditional: fs.some((f) => f.conditional),
      findings: fs,
      occurrences: [{ excerpt: fs[0].excerpt, match: fs.find((f) => f.match)?.match ?? null, locations: locs }],
      locations: [...locs],
    };
    const sig = [...it.rule_ids].sort().join(',') + '|' + it.severity;
    const host = it.excerpt ? folded.get(sig) : undefined;
    if (host) {
      host.occurrences!.push(it.occurrences![0]);
      locs.forEach((l) => !host.locations!.includes(l) && host.locations!.push(l));
      continue;
    }
    if (it.excerpt) folded.set(sig, it);
    items.push(it);
  }
  return items.sort((a, b) => (SEV_RANK[a.severity] ?? 9) - (SEV_RANK[b.severity] ?? 9) || a.rule_ids[0].localeCompare(b.rule_ids[0]));
}

export interface User {
  id: number | string;
  email: string;
  name?: string | null;
  /** owner | member (can record) | viewer (read only, e.g. an outside consultant). */
  role?: 'owner' | 'member' | 'viewer';
  /** Two-step sign-in (authenticator app) is on for this user. */
  mfa_enabled?: boolean;
}

export interface Firm {
  id: number | string;
  name: string;
  crd?: string | number | null;
  website?: string | null;
  city?: string | null;
  state?: string | null;
  registration: 'sec' | 'state';
  /** "MM-DD" */
  fiscal_year_end: string;
  has_retail_clients: boolean;
  files_13f: boolean;
  has_private_funds: boolean;
  has_custody: boolean;
  iar_ce_state: boolean;
  /** Form PF applies only from $150M private fund AUM at fiscal year end. */
  private_fund_aum_150m?: boolean;
  /** Rule 204A-1(d): the owner is the only access person. */
  sole_access_person?: boolean;
  /** Optional AI processing (Anthropic): pre-review of in-app reviews and reading text from
      uploaded screenshots. Off by default for new firms; off = rule checks only, no screenshots. */
  ai_prereview?: boolean;
  /** Owner setting: everyone at the firm must use two-step sign-in. */
  require_mfa?: boolean;
  /** Owner setting: email the daily evidence-chain fingerprint (on unless turned off). */
  fingerprint_email?: boolean;
  fingerprint_last_sent_at?: string | null;
  /** When the owner last saved the profile (first-run checklist). */
  profile_updated_at?: string | null;
  /** Annual compliance program review date (Rule 206(4)-7), YYYY-MM-DD. */
  annual_review_date?: string | null;
  /** Custody surprise examination date, YYYY-MM-DD. */
  custody_exam_date?: string | null;
  plan: Plan;
  plan_status?: 'active' | 'trialing' | 'past_due' | 'canceled' | 'refunded' | 'none' | string | null;
  /** Backend `current_period_end`. */
  plan_renews_at?: string | null;
  /** From /api/auth/me: the server's answer to "may this firm add or change records?". */
  can_write?: boolean;
  created_at?: string;
}

export interface Me {
  user: User;
  firm: Firm;
  can_write?: boolean;
  /** The firm requires two-step sign-in and this user has not set it up yet. */
  mfa_enrollment_required?: boolean;
}

export interface MfaStatus {
  enabled: boolean;
  enabled_at?: string | null;
  recovery_codes_remaining: number;
  required_by_firm: boolean;
}

export interface MfaSetup {
  secret: string;
  otpauth_uri: string;
  /** A complete inline <svg> generated by the server. */
  qr_svg: string;
}

export interface FingerprintSent {
  sent_at: string;
  chain_length: number;
  chain_head: string;
  new_events: number;
  recipients: number | string[];
}

/** Login answers with the session, or asks for the second step. */
export type LoginResult = Me | { mfa_required: true };
export const needsMfa = (r: LoginResult): r is { mfa_required: true } => (r as { mfa_required?: boolean }).mfa_required === true;

export interface Pricing {
  monthly_usd: number;
  founding_usd_per_year: number;
  founding_remaining: number;
  founding_total?: number;
  guarantee_days: number;
  /** Last day (YYYY-MM-DD, US Eastern) the founding price is open to new firms. */
  founding_closes?: string | null;
  founding_open?: boolean;
}

export interface CallRequestIn {
  name: string;
  firm: string;
  email: string;
  phone: string;
  times: string;
  timezone: string;
  topic: string;
  source: string;
  website: string;
}

export interface CallSlots {
  slots: string[]; // UTC instants, ISO with Z
  slot_minutes: number;
  horizon_days: number;
  host_timezone: string | null;
}

export interface CallBookingIn {
  start: string;
  name: string;
  firm: string;
  email: string;
  note: string;
  timezone: string;
  source: string;
  website: string;
}

export interface CallBooking {
  ok: boolean;
  start: string;
  end?: string;
  status: 'booked' | 'cancelled';
  email?: string;
  timezone?: string | null;
}

export interface RosterFirm {
  crd: string | number;
  name: string;
  city?: string | null;
  state?: string | null;
  website?: string | null;
  employees?: number | null;
}

export interface ScanPage {
  url: string;
  title?: string | null;
  status?: number | string | null;
}

export interface ScanResult {
  id: string;
  status?: 'queued' | 'running' | 'done' | 'error' | string;
  error?: string | null;
  url: string;
  pages: ScanPage[];
  findings: Finding[];
  firm_name_guess?: string | null;
  emails_found?: string[];
  form_crs_link?: string | null;
  /** What we know about registration: from the SEC roster or the site's own words. Form CRS applies only to SEC-registered firms. */
  registration?: 'sec' | 'state' | null;
  registration_source?: 'roster' | 'roster_crd' | 'crs_filing' | 'site' | 'declared' | null;
  /** The firm's CRD: the SEC roster's record when it lists the firm, else a firm record the site links to. */
  registration_crd?: string | null;
  /** The roster's name for the firm, when the roster lists it. */
  registration_firm?: string | null;
  /** true: on the SEC roster; false: the site links to a firm record that is not on it (likely state); null: unknown. */
  crd_on_sec_roster?: boolean | null;
  /** What the visitor chose on the check form, if anything. */
  registration_declared?: 'sec' | 'state' | null;
  scanned_at?: string | null;
  adv_link?: string | null;
  thin_content?: boolean;
  js_rendered?: boolean;
  /** Findings grouped by the item they are about (server-side; counts use these). */
  items?: ScanItem[];
  coverage?: ScanCoverage;
}

export interface Review {
  id: number | string;
  title: string;
  channel: Channel;
  content_text?: string | null;
  url?: string | null;
  findings: Finding[];
  status: 'pending' | Decision;
  decision?: Decision | null;
  notes?: string | null;
  attachment_name?: string | null;
  llm_used?: boolean;
  content_sha256?: string | null;
  decided_at?: string | null;
  decided_by?: string | null;
  /** Hash of the evidence-chain event that recorded the decision. */
  event_hash?: string | null;
  supersedes_id?: number | string | null;
  superseded_by_id?: number | string | null;
  created_at: string;
  created_by?: string | null;
}

export type PromoterKind = 'testimonial' | 'endorsement' | 'rating';
/* Backend field names differ (kind third_party_rating, compensation_description,
   written_agreement); toPromoter / fromPromoter translate at the boundary. */

export interface Promoter {
  id: number | string;
  name: string;
  kind: PromoterKind;
  is_client?: boolean | null;
  compensated: boolean;
  compensation_desc?: string | null;
  compensation_12m_usd?: number | null;
  agreement_on_file: boolean;
  agreement_date?: string | null;
  disclosure_text?: string | null;
  rating_provider?: string | null;
  rating_date?: string | null;
  rating_period?: string | null;
  conflicts?: string | null;
  notes?: string | null;
  /** Computed by the backend: a testimonial or endorsement paid > $1,000 in 12 months with no written
   *  agreement (TE-4). Never true for a third-party rating: Rule 206(4)-1(c) has no agreement condition. */
  needs_written_agreement?: boolean;
  /** Computed by the backend: what the register says is missing, e.g. "TR-3: rating provider missing". */
  gaps?: string[];
  created_at?: string;
}

/** Paid more than $1,000 in 12 months with no written agreement: promoters only (206(4)-1(b)(2)(ii)). */
export function needsAgreement(p: Promoter): boolean {
  return p.kind !== 'rating' && p.compensated && (p.compensation_12m_usd ?? 0) > 1000 && !p.agreement_on_file;
}

const COMP_WORDS = /\b(fee|fees|paid|pay|pays|payment|compensat\w*|cost|license|licence|purchas\w*|sponsor\w*)\b/i;

/** Register gaps, mirroring the backend's promoter_gaps (backend/app/services.py). Testimonials and
 *  endorsements: Rule 206(4)-1(b). Third-party ratings: 206(4)-1(c)(2): date and period, provider, and any
 *  compensation for obtaining or using the rating, disclosed. */
export function promoterGapList(p: Promoter): string[] {
  const g: string[] = [];
  const disclosure = (p.disclosure_text ?? '').trim();
  if (p.kind === 'rating') {
    if (!p.rating_date || !(p.rating_period ?? '').trim()) g.push('TR-1/2 · rating date or period missing');
    if (!(p.rating_provider ?? '').trim()) g.push('TR-3 · rating provider missing');
    if (!disclosure) g.push('TR · no disclosure text');
    else if (p.compensated && !COMP_WORDS.test(disclosure)) g.push('TR-4 · fee paid but not disclosed');
    return g;
  }
  if (needsAgreement(p)) g.push('TE-4 · no written agreement');
  if (!disclosure) g.push('TE-1 · no disclosure text');
  return g;
}

export type Notice72hEvidence = 'contract' | 'terms' | 'attestation' | 'none';

export const NOTICE_72H: { value: Notice72hEvidence; label: string; hint: string }[] = [
  { value: 'contract', label: 'Contract or addendum', hint: 'A clause or data addendum promising notice within 72 hours.' },
  { value: 'terms', label: "Vendor's published terms", hint: 'Standard terms, security page or SOC 2 report say so. Note where.' },
  { value: 'attestation', label: 'Written attestation', hint: 'A letter or email from the vendor confirming 72-hour notice.' },
  { value: 'none', label: 'None yet', hint: 'Ask the vendor. The rule needs oversight, not a contract.' },
];

export interface Vendor {
  id: number | string;
  name: string;
  service: string;
  touches_customer_info: boolean;
  due_diligence_date?: string | null;
  /** How the firm knows the provider will notify it within 72 hours of a breach (Reg S-P). */
  notice_72h_evidence: Notice72hEvidence;
  /** Derived by the backend (evidence != none); kept for older data. */
  breach_notice_72h?: boolean;
  contract_on_file?: boolean;
  next_review_date?: string | null;
  review_overdue?: boolean;
  notes?: string | null;
  created_at?: string;
}

export interface CalendarItem {
  id: number | string;
  title: string;
  due_date: string;
  source?: string | null;
  approximate: boolean;
  custom?: boolean;
  /** Event-driven reminders (Form CRS material change) have no fixed date. */
  standing?: boolean;
  notes?: string | null;
  completed_at?: string | null;
  completion_note?: string | null;
}

export interface EvidenceEvent {
  seq: number;
  created_at: string;
  kind: string;
  summary?: string | null;
  actor?: string | null;
  payload?: unknown;
  prev_hash: string;
  hash: string;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface VerifyMismatch {
  record: string;
  id: number | string;
  field: string;
}

export interface VerifyResult {
  ok: boolean;
  length: number;
  broken_at?: number | null;
  /** Hash of the last event (the chain head). */
  head?: string | null;
  /** Why verification failed, in plain words. */
  reason?: string | null;
  /** Live records that disagree with what the chain recorded (e.g. a decision edited in the database). */
  mismatches?: VerifyMismatch[];
}

/* ---------------------------------------------------- compliance program */

export type Service = 'portfolio_management' | 'financial_planning' | 'pension_consulting' | 'adviser_selection' | 'wrap_fee';
export type MarketingChannel = 'website' | 'social' | 'newsletter' | 'email' | 'seminars' | 'video' | 'print';

export interface PolicyAnswers {
  cco_name: string;
  cco_title: string;
  staff_count: number;
  registration: 'sec' | 'state';
  state_name: string;
  services: Service[];
  discretionary: boolean;
  custody: 'none' | 'fee_deduction' | 'full';
  proxy_voting: boolean;
  private_funds: boolean;
  retail_clients: boolean;
  testimonials: boolean;
  ratings: boolean;
  performance: boolean;
  channels: MarketingChannel[];
  vendors: string[];
  archiving_vendor: string;
  personal_trading: boolean;
  sole_access_person: boolean;
  government_clients: boolean;
  outside_activities: boolean;
  files_13f: boolean;
}

export interface PolicyVersion {
  id: number;
  version: number;
  title: string;
  status: 'draft' | 'adopted';
  generator: string;
  content_sha256: string;
  answers: Partial<PolicyAnswers>;
  supersedes_id?: number | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  adopted_at?: string | null;
  adopted_by?: string | null;
  effective_date?: string | null;
  signed_name?: string | null;
  signed_title?: string | null;
  content?: string;
  sections?: string[];
}

export interface PolicyIndex {
  versions: PolicyVersion[];
  current_id: number | null;
  draft_id: number | null;
  defaults: PolicyAnswers;
}

export type ReviewAnswer = 'ok' | 'issue' | 'na';
export interface AnnualItem {
  key: string;
  area: string;
  prompt: string;
  citation: string;
}
export interface AnnualReview {
  id: number;
  status: 'draft' | 'completed';
  period_start: string;
  period_end: string;
  answers: Record<string, { answer: ReviewAnswer | null; note: string }>;
  summary?: string | null;
  actions?: string | null;
  facts?: Record<string, string[]> | null;
  /** Exception lines from the facts, by area (live for a draft, frozen for a signed review). */
  exceptions?: Record<string, string[]>;
  issue_counts?: { areas: number; marked: string[]; flagged: string[]; with_issue: number };
  report_sha256?: string | null;
  signed_name?: string | null;
  signed_title?: string | null;
  created_at: string;
  completed_at?: string | null;
  completed_by?: string | null;
  items?: AnnualItem[];
}
export interface AnnualIndex {
  reviews: AnnualReview[];
  items: AnnualItem[];
  suggested_period: { start: string; end: string };
}

export interface CrsDelivery {
  id: number;
  delivered_on: string;
  occasion: string;
  method: string;
  crs_version_date?: string | null;
  recipients: number;
  reference?: string | null;
  notes?: string | null;
  created_by?: string | null;
  created_at: string;
}

export type Role = 'owner' | 'member' | 'viewer';
export interface TeamMember {
  user_id: number;
  email: string;
  role: Role;
  joined_at: string;
  you: boolean;
}
export interface TeamInvite {
  id: number;
  email: string;
  role: Role;
  state: 'pending' | 'expired' | 'revoked' | 'accepted';
  created_at: string;
  expires_at: string;
  link?: string;
  emailed?: boolean;
}
export interface Team {
  members: TeamMember[];
  invites: TeamInvite[];
  /** Seats that can record, owner included. Read-only consultant seats do not count toward these. */
  seats: number;
  seats_used: number;
  /** Free read-only (consultant) seats, capped separately. */
  read_only_seats?: number;
  read_only_seats_used?: number;
  you_are_owner: boolean;
  /** Consultant sign-ins, exports, joins and removals (owner only; empty for everyone else). */
  consultant_activity?: ConsultantActivity[];
}
export interface ConsultantActivity {
  seq: number;
  kind: string;
  at: string;
  actor: string | null;
  what: string | null;
  user_email: string | null;
}

export interface ReadinessItem {
  n: number;
  title: string;
  asks: string;
  status: 'held' | 'partial' | 'gap' | 'keep';
  status_label: string;
  where: string;
}
export interface Readiness {
  items: ReadinessItem[];
  held: number;
  gaps: number;
  total: number;
}

export class ApiError extends Error {
  status: number;
  detail: string;
  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

type Listener = (err: ApiError) => void;
const listeners = { 401: new Set<Listener>(), 402: new Set<Listener>() };

/** Subscribe to global 401/402. Returns an unsubscribe function. */
export function onApiStatus(status: 401 | 402, fn: Listener): () => void {
  listeners[status].add(fn);
  return () => listeners[status].delete(fn);
}

export const MOCK = import.meta.env.VITE_MOCK === '1';

interface Opts {
  /** Do not fire the global 401/402 listeners for this call. */
  quiet?: boolean;
  /** Return the raw Response (downloads). */
  raw?: boolean;
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let payload: BodyInit | undefined;
  if (method !== 'GET') headers['X-Requested-With'] = 'plumb';
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (MOCK) {
    const { mockFetch } = await import('./mock');
    return mockFetch(method, path, body);
  }
  return fetch(path, { method, headers, body: payload, credentials: 'include' });
}

async function request<T>(method: string, path: string, body?: unknown, opts: Opts = {}): Promise<T> {
  let res: Response;
  try {
    res = await send(method, path, body);
  } catch {
    throw new ApiError(0, 'Could not reach Plumb. Check your internet connection, then try again. Nothing was lost.');
  }
  if (!res.ok) {
    let detail = '';
    try {
      const data = await res.json();
      if (data && typeof data.detail === 'string') detail = data.detail;
      else if (data && Array.isArray(data.detail)) detail = data.detail.map(validationMessage).join(' ');
    } catch {
      /* not JSON */
    }
    const err = new ApiError(res.status, plainError(res.status, detail));
    if (!opts.quiet && (res.status === 401 || res.status === 402)) {
      listeners[res.status].forEach((fn) => fn(err));
    }
    throw err;
  }
  if (opts.raw) return res as unknown as T;
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/* Errors in plain English. The server's own sentence is kept when it has one (it is written
   for people); generic HTTP failures get a sentence that says what happened and what to do. */
const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return t;
  const c = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(c) ? c : c + '.';
};

const FIELD_NAMES: Record<string, string> = {
  email: 'Email',
  password: 'Password',
  firm_name: 'Firm name',
  title: 'Title',
  url: 'Web address',
  content_text: 'Text',
  name: 'Name',
  due_date: 'Date',
  crd: 'CRD number',
};

function validationMessage(d: { msg?: string; loc?: (string | number)[] }): string {
  const field = String(d.loc?.[d.loc.length - 1] ?? '');
  const label = FIELD_NAMES[field] ?? field.replace(/_/g, ' ');
  const raw = d.msg ?? 'is not valid';
  if (raw.startsWith('Value error, ')) return sentence(raw.slice(13)); // our own validators speak plainly
  let msg = raw;
  if (/at least \d+ character/.test(msg)) msg = msg.includes('at least 1 ') ? 'is required' : msg.replace(/^String should have/, 'needs');
  else if (/valid email/i.test(msg)) msg = 'does not look like an email address';
  else if (/Field required/i.test(msg)) msg = 'is required';
  return sentence(label ? `${label} ${msg.charAt(0).toLowerCase()}${msg.slice(1)}` : msg);
}

export function plainError(status: number, detail: string): string {
  if (status === 402)
    return 'Your plan is not active, so this could not be saved. Your records are still readable and exportable; choose a plan in Plan & billing to add or change them.';
  if (status === 429)
    return detail && !/^too many requests$/i.test(detail)
      ? sentence(detail)
      : 'Too many tries in a short time. Wait a minute, then try again.';
  if (status === 413) return 'That file is too large to upload. Keep it under 4 MB, or paste the text instead.';
  if (status >= 500)
    return status === 503 && detail
      ? sentence(detail)
      : 'Plumb had a problem on its side and nothing was saved. Try again in a minute; if it keeps happening, write to support@plumbcompliance.com.';
  if (status === 404 && !detail) return 'Not found. It may have been removed, or the link is wrong.';
  return sentence(detail) || `Something went wrong (error ${status}). Try again.`;
}

/** Lists may come back bare or wrapped; accept both. */
function list<T>(data: T[] | { items: T[] } | null | undefined): T[] {
  if (!data) return [];
  return Array.isArray(data) ? data : data.items ?? [];
}

/* ------------------------------------------------------- boundary adapter
 * The backend's JSON differs from the shapes the pages use in a few places.
 * Inbound converters are idempotent (they leave already-converted data alone,
 * which is what the mock serves); outbound converters are skipped in mock mode.
 */
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const pad2 = (n: unknown) => String(n ?? '').padStart(2, '0');

export function toFirm(f: Json, extra: Json = {}): Firm {
  const out: Json = { ...f };
  if (f.fiscal_year_end_month != null) out.fiscal_year_end = `${pad2(f.fiscal_year_end_month)}-${pad2(f.fiscal_year_end_day ?? 31)}`;
  if (!out.fiscal_year_end) out.fiscal_year_end = '12-31';
  if (out.plan_renews_at === undefined) out.plan_renews_at = f.current_period_end ?? extra.current_period_end ?? null;
  if (extra.can_write !== undefined) out.can_write = extra.can_write;
  out.plan = out.plan || 'none';
  out.registration = out.registration || 'sec';
  return out as Firm;
}

function fromFirm(b: Partial<Firm>): Json {
  if (MOCK) return b;
  const { fiscal_year_end, plan_renews_at, can_write, plan, plan_status, created_at, id, city, state, profile_updated_at, require_mfa, fingerprint_email, fingerprint_last_sent_at, ...rest } = b as Json;
  void plan_renews_at; void can_write; void plan; void plan_status; void created_at; void id; void city; void state; void profile_updated_at;
  void require_mfa; void fingerprint_email; void fingerprint_last_sent_at; // owner-only, sent to /api/firm/security
  const out: Json = { ...rest };
  if (typeof fiscal_year_end === 'string' && /^\d{2}-\d{2}$/.test(fiscal_year_end)) {
    out.fiscal_year_end_month = Number(fiscal_year_end.slice(0, 2));
    out.fiscal_year_end_day = Number(fiscal_year_end.slice(3));
  }
  for (const k of ['crd', 'website', 'annual_review_date', 'custody_exam_date']) if (out[k] === '') out[k] = null;
  if (out.crd != null) out.crd = String(out.crd);
  return out;
}

function normaliseMe(data: Json): Me {
  if (data.user) {
    const can = data.can_write;
    return {
      user: data.user,
      firm: toFirm(data.firm, data),
      ...(can !== undefined ? { can_write: can } : {}),
      mfa_enrollment_required: !!data.mfa_enrollment_required,
    };
  }
  const { firm, ...user } = data;
  return { user: user as User, firm: toFirm(firm) };
}

export function toReview(r: Json): Review {
  const out: Json = { ...r };
  if (r.status === 'open' || r.status === 'decided' || r.status == null) out.status = r.decision ?? 'pending';
  if (out.notes === undefined) out.notes = r.decision_notes ?? null;
  if (out.superseded_by_id === undefined && Array.isArray(r.superseded_by)) out.superseded_by_id = r.superseded_by[0] ?? null;
  out.findings = r.findings ?? [];
  return out as Review;
}

const PROMOTER_KIND_IN: Record<string, PromoterKind> = { third_party_rating: 'rating' };
export function toPromoter(p: Json): Promoter {
  const out: Json = { ...p };
  out.kind = PROMOTER_KIND_IN[p.kind] ?? p.kind;
  if ('compensation_description' in p) out.compensation_desc = p.compensation_description;
  if ('written_agreement' in p) out.agreement_on_file = !!p.written_agreement;
  return out as Promoter;
}

function fromPromoter(p: Partial<Promoter>): Json {
  if (MOCK) return p;
  const { compensation_desc, agreement_on_file, kind, id, created_at, needs_written_agreement, gaps, ...rest } = p as Json;
  void id; void created_at; void needs_written_agreement; void gaps;
  const out: Json = { ...rest };
  for (const k of ['archived', 'archived_at', 'updated_at']) delete out[k];
  if (kind !== undefined) out.kind = kind === 'rating' ? 'third_party_rating' : kind;
  if (compensation_desc !== undefined) out.compensation_description = compensation_desc || null;
  if (agreement_on_file !== undefined) out.written_agreement = !!agreement_on_file;
  for (const k of ['agreement_date', 'rating_date']) if (out[k] === '') out[k] = null;
  return out;
}

function fromVendor(v: Partial<Vendor>): Json {
  if (MOCK) return v;
  const out: Json = { ...v };
  for (const k of ['id', 'created_at', 'archived', 'archived_at', 'updated_at', 'review_overdue', 'breach_notice_72h']) delete out[k];
  for (const k of ['due_diligence_date', 'next_review_date']) if (out[k] === '') out[k] = null;
  return out;
}

export function toCalendarItem(c: Json): CalendarItem {
  const out: Json = { ...c };
  if (out.notes === undefined) out.notes = c.description ?? null;
  if (out.due_date == null) out.due_date = '';
  return out as CalendarItem;
}

function toScan(d: Json): ScanResult {
  // Backend: {id, url, status: pending|done|error, error, result: ScanResult|null, created_at, finished_at}
  const res: Json = d.result ?? {};
  const status = d.status === 'pending' ? 'running' : d.status;
  return {
    pages: [],
    findings: [],
    ...res,
    ...d,
    id: d.id,
    url: res.url ?? d.url,
    status: status === 'done' && res.error && !(res.pages ?? []).length ? 'error' : status,
    error: d.error ?? res.error ?? null,
    scanned_at: res.scanned_at ?? d.scanned_at ?? d.finished_at ?? null,
  } as ScanResult;
}

const KIND_SUMMARY: Record<string, string> = {
  'firm.created': 'Firm record opened',
  'firm.updated': 'Firm profile changed',
  'calendar.regenerated': 'Calendar generated from the profile',
  'review.created': 'Review opened',
  'review.content_uploaded': 'Content uploaded to review',
  'review.decided': 'Decision recorded',
  'promoter.created': 'Promoter added',
  'promoter.updated': 'Promoter changed',
  'promoter.archived': 'Promoter removed from register',
  'vendor.created': 'Vendor added',
  'vendor.updated': 'Vendor changed',
  'vendor.archived': 'Vendor removed from register',
  'deadline.created': 'Deadline added',
  'deadline.completed': 'Deadline completed',
  'policy.drafted': 'Policies and procedures drafted',
  'policy.regenerated': 'Policies draft rewritten from the questionnaire',
  'policy.edited': 'Policies draft edited',
  'policy.adopted': 'Policies and procedures adopted',
  'annual_review.started': 'Annual review started',
  'annual_review.completed': 'Annual review completed and signed',
  'crs.delivered': 'Form CRS delivery logged',
  'team.invited': 'Seat invitation sent',
  'team.invite_revoked': 'Seat invitation revoked',
  'team.joined': 'Joined the firm',
  'team.removed': 'Access removed',
  'consultant.signed_in': 'Consultant signed in',
  'consultant.exported': 'Consultant downloaded',
  'consultant.access_revoked': 'Consultant access revoked',
  'user.mfa_enabled': 'Two-step sign-in turned on',
  'user.mfa_disabled': 'Two-step sign-in turned off',
  'user.mfa_recovery_codes_replaced': 'Recovery codes replaced',
  'user.mfa_recovery_code_used': 'Signed in with a recovery code',
  'firm.security_updated': 'Firm security settings changed',
};

/** What a consultant downloaded (consultant.exported payload.what). */
export const EXPORT_LABEL: Record<string, string> = {
  binder_pdf: 'the exam binder PDF',
  export_zip: 'the full export (ZIP)',
  policies_pdf: 'the policies and procedures PDF',
  annual_review_pdf: 'an annual review PDF',
};

function toEvent(e: Json): EvidenceEvent {
  const p: Json = e.payload && typeof e.payload === 'object' ? e.payload : {};
  let summary: string | null = e.summary ?? null;
  if (!summary) {
    const base = KIND_SUMMARY[e.kind] ?? e.kind;
    const what =
      (e.kind === 'consultant.exported' && p.what ? EXPORT_LABEL[p.what] ?? p.what : null) ??
      p.title ??
      p.record?.name ??
      (p.review_id != null ? `review #${p.review_id}` : null) ??
      (p.changes ? Object.keys(p.changes).join(', ') : null) ??
      (p.version != null ? `version ${p.version}` : null) ??
      (p.period_end ? `${p.period_start} to ${p.period_end}` : null) ??
      p.email ??
      p.user_email ??
      p.firm_name ??
      null;
    const dec = e.kind === 'review.decided' && p.decision ? ` · ${String(p.decision).replace(/_/g, ' ')}` : '';
    const added = e.kind === 'calendar.regenerated' && Array.isArray(p.added) ? ` · ${p.added.length} added` : '';
    summary = what ? `${base}: ${what}${dec}` : base + dec + added;
  }
  return { ...e, summary, actor: e.actor ?? p.actor ?? null } as EvidenceEvent;
}

const enc = encodeURIComponent;

export const api = {
  // auth
  me: (quiet = false) => request<Json>('GET', '/api/auth/me', undefined, { quiet }).then(normaliseMe),
  signup: (b: { email: string; password: string; firm_name: string; crd?: string | number | null }) =>
    request<Json>('POST', '/api/auth/signup', { ...b, crd: b.crd == null || b.crd === '' ? null : String(b.crd) }).then(normaliseMe),
  login: (b: { email: string; password: string }): Promise<LoginResult> =>
    request<Json>('POST', '/api/auth/login', b, { quiet: true }).then((d) => (d && d.mfa_required ? { mfa_required: true as const } : normaliseMe(d))),
  loginMfa: (code: string) => request<Json>('POST', '/api/auth/login/mfa', { code }, { quiet: true }).then(normaliseMe),
  mfa: () => request<MfaStatus>('GET', '/api/auth/mfa'),
  mfaSetup: () => request<MfaSetup>('POST', '/api/auth/mfa/setup', {}),
  mfaEnable: (code: string) => request<{ enabled: true; recovery_codes: string[] }>('POST', '/api/auth/mfa/enable', { code }),
  mfaDisable: (code: string) => request<{ enabled: false }>('POST', '/api/auth/mfa/disable', { code }),
  mfaRecoveryCodes: (code: string) => request<{ recovery_codes: string[] }>('POST', '/api/auth/mfa/recovery-codes', { code }),
  logout: () => request<void>('POST', '/api/auth/logout', {}),
  forgot: (email: string) => request<void>('POST', '/api/auth/forgot', { email }),
  reset: (token: string, password: string) => request<void>('POST', '/api/auth/reset', { token, password }),

  // public
  pricing: () => request<Pricing>('GET', '/api/pricing', undefined, { quiet: true }),
  callRequest: (b: CallRequestIn) => request<{ ok: boolean }>('POST', '/api/call-request', b, { quiet: true }),
  callSlots: () => request<CallSlots>('GET', '/api/call-slots', undefined, { quiet: true }),
  bookCall: (b: CallBookingIn) => request<CallBooking>('POST', '/api/call-booking', b, { quiet: true }),
  getCallBooking: (token: string) => request<CallBooking>('GET', `/api/call-booking/${enc(token)}`, undefined, { quiet: true }),
  cancelCall: (token: string) => request<CallBooking>('POST', `/api/call-booking/${enc(token)}/cancel`, undefined, { quiet: true }),
  scan: (url: string, registration?: Registration | null) =>
    request<{ id: string }>('POST', '/api/scan', registration ? { url, registration } : { url }),
  checkText: (text: string, channel: TextChannel) =>
    request<TextCheckResult>('POST', '/api/scan/text', { text, channel }, { quiet: true }),
  getScan: (id: string) => request<Json>('GET', `/api/scan/${enc(id)}`, undefined, { quiet: true }).then(toScan),
  emailReport: (id: string, email: string) =>
    request<{ ok: boolean; sent?: boolean }>('POST', `/api/scan/${enc(id)}/email`, { email }, { quiet: true }),
  searchFirms: (q: string) =>
    request<RosterFirm[] | { items: RosterFirm[] }>('GET', `/api/firms/search?q=${enc(q)}`, undefined, { quiet: true }).then(list),

  // firm
  firm: () => request<Json>('GET', '/api/firm').then((f) => toFirm(f)),
  updateFirm: (b: Partial<Firm>) => request<Json>('PATCH', '/api/firm', fromFirm(b)).then((f) => toFirm(f)),
  /** Owner only, works without a paid plan. */
  updateFirmSecurity: (b: { require_mfa?: boolean; fingerprint_email?: boolean }) =>
    request<Json>('PATCH', '/api/firm/security', b).then((f) => toFirm(f)),
  fingerprints: () => request<FingerprintSent[] | Page<FingerprintSent>>('GET', '/api/fingerprints').then(list),
  fingerprintUnsubscribe: (f: string, t: string) =>
    request<{ ok: boolean; firm_name?: string }>('POST', '/api/fingerprint/unsubscribe', { f, t }, { quiet: true }),

  // reviews
  reviews: () => request<Json[] | Page<Json>>('GET', '/api/reviews').then(list).then((l) => l.map(toReview)),
  review: (id: string | number) => request<Json>('GET', `/api/reviews/${enc(String(id))}`).then(toReview),
  createReview: (b: {
    title: string;
    channel: Channel;
    content_text?: string;
    url?: string;
    supersedes_id?: string | number;
  }) =>
    request<Json>('POST', '/api/reviews', {
      ...b,
      ...(b.supersedes_id != null ? { supersedes_id: MOCK ? b.supersedes_id : Number(b.supersedes_id) } : {}),
    }).then(toReview),
  /** One step: the server reads the file first and only opens the review if it could. */
  createReviewFromFile: (b: { title: string; channel: Channel; supersedes_id?: string | number }, file: File) => {
    const fd = new FormData();
    fd.append('title', b.title);
    fd.append('channel', b.channel);
    if (b.supersedes_id != null) fd.append('supersedes_id', String(b.supersedes_id));
    fd.append('file', file);
    return request<Json>('POST', '/api/reviews/file', fd).then(toReview);
  },
  uploadReviewFile: (id: string | number, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<Json>('POST', `/api/reviews/${enc(String(id))}/upload`, fd).then(toReview);
  },
  decide: (id: string | number, b: { decision: Decision; notes: string }) =>
    request<Json>('POST', `/api/reviews/${enc(String(id))}/decision`, b).then(toReview),

  // promoters
  promoters: () => request<Json[] | Page<Json>>('GET', '/api/promoters').then(list).then((l) => l.map(toPromoter)),
  createPromoter: (b: Omit<Promoter, 'id'>) => request<Json>('POST', '/api/promoters', fromPromoter(b)).then(toPromoter),
  updatePromoter: (id: Promoter['id'], b: Partial<Promoter>) =>
    request<Json>('PATCH', `/api/promoters/${enc(String(id))}`, fromPromoter(b)).then(toPromoter),
  deletePromoter: (id: Promoter['id']) => request<void>('DELETE', `/api/promoters/${enc(String(id))}`),

  // vendors
  vendors: () => request<Vendor[] | Page<Vendor>>('GET', '/api/vendors').then(list),
  createVendor: (b: Omit<Vendor, 'id'>) => request<Vendor>('POST', '/api/vendors', fromVendor(b)),
  updateVendor: (id: Vendor['id'], b: Partial<Vendor>) => request<Vendor>('PATCH', `/api/vendors/${enc(String(id))}`, fromVendor(b)),
  deleteVendor: (id: Vendor['id']) => request<void>('DELETE', `/api/vendors/${enc(String(id))}`),

  // calendar
  calendar: () => request<Json[] | Page<Json>>('GET', '/api/calendar').then(list).then((l) => l.map(toCalendarItem)),
  addCalendarItem: ({ notes, ...b }: { title: string; due_date: string; notes?: string; source?: string }) =>
    request<Json>('POST', '/api/calendar', MOCK ? { ...b, notes } : { ...b, description: notes || null }).then(toCalendarItem),
  completeCalendarItem: (id: CalendarItem['id'], note: string) =>
    request<Json>('POST', `/api/calendar/${enc(String(id))}/complete`, { note }).then(toCalendarItem),
  /** Backend answers {added, removed}; the mock answers the new list. */
  regenerateCalendar: () =>
    request<Json[] | Page<Json> | { added: number; removed: number }>('POST', '/api/calendar/regenerate', {}).then((d) =>
      d && !Array.isArray(d) && 'added' in d ? { added: d.added, removed: d.removed } : { added: list(d as Json[]).length, removed: 0 },
    ),

  // evidence
  evidence: (offset = 0, limit = 50) =>
    request<Json[] | Page<Json>>('GET', `/api/evidence?offset=${offset}&limit=${limit}&order=desc`).then(
      (d): Page<EvidenceEvent> =>
        Array.isArray(d) ? { items: d.map(toEvent), total: d.length } : { items: (d.items ?? []).map(toEvent), total: d.total ?? 0 },
    ),
  verify: () => request<VerifyResult>('GET', '/api/evidence/verify'),

  // export
  exportZip: () => request<Response>('GET', '/api/export', undefined, { raw: true }),
  exportPdf: () => request<Response>('GET', '/api/export/pdf', undefined, { raw: true }),
  readiness: () => request<Readiness>('GET', '/api/readiness'),

  // policies and procedures
  policies: () => request<PolicyIndex>('GET', '/api/policies'),
  policy: (id: number) => request<PolicyVersion>('GET', `/api/policies/${id}`),
  generatePolicy: (answers: PolicyAnswers) => request<PolicyVersion>('POST', '/api/policies/generate', { answers }),
  editPolicy: (id: number, content: string) => request<PolicyVersion>('PATCH', `/api/policies/${id}`, { content }),
  revisePolicy: (id: number) => request<PolicyVersion>('POST', `/api/policies/${id}/revise`, {}),
  adoptPolicy: (id: number, b: { signed_name: string; signed_title: string; effective_date: string; confirm: boolean }) =>
    request<PolicyVersion>('POST', `/api/policies/${id}/adopt`, b),
  policyPdf: (id: number) => request<Response>('GET', `/api/policies/${id}/pdf`, undefined, { raw: true }),

  // annual review
  annualReviews: () => request<AnnualIndex>('GET', '/api/annual-reviews'),
  annualReview: (id: number) => request<AnnualReview>('GET', `/api/annual-reviews/${id}`),
  startAnnualReview: (b: { period_start: string; period_end: string }) => request<AnnualReview>('POST', '/api/annual-reviews', b),
  saveAnnualReview: (id: number, b: Partial<Pick<AnnualReview, 'answers' | 'summary' | 'actions' | 'period_start' | 'period_end'>>) =>
    request<AnnualReview>('PATCH', `/api/annual-reviews/${id}`, b),
  completeAnnualReview: (id: number, b: { signed_name: string; signed_title: string; confirm: boolean }) =>
    request<AnnualReview>('POST', `/api/annual-reviews/${id}/complete`, b),
  annualReviewPdf: (id: number) => request<Response>('GET', `/api/annual-reviews/${id}/pdf`, undefined, { raw: true }),

  // Form CRS delivery log
  crsDeliveries: () =>
    request<{ items: CrsDelivery[]; occasions: Record<string, string>; methods: Record<string, string> }>('GET', '/api/crs-deliveries'),
  addCrsDelivery: (b: Omit<CrsDelivery, 'id' | 'created_at' | 'created_by'>) => request<CrsDelivery>('POST', '/api/crs-deliveries', b),

  // team
  team: () => request<Team>('GET', '/api/team'),
  invite: (email: string, role: 'member' | 'viewer') => request<TeamInvite>('POST', '/api/team/invites', { email, role }),
  revokeInvite: (id: number) => request<TeamInvite>('DELETE', `/api/team/invites/${id}`),
  removeMember: (userId: number) => request<{ ok: boolean }>('DELETE', `/api/team/members/${userId}`),
  inviteInfo: (token: string) =>
    request<{ email: string; role: Role; firm_name: string; expires_at: string }>('GET', `/api/invites/${enc(token)}`, undefined, { quiet: true }),
  acceptInvite: (token: string, password: string) =>
    request<Json>('POST', `/api/invites/${enc(token)}/accept`, { password }, { quiet: true }).then(normaliseMe),

  // billing
  checkout: (plan: 'monthly' | 'founding') => request<{ url: string }>('POST', '/api/billing/checkout', { plan }),
  upgradeStatus: () =>
    request<{ eligible: boolean; reason: string | null; deadline: string | null }>('GET', '/api/billing/upgrade-founding', undefined, { quiet: true }),
  upgradeFounding: () => request<{ ok: boolean }>('POST', '/api/billing/upgrade-founding'),
  portal: () => request<{ url: string }>('POST', '/api/billing/portal', {}),
};

/* ------------------------------------------------------------------ helpers */

export const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'website', label: 'Website' },
  { value: 'social', label: 'Social' },
  { value: 'newsletter', label: 'Newsletter' },
  { value: 'email', label: 'Email' },
  { value: 'pitch_deck', label: 'Pitch deck' },
  { value: 'video', label: 'Video' },
  { value: 'print', label: 'Print' },
  { value: 'other', label: 'Other' },
];

export const DECISION_LABEL: Record<Decision, string> = {
  approved: 'Approved',
  approved_with_changes: 'Approved with changes',
  rejected: 'Rejected',
};

export function shortHash(h?: string | null, n = 8): string {
  if (!h) return '········';
  return h.slice(0, n);
}

export function fmtDate(iso?: string | null, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00Z' : iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return (
    d.toLocaleString('en-US', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' UTC'
  );
}

/** May this firm write? Prefers the server's own `can_write` (from /api/auth/me): the backend
 * allows writes only for plan_status active|trialing within the paid period. */
export function isPlanActive(f?: Firm | null): boolean {
  if (!f) return false;
  if (typeof f.can_write === 'boolean') return f.can_write;
  if (f.plan === 'none') return false;
  return !f.plan_status || f.plan_status === 'active' || f.plan_status === 'trialing';
}
