/* The Founding Firm offer, the guarantees and the upgrade path, worded ONCE.

   The home page, /pricing, the Terms (section 4A and 5), the billing page, the report page and
   llms.txt / llms-full.txt (scripts/prerender.mjs, via entry-server) all read these strings, so the
   offer cannot drift between pages. Change the wording here, nowhere else.

   Facts behind the words (keep them true to the code):
     - backend/app/config.py: FOUNDING_SEATS_LIMIT 20, FOUNDING_CLOSES 2026-11-30, GUARANTEE_DAYS 30,
       FOUNDING_USD_PER_YEAR 1990; the monthly price is STRIPE_PRICE_MONTHLY ($249).
     - backend/app/routers/billing.py: checkout refuses the founding plan once the offer closes or the
       places are taken, so after 30 November 2026 new firms can only buy monthly (there is no other
       annual price). upgrade_eligibility(): a monthly plan that started before the close may move to
       Founding within 60 days of its first monthly payment, while a founding place is free.
   Never call the binder ready for an exam: the guarantee is about the binder being complete, not about an exam. */

export const OFFER = {
  monthlyUsd: 249,
  foundingUsdPerYear: 1990,
  foundingFirms: 20,
  closesLong: '30 November 2026',
  guaranteeDays: 30,
  upgradeDays: 60,
  binderDays: 14,
} as const;

/** The guarantee's name, used as a heading or bold lead-in. */
export const BINDER_GUARANTEE = 'Binder complete in 14 days, or your money back';

/** What "complete" means. Identical on /pricing and in Terms section 4A. */
export const BINDER_COMPLETE_DEFINITION =
  '"Complete" means only this: within 14 days of the firm finishing the setup questionnaire and sending its materials, each Plumb-held category of the exam binder index holds the firm\'s records. Those categories are: advertising and marketing (the review records and the promoters and ratings register for the material sent), written policies and procedures (a drafted manual), regulatory filings and deadlines (the compliance calendar), service providers (the vendors the firm names), and the integrity of the record (an evidence chain that verifies).';

/** What happens if the binder is not complete. */
export const BINDER_REFUND =
  'If any of them does not, the firm may ask for a full refund of its Founding payment within 30 days after the 14-day period ends.';

/** The limit of the binder guarantee. */
export const BINDER_SCOPE =
  'This guarantee is about the completeness of the binder only. It is never a promise about the outcome of any examination, deficiency letter or other regulatory result.';

/** The upgrade path in full. */
export const UPGRADE_PATH =
  'Start on monthly before 30 November 2026 and you can upgrade to Founding from your billing page within 60 days of your first monthly payment, while a founding place is free, even after the offer has closed to new firms. The Founding price and the Founding Firm terms then apply from the day you upgrade.';

/** The upgrade path in one line. */
export const UPGRADE_SHORT =
  'Start monthly and you can upgrade to Founding within 60 days of your first monthly payment, while a founding place is free.';

/** The 30-day money-back guarantee, including the upgrade charge. */
export const MONEY_BACK =
  'Money back for 30 days on both plans: ask within 30 days of your first payment and we refund it in full, once per firm. If you upgrade from monthly to Founding, the upgrade charge is covered too: ask within 30 days of upgrading and we refund that charge in full.';

/** What can be bought once the Founding offer closes. */
export const AFTER_CLOSE =
  'After 30 November 2026, Plumb is monthly only for new firms, at $249 a month: there is no annual plan once the Founding offer closes. Founding firms keep their price, and monthly firms that started before the close keep their 60-day upgrade window, while a founding place is free.';

/** The offer in one sentence, for summaries (llms.txt, meta text). */
export const OFFER_SUMMARY =
  'Plumb is $249 a month for any firm. Until 30 November 2026, the first 20 firms can instead take the Founding plan at $1,990 a year, prepaid, with the price locked while subscribed, setup with us in week one, and the binder complete in 14 days or their money back.';
