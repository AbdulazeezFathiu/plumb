import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

const RULE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1';
const BOOKS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2';
const FAQ =
  'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions';
const RA2025 = 'https://www.sec.gov/files/exams-riskalert-mrkt-rule-2512-508.pdf';
const RA2024 = 'https://www.sec.gov/files/exams-risk-alert-marketing-observation-2024.pdf';
const RELEASE = 'https://www.sec.gov/rules/final/2020/ia-5653.pdf';
const FR = 'https://www.govinfo.gov/content/pkg/FR-2021-03-05/pdf/2020-28868.pdf';

export const meta: GuideMeta = {
  slug: 'marketing-rule-checklist',
  title: 'SEC Marketing Rule checklist for small RIAs (2026)',
  description:
    'A paragraph-by-paragraph SEC Marketing Rule checklist for small RIAs: general prohibitions, testimonials, ratings, performance, records and Form ADV 5.L.',
  published: '2026-10-30',
  updated: '2026-11-06',
  answer:
    'Before any advertisement goes out, check it against Rule 206(4)-1 in order: is it an advertisement under (e)(1); does it avoid the seven general prohibitions in (a)(1) to (a)(7); do testimonials, endorsements and ratings carry the (b) and (c) disclosures; does performance meet (d)(1) to (d)(7); is a copy and the substantiation kept under Rule 204-2; and does Form ADV Item 5.L still match what you actually use.',
  sources: [
    { label: 'SEC Marketing Rule, 17 CFR 275.206(4)-1 (eCFR)', url: RULE },
    { label: 'Books and records rule, 17 CFR 275.204-2 (eCFR)', url: BOOKS },
    { label: 'Adopting release, Investment Adviser Marketing, Release IA-5653 (Dec 2020)', url: RELEASE },
    { label: 'Federal Register version of IA-5653, incl. Form ADV Item 5.L text (86 FR 13024, 5 Mar 2021)', url: FR },
    { label: 'SEC Marketing Compliance FAQ (last updated 15 Jan 2026)', url: FAQ },
    { label: 'SEC Division of Examinations Risk Alert, 17 Apr 2024', url: RA2024 },
    { label: 'SEC Division of Examinations Risk Alert, 16 Dec 2025', url: RA2025 },
  ],
  faq: [
    {
      q: 'Does the SEC Marketing Rule apply to state-registered advisers?',
      a: 'No. Rule 206(4)-1 applies to advisers registered or required to be registered with the SEC. State-registered advisers follow their state rules. NASAA members voted on 4 May 2026 to adopt model rule amendments that align state advertising rules with the SEC rule, but each state must adopt them before they apply there.',
    },
    {
      q: 'Is a one-to-one email to a prospect an advertisement?',
      a: 'Usually not. The first prong of the definition covers communications to more than one person, so a genuinely individual email is generally outside it, unless it includes hypothetical performance. The general anti-fraud provisions of section 206 still apply.',
    },
    {
      q: 'How long must I keep copies of advertisements?',
      a: 'Rule 204-2(e)(3)(i) requires five years from the end of the fiscal year in which you last disseminated the advertisement, the first two years in an appropriate office of the adviser.',
    },
    {
      q: 'When does my performance need to be updated after year-end?',
      a: 'Rule 206(4)-1(d)(2) requires periods ending no earlier than the most recent calendar year-end. The SEC staff FAQ says it would not object to interim figures for a reasonable period, which generally would not exceed one month after year-end.',
    },
  ],
  related: [
    'testimonials-endorsements-risk-alert-2025',
    'five-star-wealth-manager-award-disclosure',
    'marketing-books-and-records',
    'form-crs-website',
  ],
};

