import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'new-ria-compliance-calendar',
  title: 'New RIA compliance calendar: first-year deadlines',
  description:
    'First-year deadlines for a newly SEC-registered adviser with a 31 December year end: Form ADV, brochure, code of ethics, 13F, Form PF, IARD renewal and IAR CE.',
  published: '2026-10-30',
  updated: '2026-10-30',
  answer:
    'With a 31 December fiscal year end, the fixed dates are: Form ADV annual amendment by 31 March (90 days), brochure or summary of material changes to clients by 30 April (120 days), code of ethics transaction reports 30 days after each quarter, and Form 13F 45 days after each quarter if you file it. IARD renewal dates are published by FINRA each year (9 November and 7 December in 2026).',
  sources: [
    {
      label: 'Rule 204-1, amendments to Form ADV, 17 CFR 275.204-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-1',
    },
    {
      label: 'Rule 204-3, delivery of brochures, 17 CFR 275.204-3 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-3',
    },
    {
      label: 'Form ADV General Instructions (Instruction 4, annual updating amendments), SEC',
      url: 'https://www.sec.gov/about/forms/formadv-instructions.pdf',
    },
    {
      label: 'Form CRS instructions (General Instruction 8, amendments), SEC',
      url: 'https://www.sec.gov/files/formcrs.pdf',
    },
    {
      label: 'Rule 204A-1, investment adviser codes of ethics, 17 CFR 275.204A-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204A-1',
    },
    {
      label: 'Rule 206(4)-7, compliance procedures and practices, 17 CFR 275.206(4)-7 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7',
    },
    {
      label: 'Rule 206(4)-2(a)(4), custody surprise examination, 17 CFR 275.206(4)-2 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-2',
    },
    {
      label: 'Rule 204(b)-1, Form PF, 17 CFR 275.204(b)-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204(b)-1',
    },
    {
      label: 'Rule 203A-2(c), advisers expecting eligibility within 120 days (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.203A-2',
    },
    {
      label: 'Frequently Asked Questions About Form 13F (Question 25), SEC staff',
      url: 'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/frequently-asked-questions-about-form-13f',
    },
    {
      label: 'FINRA, 2027 Renewal Program Calendar (IARD)',
      url: 'https://iard.com/sites/iard/files/2026-08/2027-renewal-program-calendar.pdf',
    },
    {
      label: 'SEC Division of Examinations, Fiscal Year 2026 Examination Priorities',
      url: 'https://www.sec.gov/files/2026-exam-priorities.pdf',
    },
    {
      label: 'Regulation S-P amendments, Release 34-100155 (May 2024), SEC',
      url: 'https://www.sec.gov/files/rules/final/2024/34-100155.pdf',
    },
    {
      label: 'Form PF compliance date extension to 1 July 2027 (Aug 2026), SEC',
      url: 'https://www.sec.gov/rules-regulations/2026/08/s7-22-22',
    },
    {
      label: 'IAR continuing education FAQ, Colorado Division of Securities (NASAA model rule)',
      url: 'https://securities.colorado.gov/sites/securities/files/documents/Investment%20Adviser%20Representative%20Continuing%20Education%20Frequently%20Asked%20Questions.pdf',
    },
  ],
  faq: [
    {
      q: 'I registered in November. Is my first Form ADV annual amendment still due on 31 March?',
      a: 'Rule 204-1(a)(1) requires the annual updating amendment within 90 days of the end of each fiscal year, and it does not carve out a short first year. With a 31 December year end, plan on filing by 31 March, even if you registered only weeks before year end.',
    },
    {
      q: 'I am the only person at the firm. Do I file code of ethics reports to myself?',
      a: 'No. Rule 204A-1(d) says an adviser with only one access person does not have to submit reports to itself, provided it keeps records of all the holdings and transactions that would otherwise be reported. Keep those records on the same schedule so an examiner can see them.',
    },
    {
      q: 'When will the SEC examine a new adviser?',
      a: 'The SEC does not publish a timetable. Its fiscal year 2026 examination priorities say the Division will prioritize advisers that have never been examined, with particular emphasis on recently registered advisers. Build the record from your first day so the first request list is easy to answer.',
    },
    {
      q: 'Do these dates apply to state-registered advisers?',
      a: 'Many do, in a different form. Form ADV amendments and IARD renewal apply to state registrants too, but codes of ethics, custody, books and records and privacy rules come from each state, often based on NASAA model rules. Check your state securities regulator.',
    },
  ],
  related: ['reg-s-p-vendor-oversight', 'form-crs-website', 'marketing-books-and-records', 'plumb-vs-ria-in-a-box-vs-smartria'],
};

