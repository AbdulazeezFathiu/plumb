/* Who the customer contracts with, in ONE place. The Terms, Privacy Policy, DPA, vendor review
   pack, about page and footer all read from here.

   PLACEHOLDERS (swap when the Delaware C-corp is formed, then rebuild and redeploy):
     - entity:       the legal name, e.g. 'Plumb Compliance, Inc., a Delaware corporation'
     - address:      the registered or mailing address (null hides the line everywhere)
     - governingLaw: confirm with counsel at incorporation
     - entityNote:   delete (set to null) once the company exists
   Do not put a US address here until there is a real one. */
import { CONTACT_EMAIL } from './contact';

export const LEGAL = {
  /** The contracting party as written in the legal pages. PLACEHOLDER until incorporation. */
  entity: 'Plumb, a product of The Meridian Intelligence',
  /** Shown under the entity name. Set to null once incorporated. */
  entityNote:
    'Plumb is a product of The Meridian Intelligence and is run by its founder, Subomi Olagoke. At checkout the seller shows as The Meridian Intelligence, and card statements show PLUMBCOMPLIANCE.COM. If Plumb is later moved into its own US company, that company takes over these terms and every customer is told by email; nothing in your plan or your records changes.' as
      string | null,
  /** Registered or mailing address. PLACEHOLDER: null until there is a real one. */
  address: null as string | null,
  /** PLACEHOLDER: confirm with counsel at incorporation. */
  governingLaw: 'the State of Delaware, United States',
  founder: 'Subomi Olagoke',
  email: CONTACT_EMAIL,
  /** Effective date of the current Terms, Privacy Policy and DPA (YYYY-MM-DD). */
  effective: '2026-11-06',
  effectiveLong: '6 November 2026',
};

/** The founder's own short story, on /about and the landing page. Keep it true: no invented credentials. */
export const FOUNDER_STORY =
  'I am a software builder. I built Plumb for the one to five person registered investment adviser after reading the SEC Division of Examinations risk alert on the Marketing Rule (16 December 2025) and what examiners keep finding at newly registered advisers. Most of the findings are not about bad intent. They are about missing records: the review nobody wrote down, the testimonial with no disclosure, the vendor with no note of due diligence. Large firms have compliance teams and expensive systems for this. The owner who is also the CCO has a spreadsheet and a calendar reminder. Plumb is meant to be the record that person can hand an examiner, kept straight, with any later edit showing. I am an engineer, not a lawyer or a compliance consultant, so Plumb keeps records and cites the rules; it does not give advice, and your CCO makes every decision.';

/** One line naming the contracting party, for footers and page heads. */
export function partyLine(): string {
  return LEGAL.address ? `${LEGAL.entity}, ${LEGAL.address}` : LEGAL.entity;
}

/* Every third party that processes firm data on Plumb's behalf. Feeds the DPA's subprocessor
   list, the vendor review pack and the security page. Keep it true. */
export const SUBPROCESSORS: { name: string; role: string; data: string; where: string; url: string }[] = [
  {
    name: 'Vercel, Inc.',
    role: 'Application hosting and serverless functions',
    data: 'All service data in transit through the application; request logs (IP address, path, time)',
    where: 'United States (Washington, D.C. area, region iad1)',
    url: 'https://vercel.com/legal/privacy-policy',
  },
  {
    name: 'Neon (Databricks, Inc.)',
    role: 'Postgres database',
    data: 'All stored service data: accounts, firm profile, reviews, registers, calendar, evidence chain',
    where: 'United States (AWS us-east-1, Northern Virginia)',
    url: 'https://neon.com/privacy-policy',
  },
  {
    name: 'Stripe, Inc.',
    role: 'Payments and subscriptions',
    data: 'Billing name, email, card details (held by Stripe, never by Plumb), invoices',
    where: 'United States and Stripe locations',
    url: 'https://stripe.com/privacy',
  },
  {
    name: 'Resend (Plus Five Five, Inc.)',
    role: 'Transactional email (password resets, report links, alerts)',
    data: 'Recipient email address and message text',
    where: 'United States',
    url: 'https://resend.com/legal/privacy-policy',
  },
  {
    name: 'Anthropic, PBC',
    role: 'Optional AI pre-review of marketing text inside the app',
    data: 'The marketing text submitted for review. Under Anthropic commercial terms, API inputs are not used to train models',
    where: 'United States',
    url: 'https://www.anthropic.com/legal/privacy',
  },
  {
    name: 'Apple Inc. (iCloud Mail)',
    role: 'The hello@plumbcompliance.com support mailbox',
    data: 'Email you send to Plumb and our replies',
    where: 'United States and Apple locations',
    url: 'https://www.apple.com/legal/privacy/',
  },
  {
    name: 'Google LLC (Gmail)',
    role: "Copy of call requests to the founder's mailbox",
    data: 'Name, firm, email, phone and message from the call request form',
    where: 'United States and Google locations',
    url: 'https://policies.google.com/privacy',
  },
];
