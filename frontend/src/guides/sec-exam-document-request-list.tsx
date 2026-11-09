import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'sec-exam-document-request-list',
  title: 'SEC exam document request list for small RIAs',
  description:
    'What a typical SEC initial request list asks a small adviser for, by category, with the rule behind each record: Rule 204-2, 206(4)-7, 204A-1, Reg S-P.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'There is no fixed SEC form. In September 2023 the Division of Examinations published "Typical Initial Information Examiners Request of Investment Advisers": firm and organizational information, compliance policies and annual reviews, client and account data, trading and code of ethics records, advertisements and performance, financial records, custody, and information security. Most items are records Rule 204-2 or another Advisers Act rule already requires you to keep.',
  sources: [
    {
      label: 'SEC Risk Alert and attachment, Typical Initial Information Examiners Request of Investment Advisers (6 Sep 2023)',
      url: 'https://www.sec.gov/files/risk-alert-ia-risk-and-requesting-documents-090623.pdf',
    },
    {
      label: 'SEC Risk Alert, Observations from Examinations of Newly-Registered Advisers (27 Mar 2023)',
      url: 'https://www.sec.gov/files/risk-alert-newly-registered-ias-032723.pdf',
    },
    {
      label: 'SEC Division of Examinations, The SEC Exam Handbook (Oct 2026)',
      url: 'https://www.sec.gov/files/exam-handbook.pdf',
    },
    {
      label: 'Rule 204-2, books and records, 17 CFR 275.204-2 (eCFR)',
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
      label: 'Rule 206(4)-2, custody of funds or securities of clients (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-2',
    },
    {
      label: 'Rules 204-1, 204-3 and 204-5, Form ADV amendments, brochure and Form CRS delivery (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-5',
    },
    {
      label: 'Regulation S-P, 17 CFR 248.30 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/section-248.30',
    },
    {
      label: 'SEC Division of Examinations, Fiscal Year 2027 Examination Priorities (Oct 2026)',
      url: 'https://www.sec.gov/files/2027-exam-priorities.pdf',
    },
  ],
  faq: [
    {
      q: 'Does the SEC publish the exact request list it will send me?',
      a: 'No. The September 2023 risk alert attaches a list of the typical initial information requested from an adviser without additional activities such as private funds, but it says the scope, and so the documents requested, vary from exam to exam. Supplemental requests follow during the exam.',
    },
    {
      q: 'What review period does the request cover?',
      a: 'The letter defines it. The March 2023 risk alert says staff request information and documents for a defined review period. For a newly registered adviser that is often most or all of the time since registration, so records from the first weeks matter.',
    },
    {
      q: 'Do I have to produce documents a rule does not require me to keep?',
      a: 'Some items on the typical list, such as a risk and conflicts inventory, are not named in any recordkeeping rule. Staff can ask for them, and having none is itself an answer. Focus first on the records Rule 204-2 and the other rules require, then the evidence your own policies say you create.',
    },
    {
      q: 'How do I send the documents?',
      a: 'The 2023 attachment says requests are generally sent through secure email and responses are typically provided electronically. The request letter gives formatting and transmission instructions. If something is privileged, the handbook asks for a privilege log.',
    },
  ],
  related: ['first-sec-exam-new-ria', 'ria-books-and-records-retention', 'ria-annual-compliance-review-template', 'ria-code-of-ethics-small-firm'],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        The SEC does not issue a standard request form. What it has published is an attachment to its{' '}
        <a href="https://www.sec.gov/files/risk-alert-ia-risk-and-requesting-documents-090623.pdf">6 September 2023 risk alert</a>{' '}
        titled "Typical Initial Information Examiners Request of Investment Advisers", describing what staff
        "may request and review during a typical examination of an adviser that does not engage in additional
        activities and/or have additional relationships (e.g., manage private funds)". The alert says the
        scope, "and consequently the documents requested, will vary from examination to examination", and that
        some items may come in supplemental requests rather than the first letter. The table below groups that
        list for a small adviser and ties each category to the rule that requires the record. It is general
        information, not legal advice.
      </p>

      <h2>What is on a typical SEC initial request list?</h2>
      <p>
        The 2023 alert says the initial request typically covers four things: general information about the
        business, the compliance risks you identified and the policies addressing them, information to test
        trading, and information for staff to run their own compliance testing. The March 2023{' '}
        <a href="https://www.sec.gov/files/risk-alert-newly-registered-ias-032723.pdf">risk alert on newly registered advisers</a>{' '}
        adds two items new firms are typically asked for: documentation supporting eligibility for SEC
        registration, and reasons for departure of former personnel.
      </p>
      <table>
        <thead>
          <tr>
            <th>Category on the request list</th>
            <th>Typical items</th>
            <th>Rule that requires the record</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Organization and personnel</td>
            <td>Org chart, owners and control persons, affiliates, current and former supervised persons</td>
            <td>Form ADV Part 1A and Schedules A and B; Rule 204-2(e)(2) for charters and minute books</td>
          </tr>
          <tr>
            <td>Clients and agreements</td>
            <td>Client list with account type, discretion, custodian, fees; advisory agreements; powers of attorney</td>
            <td>Rule 204-2(a)(8), (a)(9), (a)(10); (c)(1) for clients receiving supervisory or management services</td>
          </tr>
          <tr>
            <td>Disclosures and filings</td>
            <td>Form ADV including the brochure, Form CRS, delivery records</td>
            <td>Rules 204-1, 204-3, 204-5; Rule 204-2(a)(14) (copies and the dates each was given)</td>
          </tr>
          <tr>
            <td>Compliance program</td>
            <td>Policies in effect for the review period, annual and interim reviews, compliance exceptions, tests performed, training</td>
            <td>Rule 206(4)-7; Rule 204-2(a)(17)(i) and (ii)</td>
          </tr>
          <tr>
            <td>Complaints and correspondence</td>
            <td>Client complaints and the process for monitoring communications, including electronic communication</td>
            <td>Rule 204-2(a)(7), written communications about advice, funds and securities, orders, and performance</td>
          </tr>
          <tr>
            <td>Code of ethics</td>
            <td>The code, acknowledgments, access person list, holdings and transaction reports, exemptions</td>
            <td>Rule 204A-1; Rule 204-2(a)(12) and (a)(13)</td>
          </tr>
          <tr>
            <td>Trading and portfolio management</td>
            <td>Trade blotter, holdings by client, best execution review, trade errors, allocations</td>
            <td>Rule 204-2(a)(3) order memoranda; (c)(1) purchases, sales and positions by client</td>
          </tr>
          <tr>
            <td>Marketing and performance</td>
            <td>Every advertisement (websites, social media, newsletters, pitch books), performance, testimonials, endorsements, third-party ratings</td>
            <td>Rule 206(4)-1; Rule 204-2(a)(11), (a)(15), (a)(16), (a)(19)</td>
          </tr>
          <tr>
            <td>Financial records and fees</td>
            <td>Balance sheet, trial balance, income statement, cash receipts and disbursements journal, general ledger, fee calculations</td>
            <td>Rule 204-2(a)(1), (a)(2), (a)(4), (a)(5), (a)(6)</td>
          </tr>
          <tr>
            <td>Custody</td>
            <td>Custodian details, surprise examination engagement letters and reports, custodial confirmation of positions</td>
            <td>Rule 206(4)-2; Rule 204-2(b) if you have custody; (a)(17)(iii) internal control reports</td>
          </tr>
          <tr>
            <td>Information security</td>
            <td>Safeguards for customer records, access controls, business continuity plan, incidents and remediation</td>
            <td>Regulation S-P, 17 CFR 248.30; Rule 204-2(a)(25)</td>
          </tr>
        </tbody>
      </table>
      <p>
        Not every row applies to every firm. Rule 204-2(b) only applies if you have custody or possession of
        client funds or securities, and the private fund items on the full list are left out here. Marketing
        records are covered in detail in{' '}
        <Link to="/guides/marketing-books-and-records">books and records for marketing</Link>.
      </p>

      <h2>Which items are not required by a specific recordkeeping rule?</h2>
      <p>
        A few items on the 2023 list have no dedicated paragraph in Rule 204-2:
      </p>
      <ul>
        <li>
          <strong>Inventory of compliance risks and conflicts of interest</strong>, "and notations regarding
          changes made to the inventory". It is listed as the basis for your policies.
        </li>
        <li>
          <strong>Business continuity plan.</strong> The 2023 newly registered risk alert cites the 2003
          Compliance Rule adopting release, which says policies should address business continuity, and lists
          missing continuity and succession plans as an observed issue.
        </li>
        <li>
          <strong>Compliance consultant reports</strong> and documentation of training attendance.
        </li>
      </ul>
      <p>
        Staff can ask for these, so if your policies say you keep them, keep them.
      </p>

      <h2>How do new advisers get caught out?</h2>
      <p>
        The pattern in the 2023 newly registered risk alert is a gap between what the documents say and what
        happened: policies "not followed by advisory personnel", annual reviews that did not assess the
        adequacy and effectiveness of the policies, and marketing claims advisers "were unable to substantiate".
        The fiscal year 2027{' '}
        <a href="https://www.sec.gov/files/2027-exam-priorities.pdf">examination priorities</a> say exams
        "will also typically analyze an adviser's annual compliance review". So the request list is answered
        by evidence: the dated review, the approval note on an advertisement, the quarterly report that came
        in on time.
      </p>

      <h2>How long do I have to respond?</h2>
      <p>
        The <a href="https://www.sec.gov/files/exam-handbook.pdf">SEC Exam Handbook</a> says the Commission
        expects records "should be available to staff within 24 hours" in most circumstances, and that "in
        practice, the staff usually provides two weeks to produce records in response to the initial
        information request". Reasonable extensions or rolling productions are granted where appropriate. The
        2023 attachment says requests are generally sent by secure email and responses provided
        electronically. See <Link to="/guides/first-sec-exam-new-ria">what to expect in a first SEC exam</Link>{' '}
        for the rest of the process.
      </p>
      <p>
        Plumb's exam binder export includes a document request index that marks each category as held,
        partial, a gap, or kept elsewhere. The records it holds itself are adopted policy versions, annual
        review reports, marketing review records, the promoters and ratings register, the compliance calendar
        with an evidence note for each completed deadline, and the Regulation S-P vendor register. Trade
        blotters, custodian statements and financial records still come from the systems that produce them.
      </p>
    </>
  );
}
