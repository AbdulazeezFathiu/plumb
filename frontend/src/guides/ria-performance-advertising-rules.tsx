import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

const RULE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1';
const BOOKS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2';
const FAQ =
  'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions';
const RELEASE = 'https://www.sec.gov/rules/final/2020/ia-5653.pdf';
const FR = 'https://www.govinfo.gov/content/pkg/FR-2021-03-05/pdf/2020-28868.pdf';
const RA2024 = 'https://www.sec.gov/files/exams-risk-alert-marketing-observation-2024.pdf';
const PR2023 =
  'https://www.sec.gov/newsroom/press-releases/2023-173-sec-sweep-marketing-rule-violations-results-charges-against-nine-investment-advisers';
const PR2024 = 'https://www.sec.gov/newsroom/press-releases/2024-46';

export const meta: GuideMeta = {
  slug: 'ria-performance-advertising-rules',
  title: 'Can an RIA show performance in an ad or post? The rules',
  description:
    'When an SEC-registered adviser may show performance in an ad or post: net with gross, 1, 5 and 10-year periods, hypothetical, extracted and predecessor.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'Yes, if the ad meets Rule 206(4)-1(d). Gross returns need net returns beside them with at least equal prominence; portfolio returns, other than private funds, need 1, 5 and 10-year periods to the latest calendar year-end; nothing may imply SEC approval; related, extracted, hypothetical and predecessor performance each have their own conditions. The general prohibitions still apply, and Rule 204-2 requires you to keep everything needed to support the figures.',
  sources: [
    { label: 'SEC Marketing Rule, 17 CFR 275.206(4)-1 (eCFR)', url: RULE },
    { label: 'Books and records rule, 17 CFR 275.204-2 (eCFR)', url: BOOKS },
    { label: 'SEC Marketing Compliance FAQ (last updated 15 Jan 2026)', url: FAQ },
    { label: 'Adopting release, Investment Adviser Marketing, Release IA-5653 (Dec 2020)', url: RELEASE },
    { label: 'Federal Register version of IA-5653 (86 FR 13024, 5 Mar 2021)', url: FR },
    { label: 'SEC Division of Examinations Risk Alert, Initial Observations Regarding Marketing Rule Compliance (17 Apr 2024)', url: RA2024 },
    { label: 'SEC press release 2023-173, nine advisers charged over hypothetical performance (11 Sep 2023)', url: PR2023 },
    { label: 'SEC press release 2024-46, five advisers charged for Marketing Rule violations (12 Apr 2024)', url: PR2024 },
  ],
  faq: [
    {
      q: 'Can I post one good year of returns on LinkedIn?',
      a: 'Not on its own. If the post is an advertisement and shows the results of a portfolio or composite other than a private fund, Rule 206(4)-1(d)(2) requires 1, 5 and 10-year results, or life of portfolio where shorter, with equal prominence. Gross figures also need net figures. A single year is also likely to raise the fair and balanced concerns in paragraph (a)(6).',
    },
    {
      q: 'Is a model portfolio or backtest on my website allowed?',
      a: 'It is hypothetical performance under (e)(8). You may show it only with policies and procedures reasonably designed to make it relevant to the likely financial situation and objectives of the intended audience, plus information on its criteria, assumptions, risks and limitations. The adopting release says advisers generally would not be able to include it in advertisements to a mass audience.',
    },
    {
      q: 'Can I say my performance is SEC approved or reviewed?',
      a: 'No. Rule 206(4)-1(d)(3) prohibits any statement, express or implied, that the calculation or presentation of performance has been approved or reviewed by the Commission. The April 2024 risk alert also flagged use of the SEC logo to imply endorsement.',
    },
    {
      q: 'Can I use net returns after my actual fees if new clients will pay more?',
      a: 'It depends on the facts. A January 2026 staff FAQ says showing only net performance after actual fees, when the audience is expected to pay higher fees, may be inconsistent with the general prohibitions depending on all the facts and circumstances, including disclosures. A model fee at the highest fee the audience will pay avoids the question.',
    },
  ],
  related: ['marketing-rule-checklist', 'marketing-books-and-records', 'testimonials-endorsements-risk-alert-2025'],
  cta: 'paste',
};