export default function Body() {
  return (
    <>
      <p>
        The Marketing Rule, <a href={RULE}>17 CFR 275.206(4)-1</a>, has applied to SEC-registered advisers since the
        compliance date of 4 November 2022. It has four operative parts: general prohibitions (a), testimonials and
        endorsements (b), third-party ratings (c) and performance (d), plus definitions in (e). The record-keeping
        side sits in <a href={BOOKS}>Rule 204-2</a>, and Form ADV Part 1A Item 5.L asks you to report what your
        advertisements contain. The checklist below follows that order. It is general information, not legal advice,
        and the rule text is the authority.
      </p>

      <h2>Is it an advertisement at all?</h2>
      <p>
        Under <a href={RULE}>(e)(1)</a> an advertisement has two prongs. The first is any direct or indirect
        communication to more than one person (or to one or more persons if it includes hypothetical performance) that
        offers advisory services with regard to securities to prospective clients or private fund investors, or offers
        new services to current ones. The second is any testimonial or endorsement you pay for, directly or
        indirectly. Excluded from the first prong: extemporaneous, live, oral communications; information in a
        required notice or filing; and hypothetical performance given in response to an unsolicited request or to a
        private fund investor one on one. Websites, social posts, newsletters, decks and award pages are almost always
        in scope.
      </p>

      <h2>The checklist</h2>
      <table>
        <thead>
          <tr>
            <th>Rule</th>
            <th>Check</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>(a)(1)</td>
            <td>No untrue statement of material fact, and no omission that makes a statement misleading.</td>
          </tr>
          <tr>
            <td>(a)(2)</td>
            <td>Every material statement of fact can be substantiated on demand. Keep the proof with the ad.</td>
          </tr>
          <tr>
            <td>(a)(3)</td>
            <td>No misleading implication, such as suggesting SEC approval or that registration implies skill.</td>
          </tr>
          <tr>
            <td>(a)(4)</td>
            <td>Any benefit discussed has fair and balanced treatment of material risks or limitations.</td>
          </tr>
          <tr>
            <td>(a)(5)</td>
            <td>References to specific investment advice are fair and balanced (not only the winners).</td>
          </tr>
          <tr>
            <td>(a)(6)</td>
            <td>Performance results and time periods are not included or excluded in an unbalanced way.</td>
          </tr>
          <tr>
            <td>(a)(7)</td>
            <td>Nothing is otherwise materially misleading.</td>
          </tr>
          <tr>
            <td>(b)(1)</td>
            <td>
              Each testimonial or endorsement states, clearly and prominently, client or non-client status, whether
              compensation was paid, and a brief statement of material conflicts; material terms of compensation are
              disclosed.
            </td>
          </tr>
          <tr>
            <td>(b)(2)</td>
            <td>
              You have a reasonable basis to believe it complies, and a written agreement with any promoter paid more
              than $1,000 in the preceding 12 months.
            </td>
          </tr>
          <tr>
            <td>(b)(3)</td>
            <td>
              You do not compensate, directly or indirectly, a promoter you know or should know is an ineligible person when
              the testimonial or endorsement is disseminated. An ineligible person ((e)(9)) is one subject to a disqualifying
              Commission action ((e)(3): an SEC opinion or order barring, suspending or prohibiting the person from acting in
              any capacity under the federal securities laws, with no lookback, for as long as it is in effect) or to a
              disqualifying event ((e)(4): certain convictions, final orders, injunctions and SEC cease and desist orders in
              the past ten years). The definition also reaches the ineligible person's employees, officers and directors and
              others with similar status or functions within the scope of association, its general partners if it is a
              partnership, and its elected managers if it is a manager-managed LLC.
            </td>
          </tr>
          <tr>
            <td>(b)(4)</td>
            <td>
              Exemptions. (i) No compensation or de minimis compensation ($1,000 or less in the preceding 12 months): (b)(2)(ii)
              and (b)(3) do not apply. (ii) Your own partners, officers, directors or employees, or a person that controls, is
              controlled by or is under common control with you (or its partners, officers, directors or employees): (b)(1)
              and (b)(2)(ii) do not apply, if the affiliation is readily apparent or disclosed and you document the person's
              status; (b)(3) still applies. (iii) A broker-dealer registered with the SEC: (b)(1) does not apply to a
              recommendation subject to Regulation Best Interest, (b)(1)(ii) and (iii) do not apply when given to someone who
              is not a retail customer, and (b)(3) does not apply if the broker-dealer is not subject to statutory
              disqualification under Exchange Act section 3(a)(39). (iv) A person covered by Rule 506(d) of Regulation D for
              a Rule 506 offering, whose involvement would not disqualify the offering: (b)(3) does not apply.
            </td>
          </tr>
          <tr>
            <td>(c)(1)</td>
            <td>
              Reasonable basis to believe any rating survey makes favorable and unfavorable answers equally easy and
              is not designed to produce a predetermined result.
            </td>
          </tr>
          <tr>
            <td>(c)(2)</td>
            <td>
              Each rating shows the date given and period based on, who created it, and any compensation you paid in
              connection with obtaining or using it.
            </td>
          </tr>
          <tr>
            <td>(d)(1)</td>
            <td>Gross performance is shown only with net, at least equally prominent, same period and method.</td>
          </tr>
          <tr>
            <td>(d)(2)</td>
            <td>
              Portfolio results (other than private funds) include 1, 5 and 10-year periods, equal prominence, ending
              no earlier than the latest calendar year-end; life of portfolio replaces a period it did not exist for.
            </td>
          </tr>
          <tr>
            <td>(d)(3)</td>
            <td>No statement that the SEC approved or reviewed the performance.</td>
          </tr>
          <tr>
            <td>(d)(4)</td>
            <td>Related performance includes all related portfolios, unless exclusions neither materially raise results nor alter the (d)(2) periods.</td>
          </tr>
          <tr>
            <td>(d)(5)</td>
            <td>Extracted performance comes with, or an offer of, the total portfolio's results.</td>
          </tr>
          <tr>
            <td>(d)(6)</td>
            <td>
              Hypothetical performance only with policies tying it to the audience, plus criteria, assumptions, risks
              and limitations.
            </td>
          </tr>
          <tr>
            <td>(d)(7)</td>
            <td>
              Predecessor performance only if the same people manage accounts here, accounts are similar, all similar
              accounts are included, and the source firm is disclosed.
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Testimonials, endorsements and ratings have their own guides:{' '}
        <Link to="/guides/testimonials-endorsements-risk-alert-2025">what the December 2025 risk alert found</Link> and{' '}
        <Link to="/guides/five-star-wealth-manager-award-disclosure">how to disclose an award</Link>.
      </p>

      <h2>What do the performance rules mean in practice?</h2>
      <ul>
        <li>
          <strong>Gross and net.</strong> The <a href={FAQ}>staff FAQ</a> (6 Feb 2024) confirms net must use the same
          methodology and period as gross. A 15 January 2026 FAQ says showing net returns after actual fees, when the
          audience will pay higher fees, may breach the general prohibitions depending on the facts and disclosures.
        </li>
        <li>
          <strong>1, 5 and 10 years.</strong> "Since inception" substitutes only for a period the portfolio did not
          exist. The FAQ allows interim figures for a reasonable period after year-end, generally not more than one
          month.
        </li>
        <li>
          <strong>Hypothetical.</strong> The adopting release says advisers "generally would not be able to include
          hypothetical performance in advertisements directed to a mass audience or intended for general
          circulation" (<a href={FR}>86 FR 13083</a>). Model, backtested and target returns are all hypothetical under
          (e)(8).
        </li>
        <li>
          <strong>Extracted.</strong> A 19 March 2025 FAQ lets you show gross only for an extract if the total
          portfolio's gross and net are shown with at least equal prominence over a period covering the extract.
        </li>
        <li>
          <strong>Predecessor.</strong> Keep the evidence for each (d)(7) condition; it is what an examiner asks for.
        </li>
      </ul>

      <h2>What records does Rule 204-2 require?</h2>
      <ul>
        <li>
          <a href={BOOKS}>(a)(11)(i)</a>: a copy of each advertisement you disseminate (for oral ads, the written or
          recorded materials used). (a)(11)(ii): a copy of any rating questionnaire or survey, if you obtain one.
        </li>
        <li>
          (a)(15): records of (b)(1)(ii) and (iii) disclosures if not in the ad itself; documentation of your
          reasonable basis for testimonials, endorsements and the (c)(1) rating survey; and a list of affiliated
          persons relying on the (b)(4)(ii) exemption.
        </li>
        <li>
          (a)(16): everything needed to demonstrate any performance figure you advertise, including information
          provided or offered under (d)(6).
        </li>
        <li>
          Retention: five years from the end of the fiscal year you last disseminated the ad, the first two in an
          appropriate office ((e)(3)(i)). See <Link to="/guides/marketing-books-and-records">marketing books and
          records</Link>.
        </li>
      </ul>
      <p>
        The <a href={RA2024}>April 2024 risk alert</a> found firms that completed rating questionnaires without keeping
        a copy, did not keep social media posts, and could not support performance claims.
      </p>

      <h2>Does Form ADV Item 5.L match your ads?</h2>
      <p>
        Item 5.L asks whether your advertisements include performance results, specific investment advice,
        testimonials, endorsements or third-party ratings; whether you pay for testimonials, endorsements or ratings;
        and whether they include hypothetical or predecessor performance. The 2024 alert found advisers answering "no"
        to ratings, performance and hypothetical performance while their websites and materials showed them. Recheck
        5.L whenever your marketing changes and at the annual amendment.
      </p>

      <h2>How should a small firm run this?</h2>
      <p>
        The 2024 alert criticized policies that were only general descriptions, did not cover websites and social
        media, or were not implemented. A workable routine for a one-to-five person firm: pre-review every new ad
        against the table, record the decision and the exact version approved, keep substantiation with it, and
        review the whole set quarterly. Plumb's marketing review log stores each decision with a hash of the content
        reviewed, and the free <Link to="/check">website check</Link> runs the website-visible items above. State-registered
        advisers should check their own state rules, as noted in the FAQ below.
      </p>
    </>
  );
}