export default function Body() {
  return (
    <>
      <p>
        For an SEC-registered adviser with a 31 December fiscal year end, the dates set by rule are fixed
        offsets from the year end or the calendar quarter. Form ADV annual updating amendment: 31 March,
        under <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-1">Rule 204-1(a)(1)</a>.
        Brochure, or a summary of material changes with an offer of the brochure, to each client: 30 April,
        under <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-3">Rule 204-3(b)(2)</a>.
        Code of ethics transaction reports: 30 January, 30 April, 30 July and 30 October. Dates published
        annually by someone else, mainly FINRA's IARD renewal programme, change each year and must be
        checked. This page is general information, not legal advice.
      </p>

      <h2>What is due as soon as you register?</h2>
      <ul>
        <li>
          <strong>Code of ethics initial holdings reports.</strong> Each access person reports holdings no
          later than 10 days after becoming an access person, with information current as of a date no more
          than 45 days before that (
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204A-1">Rule 204A-1(b)(1)(ii)(A)</a>).
          A firm whose only access person is the owner does not report to itself under Rule 204A-1(d), but
          must keep records of the same holdings and transactions.
        </li>
        <li>
          <strong>Brochure and Form CRS at the start of each relationship.</strong> Deliver the brochure
          before or at the time of the advisory contract (Rule 204-3(b)(1)) and, for retail investors, Form CRS
          at the same point. See <Link to="/guides/form-crs-website">posting Form CRS on your website</Link>.
        </li>
        <li>
          <strong>Regulation S-P.</strong> The 2024 amendments (
          <a href="https://www.sec.gov/files/rules/final/2024/34-100155.pdf">Release 34-100155</a>) applied to
          smaller entities from 3 June 2026, so a new registrant needs an incident response programme and
          service provider oversight from day one. See{' '}
          <Link to="/guides/reg-s-p-vendor-oversight">Reg S-P vendor oversight</Link>.
        </li>
        <li>
          <strong>Custody.</strong> If you have custody and need a surprise examination, the agreement with
          the accountant must provide for the first examination within six months of becoming subject to{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-2">Rule 206(4)-2(a)(4)</a>,
          then once each calendar year at a time the accountant chooses without notice.
        </li>
        <li>
          <strong>The 120-day check.</strong> If you registered under{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.203A-2">Rule 203A-2(c)</a>{' '}
          on a reasonable expectation of becoming eligible for SEC registration within 120 days, you must file
          Form ADV-W within 120 days of your registration becoming effective if you would then be prohibited
          from SEC registration.
        </li>
        <li>
          <strong>State notice filings.</strong> SEC registrants make notice filings and pay fees in the states
          that require them, through IARD. Requirements vary by state.
        </li>
      </ul>

      <h2>Month by month: first full year (2027)</h2>
      <p>
        "Fixed" means the date follows from a rule and your fiscal year end. "Published" means a body sets it
        each year. Several 2027 dates fall on a weekend, so file before the date rather than after it.
      </p>
      <table>
        <thead>
          <tr>
            <th>Month</th>
            <th>Deadline</th>
            <th>Source</th>
            <th>Type</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>January</td>
            <td>Q4 2026 transaction reports by 30 Jan; annual holdings reports if you chose this date; IARD final statement payment by 22 Jan</td>
            <td>Rule 204A-1(b); FINRA renewal calendar</td>
            <td>Fixed; holdings date is yours; IARD published</td>
          </tr>
          <tr>
            <td>February</td>
            <td>Form 13F for Q4 2026 by 14 Feb, if you had $100 million or more in 13(f) securities on the last trading day of any month in 2026</td>
            <td>Rule 13f-1; 13F FAQ Q25</td>
            <td>Fixed</td>
          </tr>
          <tr>
            <td>March</td>
            <td>Form ADV annual updating amendment (Parts 1 and 2) by 31 Mar</td>
            <td>Rule 204-1(a)(1); Form ADV Instruction 4</td>
            <td>Fixed</td>
          </tr>
          <tr>
            <td>April</td>
            <td>Brochure or summary of material changes to clients by 30 Apr (if there were material changes); Q1 transaction reports by 30 Apr; Form PF annual by 30 Apr if you manage $150 million or more in private funds</td>
            <td>Rule 204-3(b)(2); Rule 204A-1(b)(2); Rule 204(b)-1</td>
            <td>Fixed</td>
          </tr>
          <tr>
            <td>May</td>
            <td>Form 13F for Q1 by 15 May, if a filer</td>
            <td>Rule 13f-1</td>
            <td>Fixed</td>
          </tr>
          <tr>
            <td>June, July</td>
            <td>Q2 transaction reports by 30 Jul</td>
            <td>Rule 204A-1(b)(2)</td>
            <td>Fixed</td>
          </tr>
          <tr>
            <td>August</td>
            <td>Form 13F for Q2 by 14 Aug, if a filer; FINRA usually posts the next renewal calendar around now</td>
            <td>Rule 13f-1; FINRA</td>
            <td>Fixed; IARD published</td>
          </tr>
          <tr>
            <td>September, October</td>
            <td>Q3 transaction reports by 30 Oct; a sensible window for the annual compliance review</td>
            <td>Rule 204A-1(b)(2); Rule 206(4)-7(b)</td>
            <td>Fixed; review date is yours</td>
          </tr>
          <tr>
            <td>November</td>
            <td>Form 13F for Q3 by 14 Nov, if a filer; IARD preliminary renewal statements (9 Nov in 2026)</td>
            <td>Rule 13f-1; FINRA renewal calendar</td>
            <td>Fixed; IARD published</td>
          </tr>
          <tr>
            <td>December</td>
            <td>IARD preliminary statement payment (7 Dec in 2026); IAR continuing education, 12 credits, by 31 Dec in adopting states; annual compliance review completed within 12 months</td>
            <td>FINRA renewal calendar; NASAA IAR CE model rule; Rule 206(4)-7(b)</td>
            <td>IARD published; CE fixed</td>
          </tr>
        </tbody>
      </table>
      <p>
        The 2026 renewal dates come from FINRA's{' '}
        <a href="https://iard.com/sites/iard/files/2026-08/2027-renewal-program-calendar.pdf">2027 Renewal Program Calendar</a>:
        preliminary statements on 9 November 2026, payment received by 7 December 2026, final statement
        payment by 22 January 2027. Do not assume the same dates for later years.
      </p>

      <h2>Which items have no fixed date?</h2>
      <ul>
        <li>
          <strong>Form CRS amendments.</strong> File within 30 days of any information becoming materially
          inaccurate, and tell existing retail clients within 60 days (
          <a href="https://www.sec.gov/files/formcrs.pdf">Form CRS General Instruction 8</a>). Form ADV
          Instruction 4 says you may, but need not, file Form CRS with the annual amendment.
        </li>
        <li>
          <strong>Other-than-annual Form ADV amendments.</strong> File promptly when the items listed in Form
          ADV Instruction 4 become inaccurate or materially inaccurate.
        </li>
        <li>
          <strong>Annual compliance review.</strong>{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7">Rule 206(4)-7(b)</a>{' '}
          requires a review "no less frequently than annually". You choose the date. Write the review down.
        </li>
        <li>
          <strong>Annual holdings reports.</strong> At least once each 12 months on a date you select, with
          information no more than 45 days old.
        </li>
        <li>
          <strong>Form PF changes.</strong> The 2024 Form PF amendments now have a compliance date of 1 July
          2027, after an{' '}
          <a href="https://www.sec.gov/rules-regulations/2026/08/s7-22-22">extension in August 2026</a>.
        </li>
      </ul>

      <h2>When does the SEC examine a new adviser?</h2>
      <p>
        No date is published. The Division of Examinations'{' '}
        <a href="https://www.sec.gov/files/2026-exam-priorities.pdf">fiscal year 2026 priorities</a> say: "As
        with previous years, the Division will prioritize examinations of advisers that have never been
        examined, with particular emphasis on recently registered advisers." The same document lists
        Regulation S-P and vendor oversight as a focus. Expect the request list to ask for evidence that each
        deadline above was met, not only the policy that describes it.
      </p>
      <p>
        IAR continuing education under the NASAA model rule is 12 credits a year (6 ethics and professional
        responsibility, 6 products and practice) by 31 December, and only in jurisdictions that have adopted
        it. More than 20 have, so check NASAA's current list for each state where your representatives
        register. State-registered advisers follow state versions of most of these rules.
      </p>
      <p>
        Plumb generates this calendar from your fiscal year end and firm profile, marks the IARD dates as
        approximate, and stores each completion with an evidence note for the{' '}
        <Link to="/guides/marketing-books-and-records">exam binder</Link>.
      </p>
    </>
  );
}
