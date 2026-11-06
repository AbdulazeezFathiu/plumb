/* The fictional sample firm's record, shared by /demo and the chain log on the landing page.

   The data is generated, never typed in: backend/scripts/sample_binder.py runs the real app for the
   made-up firm on a simulated clock, prints frontend/public/sample-binder.pdf, and writes
   content/sample-record.json from the same run. So /demo and /sample-binder.pdf always agree
   (backend/tests/test_sample_record.py checks it). Named imports keep each page's bundle to the keys
   it uses. */
import {
  annual_review,
  calendar,
  chain,
  crs_deliveries,
  featured_review_id,
  firm,
  generated,
  index,
  promoters,
  reviews,
  vendors,
} from './content/sample-record.json';

export { annual_review, calendar, chain, crs_deliveries, firm, generated, index, promoters, reviews, vendors };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-09-15" or an ISO timestamp -> "15 Sep 2026" (UTC, so prerender and browser agree). */
export function day(iso: string | null | undefined, shortYear = false): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${shortYear ? String(y).slice(2) : y}`;
}

/** ISO timestamp -> "15 Sep 2026, 11:40 UTC". */
export function dayTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return `${day(iso)}, ${iso.slice(11, 16)} UTC`;
}

export const DECISION_LABEL: Record<string, string> = {
  approved: 'Approved',
  approved_with_changes: 'Approved with changes',
  rejected: 'Rejected',
};

export const featured = reviews.find((r) => r.id === featured_review_id)!;

/** Rows for the chain log: every marketing review in the sample, in order. */
export const chainRows = reviews.map((r) => ({
  date: day(r.created_at, true),
  item: r.title,
  channel: r.channel + (r.supersedes_id ? ` · supersedes #${r.supersedes_id}` : ''),
  decision: r.decision === 'approved_with_changes' ? 'With changes' : DECISION_LABEL[r.decision ?? ''] ?? 'Open',
  rejected: r.decision === 'rejected',
}));

/** The same date, one day earlier (for the chain log's back-dating demonstration). */
export function dayBefore(iso: string): string {
  const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - 86_400_000;
  return day(new Date(t).toISOString(), true);
}