export default function Body() {
  return (
    <>
      <p>
        An SEC-registered adviser can show performance in an advertisement, including a website page or social post, but
        only under the conditions in <a href={RULE}>Rule 206(4)-1(d)</a>, and always subject to the seven general
        prohibitions in paragraph (a). If a post offers your advisory services to more than one person, treat it as an
        advertisement under (e)(1). If it includes hypothetical performance, it can be an advertisement even when sent
        to one person, subject to narrow exclusions in (e)(1)(i)(C). This page walks through (d)(1) to (d)(7), the SEC staff FAQ on each, and what examiners and the
        Enforcement Division have found. It is general information, not legal advice.
      </p>

      <h2>Do I have to show net returns if I show gross?</h2>
      <p>
        Yes. Under (d)(1), any gross performance must come with net performance "with at least equal prominence to, and
        in a format designed to facilitate comparison with, the gross performance", "calculated over the same time
        period, and using the same type of return and methodology". Net performance under (e)(10) is after all fees and
        expenses a client paid or would have paid for your advisory services. It may exclude custodian fees, and a model
        fee may be used only if it gives figures no higher than the actual fee, or equals the highest fee charged to the
        intended audience.
      </p>
      <p>
        The <a href={FAQ}>staff FAQ</a> of 6 February 2024 confirms gross and net must always use the same methodology
        and period. The FAQ of 15 January 2026 addresses net returns after actual fees when the audience will pay more:
        whether that breaches the general prohibitions "depends on all of the facts and circumstances of a specific
        advertisement, including, but not limited to, relevant disclosures." The{' '}
        <a href={RA2024}>April 2024 risk alert</a> found advisers "using lower fees in calculations for net of fees
        performance returns than were offered to the intended audience", and others whose policies required net
        performance while their ads showed only gross.
      </p>

      <h2>Which time periods must an ad show?</h2>
      <p>
        For any portfolio or composite other than a private fund, (d)(2) requires 1, 5 and 10-year results, "each
        presented with equal prominence and ending on a date that is no less recent than the most recent calendar
        year-end." If the portfolio did not exist for a period, use the life of the portfolio for that period. The FAQ
        of 14 April 2021 allows interim figures just after year-end while the new numbers are calculated, for a period
        that "generally would not exceed one month." A post showing one strong year or year-to-date return alone does
        not meet (d)(2).
      </p>

      <h2>What are the rules for each type of performance?</h2>
      <table>
        <thead>
          <tr>
            <th>Type</th>
            <th>Rule</th>
            <th>Condition</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Any performance</td>
            <td>(d)(3)</td>
            <td>No statement, express or implied, that the SEC approved or reviewed the calculation or presentation.</td>
          </tr>
          <tr>
            <td>Related performance (portfolios with substantially similar policies, objectives and strategies)</td>
            <td>(d)(4)</td>
            <td>
              Include all related portfolios, unless excluding some does not make results materially higher and does
              not change the (d)(2) periods.
            </td>
          </tr>
          <tr>
            <td>Extracted performance (a subset of investments from a portfolio)</td>
            <td>(d)(5)</td>
            <td>Provide, or offer to provide promptly, the results of the total portfolio it came from.</td>
          </tr>
          <tr>
            <td>Hypothetical performance (model, backtested, targeted or projected)</td>
            <td>(d)(6)</td>
            <td>
              Policies reasonably designed to make it relevant to the likely financial situation and objectives of the
              intended audience; enough information on criteria and assumptions; enough on risks and limitations.
              (d)(2), (4) and (5) do not apply to it.
            </td>
          </tr>
          <tr>
            <td>Predecessor performance (from accounts not advised by you throughout)</td>
            <td>(d)(7)</td>
            <td>
              The people primarily responsible manage accounts at your firm; the accounts are sufficiently similar; all
              substantially similar accounts are included (subject to the same exclusion test); and the ad clearly and
              prominently discloses that results came from another entity.
            </td>
          </tr>
        </tbody>
      </table>

      <h2>What has the SEC staff said about extracted performance and characteristics?</h2>
      <p>
        Under the rule, showing the gross return of an extract also requires the extract's net return. The FAQ updated
        on 19 March 2025 says the staff would not recommend enforcement action under (d)(1) for gross-only extracted
        performance if it is clearly labelled gross, is accompanied by the total portfolio's gross and net performance
        presented with at least equal prominence and designed to facilitate comparison, and the total portfolio period
        covers the whole period of the extract. A single, clearly disclosed period is acceptable for the extract. A
        companion FAQ of the same date applies the same approach to gross portfolio characteristics such as yield,
        volatility, attribution and the Sharpe ratio.
      </p>

      <h2>Can a small RIA show hypothetical or model performance?</h2>
      <p>
        Rarely in public. The adopting release says advisers "generally would not be able to include hypothetical
        performance in advertisements directed to a mass audience or intended for general circulation" (
        <a href={FR}>86 FR 13083</a>), because a policy cannot make it relevant to an unknown audience. On{' '}
        <a href={PR2023}>11 September 2023</a> the SEC announced settled charges against nine advisers "for advertising
        hypothetical performance to the general public on their websites without adopting and/or implementing policies
        and procedures required by the Marketing Rule", with $850,000 in combined penalties; two of them also failed to
        keep copies of their ads. On <a href={PR2024}>12 April 2024</a> it charged five more advisers, with $200,000 in
        combined penalties, again including hypothetical performance shown without the required policies.
      </p>

      <h2>What else did examiners flag in performance ads?</h2>
      <ul>
        <li>Benchmark comparisons that did not define the index or say whether it included reinvested dividends.</li>
        <li>Claims of above-average results without saying the adviser had no clients or track record yet.</li>
        <li>Performance that showed only realized investments, or periods that were not disclosed.</li>
        <li>Social media posts that highlighted performance without the material risks and limitations.</li>
        <li>No documentation to support the performance claims, and Form ADV Item 5.L answered "no" to performance or hypothetical performance that the firm was using.</li>
      </ul>
      <p>
        Those findings are from the <a href={RA2024}>April 2024 risk alert</a>. On the record side,{' '}
        <a href={BOOKS}>Rule 204-2(a)(16)</a> requires all accounts, books, internal working papers and other records
        "necessary to form the basis for or demonstrate the calculation of" any performance you advertise, kept as the
        rule requires. See <Link to="/guides/marketing-books-and-records">marketing books and records</Link> and the
        full <Link to="/guides/marketing-rule-checklist">Marketing Rule checklist</Link>.
      </p>
      <p>
        Before a post with numbers goes out, paste it into Plumb's checker. It flags performance language against the
        items above, and Plumb records the version reviewed and the decision with its date.
      </p>
    </>
  );
}
