/* How to reach Plumb, in one place. Change here and every page follows (the backend keeps the same
   three addresses in app/config.py). All three land in the same mailbox.
   - hello@: general. Home page, footer, /call, the free check.
   - support@: customers. In-app help, billing and refunds, incident reports, DPA and vendor pack.
   - partners@: compliance consultants and partners (/consultants). */
export const CONTACT_EMAIL = 'hello@plumbcompliance.com';
export const SUPPORT_EMAIL = 'support@plumbcompliance.com';
export const PARTNERS_EMAIL = 'partners@plumbcompliance.com';

export function mailto(subject: string, body = '', to: string = CONTACT_EMAIL): string {
  const q = [`subject=${encodeURIComponent(subject)}`];
  if (body) q.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${to}?${q.join('&')}`;
}
