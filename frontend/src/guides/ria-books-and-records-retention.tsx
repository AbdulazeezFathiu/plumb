import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'ria-books-and-records-retention',
  title: 'RIA books and records retention: what to keep and for how long',
  description:
    'Rule 204-2 retention for small SEC advisers: the five-year rule, the records in 204-2(a) that matter most, electronic storage under (g), closing a firm.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'Under Rule 204-2(e)(1), most required records are kept for at least five years from the end of the fiscal year of the last entry, the first two years in an appropriate office of the adviser. Advertisements and performance backup run five years from the end of the fiscal year you last disseminated them. Organizational documents are kept until three years after the firm ends. Electronic storage is allowed if it meets 204-2(g).',
  sources: [
    {
      label: 'Rule 204-2, books and records to be maintained by investment advisers, 17 CFR 275.204-2 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2',
    },
    {
      label: 'Rule 206(4)-7, compliance procedures and practices (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7',
    },
    {
      label: 'Rule 204A-1, investment adviser codes of ethics (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204A-1',
    },
    {
      label: 'Rule 206(4)-1, investment adviser marketing (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1',
    },
    {
      label: 'Regulation S-P, 17 CFR 248.30 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/section-248.30',
    },
    {
      label: 'Regulation S-P amendments, Release 34-100155 / IA-6604 (May 2024), SEC',
      url: 'https://www.sec.gov/files/rules/final/2024/34-100155.pdf',
    },
    {
      label: 'SEC Division of Examinations, The SEC Exam Handbook (Oct 2026)',
      url: 'https://www.sec.gov/files/exam-handbook.pdf',
    },
  ],
  faq: [
    {
      q: 'Is it five years from when the record was created?',
      a: 'No. For most records, Rule 204-2(e)(1) counts five years from the end of the fiscal year in which the last entry was made on the record. For advertisements and performance backup, (e)(3)(i) counts from the end of the fiscal year in which you last disseminated the material. A record still in use keeps its clock running.',
    },
    {
      q: 'What is an appropriate office for a one-person firm working from home?',
      a: 'The rule does not define it. It requires the first two years of records to be kept in an appropriate office of the adviser, in an easily accessible place. For electronic records, Rule 204-2(g) is what matters in practice: you must be able to locate any record and promptly give examiners a true copy and the means to view and print it.',
    },
    {
      q: 'I was state registered before switching to the SEC. Do my old records count?',
      a: 'Yes. Rule 204-2(k) says an adviser that registers with the SEC after 8 July 1997 must preserve, in line with Rule 204-2, the books and records it was required to keep by the state where it had its principal office before registering.',
    },
    {
      q: 'Have the retention rules changed recently?',
      a: 'As of 9 November 2026 the eCFR shows no amendments to Rule 204-2 in 2025 or 2026; the latest change dates from November 2024. The most recent substantive addition for small advisers is paragraph (a)(25), the Regulation S-P records adopted in May 2024, which small advisers have had to keep since their 3 June 2026 compliance date.',
    },
  ],
  related: ['marketing-books-and-records', 'sec-exam-document-request-list', 'first-sec-exam-new-ria', 'ria-code-of-ethics-small-firm'],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        Rule 204-2 under the Advisers Act lists what an SEC-registered adviser must "make and keep true,
        accurate and current", and paragraph (e) says for how long. The base rule, in{' '}
        <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2">204-2(e)(1)</a>, is
        five years "from the end of the fiscal year during which the last entry was made on such record, the
        first two years in an appropriate office of the investment adviser". Every paragraph number below was
        checked against the current eCFR text on 9 November 2026. This is general information, not legal
        advice.
      </p>

      <h2>How long must an RIA keep books and records?</h2>
      <table>
        <thead>
          <tr>
            <th>Records</th>
            <th>How long</th>
            <th>Rule</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Most records under 204-2(a), (b), (c)(1)(i) and (c)(2)</td>
            <td>Five years from the end of the fiscal year of the last entry; first two in an appropriate office</td>
            <td>204-2(e)(1)</td>
          </tr>
          <tr>
            <td>Advertisements (a)(11) and performance backup (a)(16)</td>
            <td>Five years from the end of the fiscal year you last published or disseminated the communication; first two in an appropriate office</td>
            <td>204-2(e)(3)(i)</td>
          </tr>
          <tr>
            <td>Code of ethics (a)(12)(i), compliance policies (a)(17)(i)</td>
            <td>Each version in effect now or at any time in the past five years</td>
            <td>Built into (a)(12)(i) and (a)(17)(i)</td>
          </tr>
          <tr>
            <td>Code acknowledgments (a)(12)(iii), access person names (a)(13)(ii)</td>
            <td>For each person who is, or within the past five years was, a supervised or access person</td>
            <td>Built into those paragraphs</td>
          </tr>
          <tr>
            <td>Pre-approvals of access person purchases (a)(13)(iii)</td>
            <td>At least five years after the end of the fiscal year the approval was granted</td>
            <td>Built into (a)(13)(iii)</td>
          </tr>
          <tr>
            <td>Partnership articles, articles of incorporation, charters, minute books, stock certificate books</td>
            <td>In the principal office, until at least three years after termination of the enterprise</td>
            <td>204-2(e)(2)</td>
          </tr>
        </tbody>
      </table>
      <p>
        Worked example, with a December fiscal year end: an email to a client about a recommendation sent in
        March 2026 falls under (e)(1), so keep it until at least 31 December 2031. A compliance manual
        replaced in 2027 stays in the file until five years after it stopped being in effect.
      </p>

      <h2>Which records under Rule 204-2(a) matter most for a small firm?</h2>
      <ul>
        <li>
          <strong>(a)(1) to (a)(6), financial records.</strong> Journals, ledgers, bank statements, bills, trial
          balances and financial statements of the adviser's own business.
        </li>
        <li>
          <strong>(a)(3), order memoranda.</strong> Each order and client instruction, with who recommended and
          who placed it, and discretionary orders designated as such.
        </li>
        <li>
          <strong>(a)(7), written communications.</strong> Originals received and copies sent relating to
          advice or recommendations, receipts and deliveries of funds or securities, placing or executing
          orders, and performance (including predecessor performance). Email and text messages count when they
          are about these things. Unsolicited market letters not prepared by or for you are excluded.
        </li>
        <li>
          <strong>(a)(8) to (a)(10), discretion and agreements.</strong> A list of discretionary accounts,
          powers of attorney, and all written agreements with clients or otherwise relating to the business.
        </li>
        <li>
          <strong>(a)(11), advertisements.</strong> A copy of each advertisement disseminated directly or
          indirectly, and any communication sent to ten or more people. See{' '}
          <Link to="/guides/marketing-books-and-records">books and records for marketing</Link>.
        </li>
        <li>
          <strong>(a)(12) and (a)(13), code of ethics.</strong> The code, violations and action taken,
          acknowledgments, access person reports under{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204A-1">Rule 204A-1(b)</a>,
          and pre-approval decisions with reasons.
        </li>
        <li>
          <strong>(a)(14), disclosure documents.</strong> Each brochure, supplement and Form CRS and every
          amendment, any separate summary of material changes, and a record of the dates each was given to a
          client or a prospect who became a client.
        </li>
        <li>
          <strong>(a)(15), testimonials, endorsements and ratings.</strong> Disclosures given if not in the
          advertisement, the basis for believing each complies with{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1">Rule 206(4)-1</a>,
          and the names of affiliated promoters.
        </li>
        <li>
          <strong>(a)(16), performance support.</strong> Everything "necessary to form the basis for or
          demonstrate the calculation" of any performance you present outside the firm.
        </li>
        <li>
          <strong>(a)(17), compliance program.</strong> Policies under{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7">Rule 206(4)-7(a)</a>,
          records documenting each annual review under 206(4)-7(b), and any custody internal control report.
        </li>
        <li>
          <strong>(a)(19), intended audience</strong> for any hypothetical performance.
        </li>
        <li>
          <strong>(a)(25), Regulation S-P.</strong> The safeguards, incident response, service provider oversight
          and disposal policies under{' '}
          <a href="https://www.ecfr.gov/current/title-17/section-248.30">17 CFR 248.30</a>, documentation of any
          detected incident and the response, the notification analysis and any notice sent, and any service
          provider contract. Paragraphs (a)(20) to (a)(24) are reserved.
        </li>
      </ul>
      <p>
        If you have custody of client funds or securities, 204-2(b) adds a journal of client transactions, a
        ledger per client, confirmations and a position record. If you manage portfolios, (c)(1) requires
        purchases, sales and current positions by client. If you vote proxies, (c)(2) applies. One record can
        satisfy several paragraphs without a duplicate copy (204-2(h)(2)).
      </p>

      <h2>Can RIA records be kept electronically?</h2>
      <p>
        Yes. Rule 204-2(g) allows electronic storage media if the adviser:
      </p>
      <ol>
        <li>arranges and indexes records to permit easy location, access and retrieval of any particular record;</li>
        <li>
          promptly provides examiners, on request, a legible, true and complete copy in the stored format, a
          printout, and the means to access, view and print the records;
        </li>
        <li>separately stores a duplicate copy for the full retention period;</li>
        <li>
          maintains procedures to reasonably safeguard records from loss, alteration or destruction, to limit
          access to authorized personnel and the Commission, and to make sure any scan of a paper original is
          complete, true and legible.
        </li>
      </ol>
      <p>
        A single cloud folder with no backup and no index is unlikely to meet the duplicate copy and retrieval
        conditions. The <a href="https://www.sec.gov/files/exam-handbook.pdf">SEC Exam Handbook</a> says the
        Commission expects records to be available within 24 hours in most circumstances, which is a practical
        test of the indexing requirement.
      </p>

      <h2>What happens to the records if the firm closes?</h2>
      <p>
        Rule 204-2(f), not (e), covers this. Before ceasing business, the adviser must "arrange for and be
        responsible for the preservation" of the records for the rest of each retention period, and notify
        the Commission in writing of the exact address where they will be kept. Organizational documents under
        (e)(2) must be preserved until at least three years after termination of the enterprise. Retention
        periods keep running after the firm stops advising, so a firm that closes in 2027 can still owe records
        into the 2030s.
      </p>

      <h2>What changed in 2025 and 2026?</h2>
      <p>
        Nothing in the rule text. The eCFR version history shows the last amendment to Rule 204-2 in November
        2024, and no change in 2025 or 2026 as of this page's date. What did change is when (a)(25) bites: it
        was added by the Regulation S-P amendments in{' '}
        <a href="https://www.sec.gov/files/rules/final/2024/34-100155.pdf">Release 34-100155</a>, and smaller
        advisers (under $1.5 billion in assets under management) had to comply from 3 June 2026. See{' '}
        <Link to="/guides/reg-s-p-vendor-oversight">Reg S-P vendor oversight</Link>.
      </p>
      <p>
        Plumb records each policy version, annual review report, marketing review and vendor review as a dated
        entry in a hash chain, so a later edit is visible, and its exam binder export is an indexed copy of
        those records. It does not replace your email archive, custodian records or accounting system,
        which still need their own retention settings.
      </p>
    </>
  );
}
