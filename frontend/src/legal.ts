/* Who the customer contracts with, in ONE place. The Terms, Privacy Policy, DPA, vendor review
   pack, about page and footer all read from here.

   PLACEHOLDERS (swap when the Delaware C-corp is formed, then rebuild and redeploy):
     - entity:       the legal name, e.g. 'Plumb Compliance, Inc., a Delaware corporation'
     - address:      the registered or mailing address (null hides the line everywhere)
     - governingLaw: confirm with counsel at incorporation
     - entityNote:   delete (set to null) once the company exists
   Do not put a US address here until there is a real one. */
import { SUPPORT_EMAIL } from './contact';

export const LEGAL = {
  /** The contracting party as written in the legal pages. PLACEHOLDER until incorporation. */
  entity: 'Plumb, a product of The Meridian Intelligence',
  /** Shown under the entity name. Set to null once incorporated. */
  entityNote:
    'Plumb is a product of The Meridian Intelligence, a small software company. At checkout the seller shows as The Meridian Intelligence, and card statements show PLUMBCOMPLIANCE.COM. If Plumb\'s business is transferred to another company, that company takes over these terms and every customer is told by email first; nothing in your plan or your records changes.' as
      string | null,
  /** Registered or mailing address. PLACEHOLDER: null until there is a real one. */
  address: null as string | null,
  /** PLACEHOLDER: confirm with counsel at incorporation. */
  governingLaw: 'the State of Delaware, United States',
  email: SUPPORT_EMAIL,
  /** Effective date of the current Terms, Privacy Policy and DPA (YYYY-MM-DD). */
  effective: '2026-11-06',
  effectiveLong: '6 November 2026',
};

/** The company line on /about. Company only, by the owner's choice: no personal names anywhere public.
    Keep it true: no invented staff, credentials or history. */
export const ABOUT_TEXT =
  'Plumb is a product of The Meridian Intelligence, a small software company building record-keeping tools for small investment advisers. We are engineers, not lawyers or compliance consultants: Plumb keeps records and cites the rules, and your CCO makes every decision.';

/** For careful buyers: the accountable person is named privately, not on the site. */
export const ACCOUNTABLE_LINE =
  'A named, accountable founder is identified to customers during vendor due diligence on request.';

/** The short company line used on the landing page. */
export const COMPANY_LINE = 'Plumb is a product of The Meridian Intelligence, a small software company.';

/** One line naming the contracting party, for footers and page heads. */
export function partyLine(): string {
  return LEGAL.address ? `${LEGAL.entity}, ${LEGAL.address}` : LEGAL.entity;
}

/* Every third party that processes firm data on Plumb's behalf. Feeds the DPA's subprocessor
   list, the vendor review pack and the security page. Keep it true. */
export const SUBPROCESSORS: { name: string; role: string; data: string; where: string; url: string }[] = [
  {
    name: 'Vercel, Inc.',
    role: 'Application hosting and serverless functions, and encrypted nightly database backups (Vercel Blob)',
    data: 'All service data in transit through the application; request logs (IP address, path, time); the nightly backup copies, encrypted before upload (the key is never stored with the backups)',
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
    role: 'Optional AI processing inside the app, off by default: pre-review of marketing text and reading text from uploaded screenshots',
    data: 'Only for firms that turn it on: the marketing text submitted for review, and screenshot images uploaded for text extraction. Under its commercial terms Anthropic does not train on API inputs by default, and deletes API inputs and outputs within 30 days, longer only if flagged under its usage policy (up to 2 years) or where the law requires. Plumb has no zero data retention agreement with Anthropic',
    where: 'United States',
    url: 'https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data',
  },
  {
    name: 'Apple Inc. (iCloud Mail)',
    role: 'The hello@, support@ and partners@plumbcompliance.com mailboxes (one mailbox)',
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
