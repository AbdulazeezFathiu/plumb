/* How to reach Plumb, in one place. Change here and every page follows.
   Owner decision (30 Oct 2026): trust content stays brand-level, no founder name or photo on the
   site. CONTACT_EMAIL must be a real, monitored mailbox before deploy (being set up). */
export const CONTACT_EMAIL = 'hello@plumbcompliance.com';

export function mailto(subject: string, body = ''): string {
  const q = [`subject=${encodeURIComponent(subject)}`];
  if (body) q.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${CONTACT_EMAIL}?${q.join('&')}`;
}
