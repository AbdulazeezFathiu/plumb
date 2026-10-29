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
export type Channel = 'website' | 'social' | 'newsletter' | 'email' | 'deck' | 'other';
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
  /** Set by the backend when a finding came from (or was confirmed by) the LLM pass. */
  source?: 'rules' | 'llm' | string;
}

export interface User {
  id: number | string;
  email: string;
  name?: string | null;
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
  plan: Plan;
  plan_status?: 'active' | 'past_due' | 'cancelled' | 'none' | string;
  plan_renews_at?: string | null;
  created_at?: string;
}

export interface Me {
  user: User;
  firm: Firm;
}

export interface Pricing {
  monthly_usd: number;
  founding_usd_per_year: number;
  founding_remaining: number;
  founding_total?: number;
  guarantee_days: number;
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
  scanned_at?: string | null;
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
  notes?: string | null;
  created_at?: string;
}

export interface Vendor {
  id: number | string;
  name: string;
  service: string;
  touches_customer_info: boolean;
  due_diligence_date?: string | null;
  breach_notice_72h: boolean;
  next_review_date?: string | null;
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

export interface VerifyResult {
  ok: boolean;
  length: number;
  broken_at?: number | null;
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
    throw new ApiError(0, 'Could not reach Plumb. Check your connection and try again.');
  }
  if (!res.ok) {
    let detail = res.statusText || `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data && typeof data.detail === 'string') detail = data.detail;
      else if (data && Array.isArray(data.detail)) detail = data.detail.map((d: { msg?: string }) => d.msg).join('; ');
    } catch {
      /* not JSON */
    }
    const err = new ApiError(res.status, detail);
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

/** Lists may come back bare or wrapped; accept both. */
function list<T>(data: T[] | { items: T[] } | null | undefined): T[] {
  if (!data) return [];
  return Array.isArray(data) ? data : data.items ?? [];
}

function normaliseMe(data: Me | (User & { firm: Firm })): Me {
  if ('user' in data && data.user) return data as Me;
  const { firm, ...user } = data as User & { firm: Firm };
  return { user, firm };
}

const enc = encodeURIComponent;

export const api = {
  // auth
  me: (quiet = false) => request<Me>('GET', '/api/auth/me', undefined, { quiet }).then(normaliseMe),
  signup: (b: { email: string; password: string; firm_name: string; crd?: string | number | null }) =>
    request<Me>('POST', '/api/auth/signup', b).then(normaliseMe),
  login: (b: { email: string; password: string }) =>
    request<Me>('POST', '/api/auth/login', b, { quiet: true }).then(normaliseMe),
  logout: () => request<void>('POST', '/api/auth/logout', {}),
  forgot: (email: string) => request<void>('POST', '/api/auth/forgot', { email }),
  reset: (token: string, password: string) => request<void>('POST', '/api/auth/reset', { token, password }),

  // public
  pricing: () => request<Pricing>('GET', '/api/pricing', undefined, { quiet: true }),
  scan: (url: string) => request<{ id: string }>('POST', '/api/scan', { url }),
  getScan: (id: string) => request<ScanResult>('GET', `/api/scan/${enc(id)}`, undefined, { quiet: true }),
  searchFirms: (q: string) =>
    request<RosterFirm[] | { items: RosterFirm[] }>('GET', `/api/firms/search?q=${enc(q)}`, undefined, { quiet: true }).then(list),

  // firm
  firm: () => request<Firm>('GET', '/api/firm'),
  updateFirm: (b: Partial<Firm>) => request<Firm>('PATCH', '/api/firm', b),

  // reviews
  reviews: () => request<Review[] | Page<Review>>('GET', '/api/reviews').then(list),
  review: (id: string | number) => request<Review>('GET', `/api/reviews/${enc(String(id))}`),
  createReview: (b: {
    title: string;
    channel: Channel;
    content_text?: string;
    url?: string;
    supersedes_id?: string | number;
  }) => request<Review>('POST', '/api/reviews', b),
  uploadReviewFile: (id: string | number, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<Review>('POST', `/api/reviews/${enc(String(id))}/upload`, fd);
  },
  decide: (id: string | number, b: { decision: Decision; notes: string }) =>
    request<Review>('POST', `/api/reviews/${enc(String(id))}/decision`, b),

  // promoters
  promoters: () => request<Promoter[] | Page<Promoter>>('GET', '/api/promoters').then(list),
  createPromoter: (b: Omit<Promoter, 'id'>) => request<Promoter>('POST', '/api/promoters', b),
  updatePromoter: (id: Promoter['id'], b: Partial<Promoter>) =>
    request<Promoter>('PATCH', `/api/promoters/${enc(String(id))}`, b),
  deletePromoter: (id: Promoter['id']) => request<void>('DELETE', `/api/promoters/${enc(String(id))}`),

  // vendors
  vendors: () => request<Vendor[] | Page<Vendor>>('GET', '/api/vendors').then(list),
  createVendor: (b: Omit<Vendor, 'id'>) => request<Vendor>('POST', '/api/vendors', b),
  updateVendor: (id: Vendor['id'], b: Partial<Vendor>) => request<Vendor>('PATCH', `/api/vendors/${enc(String(id))}`, b),
  deleteVendor: (id: Vendor['id']) => request<void>('DELETE', `/api/vendors/${enc(String(id))}`),

  // calendar
  calendar: () => request<CalendarItem[] | Page<CalendarItem>>('GET', '/api/calendar').then(list),
  addCalendarItem: (b: { title: string; due_date: string; notes?: string; source?: string }) =>
    request<CalendarItem>('POST', '/api/calendar', b),
  completeCalendarItem: (id: CalendarItem['id'], note: string) =>
    request<CalendarItem>('POST', `/api/calendar/${enc(String(id))}/complete`, { note }),
  regenerateCalendar: () => request<CalendarItem[] | Page<CalendarItem>>('POST', '/api/calendar/regenerate', {}).then(list),

  // evidence
  evidence: (offset = 0, limit = 50) =>
    request<EvidenceEvent[] | Page<EvidenceEvent>>('GET', `/api/evidence?offset=${offset}&limit=${limit}`).then(
      (d): Page<EvidenceEvent> => (Array.isArray(d) ? { items: d, total: d.length } : { items: d.items ?? [], total: d.total ?? 0 }),
    ),
  verify: () => request<VerifyResult>('GET', '/api/evidence/verify'),

  // export
  exportZip: () => request<Response>('GET', '/api/export', undefined, { raw: true }),

  // billing
  checkout: (plan: 'monthly' | 'founding') => request<{ url: string }>('POST', '/api/billing/checkout', { plan }),
  portal: () => request<{ url: string }>('POST', '/api/billing/portal', {}),
};

/* ------------------------------------------------------------------ helpers */

export const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'website', label: 'Website' },
  { value: 'social', label: 'Social' },
  { value: 'newsletter', label: 'Newsletter' },
  { value: 'email', label: 'Email' },
  { value: 'deck', label: 'Pitch deck' },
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

export function isPlanActive(f?: Firm | null): boolean {
  if (!f) return false;
  if (f.plan === 'none') return false;
  return !f.plan_status || f.plan_status === 'active' || f.plan_status === 'past_due';
}
