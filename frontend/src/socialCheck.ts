/* /linkedin-post-compliance-check: the facts the page, its <head> (seo.ts) and llms.txt share.
   The worked example post is fictional; the findings listed for it are what the free paste check
   (POST /api/scan/text) returns for that exact text, and the corrected version comes back clean.
   Rerun both through the check if the rules change. */
import type { QA, Source } from './guides/types';

export const RULE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1';
export const BOOKS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2';
export const FR = 'https://www.govinfo.gov/content/pkg/FR-2021-03-05/pdf/2020-28868.pdf';
export const RELEASE = 'https://www.sec.gov/rules/final/2020/ia-5653.pdf';
export const FAQ_URL =
  'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions';
export const RA2024 = 'https://www.sec.gov/files/exams-risk-alert-marketing-observation-2024.pdf';
export const RA2025 = 'https://www.sec.gov/files/exams-riskalert-mrkt-rule-2512-508.pdf';

export const SOCIAL_CHECK = {
  path: '/linkedin-post-compliance-check',
  title: 'LinkedIn post compliance check for financial advisers',
  description:
    'Check a LinkedIn post against the SEC Marketing Rule before it goes out: client shout-outs, awards, performance, "as seen in". Free, no account.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'A LinkedIn post that offers or promotes your advisory services is an advertisement under SEC Rule 206(4)-1. A client quote needs client status, compensation and conflicts stated in the post itself. An award needs its date, period, provider and any fee. A return figure needs 1, 5 and 10-year periods, net of fees. Keep a copy of every post for five years.',
  sources: [
    { label: 'SEC Marketing Rule, 17 CFR 275.206(4)-1 (eCFR)', url: RULE },
    { label: 'Books and records rule, 17 CFR 275.204-2(a)(11), (a)(15), (a)(16) and (e)(3) (eCFR)', url: BOOKS },
    { label: 'Federal Register version of the adopting release, IA-5653 (86 FR 13024, 5 Mar 2021)', url: FR },
    { label: 'Adopting release, Investment Adviser Marketing, Release IA-5653 (Dec 2020)', url: RELEASE },
    { label: 'SEC Marketing Compliance FAQ (last updated 15 Jan 2026)', url: FAQ_URL },
    { label: 'SEC Division of Examinations Risk Alert, 17 Apr 2024', url: RA2024 },
    { label: 'SEC Division of Examinations Risk Alert, 16 Dec 2025', url: RA2025 },
  ] satisfies Source[],
  faq: [
    {
      q: 'Is every LinkedIn post an advertisement?',
      a: 'No. Under Rule 206(4)-1(e)(1) an advertisement is a communication to more than one person that offers your advisory services, or any testimonial or endorsement you pay for. A post that promotes the firm, its results, its awards or what clients say about it almost always is. A purely educational post that does not offer your services may not be, but the line depends on the facts, so many small firms review every post that mentions the firm.',
    },
    {
      q: 'Are LinkedIn recommendations testimonials?',
      a: 'They can be. Under the adoption and entanglement approach in the adopting release, content you ask for, approve or choose to display is attributed to you. A recommendation from a client that you request and show on your profile is then a testimonial, and one from a non-client an endorsement, each needing the (b)(1) disclosures. Merely allowing likes, shares or skill endorsements does not by itself bring the rule in, according to the release.',
    },
    {
      q: 'Can the disclosures go in a link, my bio or the first comment?',
      a: 'Not the core ones. The adopting release says the testimonial disclosures should appear close to the statement, so the two are read at the same time, and that a hyperlink is not consistent with the clear and prominent standard for testimonials or ratings. The December 2025 risk alert cites disclosures placed behind links. We would not rely on a separate comment either, for the same reason. The fuller compensation terms and conflict description may be given another way.',
    },
    {
      q: 'Can I post last year\'s return?',
      a: 'Only with more. Rule 206(4)-1(d) requires net of fee results whenever gross is shown, and 1, 5 and 10-year periods (or the life of a younger portfolio) ending no earlier than the latest calendar year-end, with equal prominence. A single figure for one year does not meet (d)(2) on its own. Many small firms leave performance off social posts entirely.',
    },
    {
      q: 'Do I have to keep copies of my LinkedIn posts?',
      a: 'Yes, if you are SEC-registered. Rule 204-2(a)(11) requires a copy of each advertisement you disseminate, kept five years from the end of the fiscal year it was last disseminated, the first two in an appropriate office. The April 2024 risk alert cites advisers who did not keep their social media posts. Keep each edited version too.',
    },
    {
      q: 'Does this apply to state-registered advisers?',
      a: 'Rule 206(4)-1 applies to advisers registered or required to be registered with the SEC. State-registered advisers follow their state advertising rules. NASAA members voted on 4 May 2026 to adopt model rule amendments aligned with the SEC rule, but each state must adopt them before they apply there.',
    },
  ] satisfies QA[],
};

/** The fictional post used in the worked example (a made-up firm, client, award and outlet). */
export const EXAMPLE_POST =
  'Honored to be named one of the top wealth advisors in Ohio by the Riverside Business Journal! Our balanced portfolio returned 14.2% last year, beating the S&P 500. And thank you to my client Dana for this kind note: "Best decision we ever made for our retirement. Highly recommend!" As featured on Lakeside Radio. Message me to see if we are a fit. #financialplanning #RIA';

/** The same post after the owner worked through the findings (the check returns nothing for it). */
export const EXAMPLE_FIXED = `Honored to be named one of the top wealth advisors in Ohio by the Riverside Business Journal! And thank you to my client Dana for this kind note: "Best decision we ever made for our retirement. Highly recommend!" Message me to see if we are a fit. #financialplanning #RIA

Dana is a current client. No compensation was provided for this testimonial, and there are no conflicts of interest.
Riverside Business Journal Top Wealth Advisors in Ohio, published 12 May 2026, based on data for 1 January to 31 December 2025. We paid no fee to be considered for this award or to use it.
Investing involves risk, including possible loss of principal.`;
