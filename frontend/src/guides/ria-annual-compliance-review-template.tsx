import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

const RULE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7';
const BOOKS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2';
const RELEASE = 'https://www.govinfo.gov/content/pkg/FR-2003-12-24/pdf/03-31544.pdf';
const RELEASE_PAGE = 'https://www.sec.gov/rule-release/ia-2204';
const RA2026 =
  'https://www.sec.gov/files/examinations-observations-regarding-investment-adviser-annual-compliance-review-091426.pdf';
const RA2023 = 'https://www.sec.gov/files/risk-alert-newly-registered-ias-032723.pdf';
const PRIORITIES = 'https://www.sec.gov/files/2027-exam-priorities.pdf';
const CUSTODY = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-2';
const PROXY = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-6';
const SP = 'https://www.ecfr.gov/current/title-17/chapter-II/part-248/subpart-A/section-248.30';

export const meta: GuideMeta = {
  slug: 'ria-annual-compliance-review-template',
  title: 'RIA annual compliance review template (Rule 206(4)-7)',
  description:
    'A Rule 206(4)-7 annual review template for small RIAs: what the rule requires, what to test in each area, what evidence to keep and how to write it up.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'Rule 206(4)-7(b) requires an SEC-registered adviser to review, no less frequently than annually, the adequacy of its compliance policies and procedures and the effectiveness of their implementation. A usable review tests each policy area against what actually happened, considers the year\'s compliance matters, business changes and rule changes, records who reviewed what and when, lists findings and tracks each fix to completion. Rule 204-2(a)(17)(ii) requires keeping those records.',
  sources: [
    { label: 'Rule 206(4)-7, compliance procedures and practices, 17 CFR 275.206(4)-7 (eCFR)', url: RULE },
    { label: 'Rule 204-2, books and records, incl. (a)(17), 17 CFR 275.204-2 (eCFR)', url: BOOKS },
    {
      label: 'Compliance Programs of Investment Companies and Investment Advisers, Release IA-2204 (17 Dec 2003), 68 FR 74714 (Federal Register PDF)',
      url: RELEASE,
    },
    { label: 'Release IA-2204 landing page, SEC', url: RELEASE_PAGE },
    {
      label: 'SEC Risk Alert, Examinations Observations Regarding Investment Adviser Annual Compliance Reviews (14 Sep 2026)',
      url: RA2026,
    },
    { label: 'SEC Risk Alert, Observations from Examinations of Newly-Registered Advisers (27 Mar 2023)', url: RA2023 },
    { label: 'SEC Division of Examinations, Fiscal Year 2027 Examination Priorities', url: PRIORITIES },
    { label: 'Rule 206(4)-2, custody, 17 CFR 275.206(4)-2 (eCFR)', url: CUSTODY },
    { label: 'Rule 206(4)-6, proxy voting, 17 CFR 275.206(4)-6 (eCFR)', url: PROXY },
    { label: 'Regulation S-P, 17 CFR 248.30 (eCFR)', url: SP },
  ],
  faq: [
    {
      q: 'Does the annual review have to be a written report?',
      a: 'Rule 206(4)-7 does not prescribe a format, and the formal written report to a board in Rule 38a-1 applies to funds, not advisers. But Rule 204-2(a)(17)(ii) requires an adviser to keep records documenting the review, and in practice a dated written report with workpapers is the clearest way to do that.',
    },
    {
      q: 'Can annual staff training or attestations count as the annual review?',
      a: 'No. The September 2026 risk alert lists advisers that, instead of performing any annual review, said that compliance training or annual attestations from personnel satisfied the requirement. The staff treated that as a failure to conduct the review.',
    },
    {
      q: 'When is my first annual review due after registration?',
      a: 'The rule says no less frequently than annually. The 2003 adopting release allowed 18 months for the first review only as a transition when the rule took effect in 2004, and the September 2026 risk alert cites first reviews done 18 months after registration as untimely. Plan on 12 months.',
    },
    {
      q: 'Can a one-person firm review its own program?',
      a: 'Yes. The rule requires the adviser to conduct the review and the chief compliance officer administers the program, so a sole owner who is also the CCO can perform it. Some firms add an outside reviewer for a second view, but the rule does not require one.',
    },
  ],
  related: [
    'new-ria-compliance-calendar',
    'first-sec-exam-new-ria',
    'sec-exam-document-request-list',
    'ria-books-and-records-retention',
  ],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        Under <a href={RULE}>Rule 206(4)-7(b)</a>, it is unlawful for an SEC-registered adviser to provide advice unless
        it reviews, "no less frequently than annually, the adequacy of the policies and procedures established pursuant
        to this section and the effectiveness of their implementation." The rule does not prescribe a form. What it
        does require is a real test of whether your policies fit your business and whether you followed them, and{' '}
        <a href={BOOKS}>Rule 204-2(a)(17)(ii)</a> requires you to keep "any records documenting" that review. The
        template below is a starting point that the chief compliance officer adapts to the firm. It is general
        information, not legal advice.
      </p>

      <h2>What does Rule 206(4)-7 actually require?</h2>
      <p>
        Three things: (a) written policies and procedures reasonably designed to prevent violations of the Advisers Act
        and its rules, (b) the annual review, and (c) a chief compliance officer, a supervised person responsible for
        administering the policies. The adopting release,{' '}
        <a href={RELEASE}>Release IA-2204 (17 December 2003)</a>, explains what the review should cover: it "should
        consider any compliance matters that arose during the previous year, any changes in the business activities of
        the adviser or its affiliates, and any changes in the Advisers Act or applicable regulations that might suggest a
        need to revise the policies or procedures." It adds that advisers "should consider the need for interim reviews
        in response to significant compliance events, changes in business arrangements, and regulatory developments."
      </p>
      <p>
        The same release lists the issues an adviser's policies should address "at a minimum", to the extent relevant:
        portfolio management (including allocation of opportunities and consistency with client objectives); trading
        practices (best execution, soft dollars, allocation of aggregated trades); proprietary and personal trading;
        accuracy of disclosures to investors, clients and regulators, including account statements and advertisements;
        safeguarding client assets; accurate creation and secure maintenance of required records; marketing; valuation
        of holdings and the fees based on them; privacy of client records; and business continuity. That list is the
        natural skeleton for the review.
      </p>

      <h2>What should an annual compliance review template cover?</h2>
      <p>
        Each row below is one area. Drop rows that do not apply and add any area that is central to your business. The
        test column is about what happened during the review period, not whether a policy exists.
      </p>
      <table>
        <thead>
          <tr>
            <th>Area</th>
            <th>What to test</th>
            <th>Evidence to keep</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Program and risk inventory</td>
            <td>Do the policies cover every risk the business actually has? What changed this year (services, clients, staff, vendors, rules)?</td>
            <td>Dated risk inventory, list of changes, the policy version reviewed</td>
          </tr>
          <tr>
            <td>Disclosures and filings</td>
            <td>Form ADV, brochure, supplements and Form CRS match practice; annual and other-than-annual amendments filed on time; delivery dates recorded</td>
            <td>Filing confirmations, delivery log, a sample of client files</td>
          </tr>
          <tr>
            <td>Marketing</td>
            <td>Sample of ads, website and social posts against Rule 206(4)-1; approvals recorded before use; Form ADV Item 5.L accurate</td>
            <td>Ad copies, review log, substantiation files</td>
          </tr>
          <tr>
            <td>Code of ethics</td>
            <td>Acknowledgments, initial and annual holdings reports and quarterly transaction reports received on time and reviewed; pre-clearance of IPOs and limited offerings</td>
            <td>Reports with review sign-off, exceptions</td>
          </tr>
          <tr>
            <td>Portfolio management</td>
            <td>Sample accounts consistent with stated objectives and risk tolerance; any allocation of opportunities fair and as disclosed</td>
            <td>Sample list, notes on each account tested</td>
          </tr>
          <tr>
            <td>Trading</td>
            <td>Periodic best execution review performed; aggregation and allocation as disclosed; trade errors handled per policy</td>
            <td>Best execution memo, error log</td>
          </tr>
          <tr>
            <td>Fees and billing</td>
            <td>Recalculate a sample of bills against agreements and Form ADV: rates, breakpoints, proration, refunds on termination</td>
            <td>Recalculation workpaper, corrections made</td>
          </tr>
          <tr>
            <td>Custody</td>
            <td>Map every source of custody under <a href={CUSTODY}>Rule 206(4)-2</a> (fee deduction, standing letters of authorization, passwords); surprise exam arranged where required</td>
            <td>Custody map, accountant engagement</td>
          </tr>
          <tr>
            <td>Client data</td>
            <td><a href={SP}>Regulation S-P</a> safeguards, incident response program and service provider oversight in place and followed; any incidents handled</td>
            <td>Vendor inventory, incident log, notices</td>
          </tr>
          <tr>
            <td>Books and records</td>
            <td>Required records exist, are retrievable and are retained for the required periods, including email and texts</td>
            <td>Retrieval test results</td>
          </tr>
          <tr>
            <td>Proxy voting</td>
            <td>If you vote, <a href={PROXY}>Rule 206(4)-6</a> policies followed; if you do not, disclosures and practice say the same</td>
            <td>Vote records or disclosure check</td>
          </tr>
          <tr>
            <td>Outsourcing and vendors</td>
            <td>Each delegated function (billing, IT, compliance support) is overseen as the policies say</td>
            <td>Oversight notes per vendor</td>
          </tr>
          <tr>
            <td>Business continuity and succession</td>
            <td>Plan is current, contacts work, and there is a plan if the owner is unavailable</td>
            <td>Dated plan, test notes</td>
          </tr>
          <tr>
            <td>Complaints and exceptions</td>
            <td>Every complaint and compliance exception during the year is logged, resolved and reflected in the review</td>
            <td>Complaint and exception logs</td>
          </tr>
        </tbody>
      </table>
      <p>
        The rows mirror where examiners look. The fiscal year 2027{' '}
        <a href={PRIORITIES}>examination priorities</a> say the Division will review compliance program components
        "such as marketing, valuation, trading, portfolio management, disclosure and filings, and custody" and that
        "Examinations will also typically analyze an adviser's annual compliance review."
      </p>

      <h2>How should you document the annual review?</h2>
      <ul>
        <li>
          <strong>Scope and period.</strong> The dates covered and the policy version in effect. The 2026 risk alert
          found reviews that tested outdated, superseded policies.
        </li>
        <li>
          <strong>Who and when.</strong> Who performed each test, the date, and who signed off.
        </li>
        <li>
          <strong>Workpapers.</strong> The samples chosen and the result of each test. Keep them, not just the summary.
        </li>
        <li>
          <strong>Findings.</strong> Each gap or violation found, including incidents already known during the year.
        </li>
        <li>
          <strong>Remediation.</strong> Each fix with an owner and due date, and a later note confirming it was done.
        </li>
        <li>
          <strong>Policy changes.</strong> What was amended as a result, with the new version dated.
        </li>
      </ul>
      <p>
        If your own procedures say the review will be a written report or use specific checklists, follow them exactly.
        Examiners compare the review to what your manual promised.
      </p>

      <h2>What has the SEC found wrong with annual reviews?</h2>
      <p>
        The Division of Examinations' <a href={RA2026}>risk alert of 14 September 2026</a> is devoted to this rule. It
        reports advisers that "did not perform reviews of their compliance policies and procedures, at least annually",
        including gaps between years and "first reviews at 18 months post-registration with the Commission". It notes
        that the 18-month window in the 2003 release applied only to the 2004 transition. It also found advisers that
        relied on training or attestations instead of a review; policies requiring testing with no procedures for how to
        test; reviews that missed fee billing errors, proxy voting mismatches, custody gaps and marketing policies never
        updated for the Marketing Rule; documentation that was created but not kept; and recommended fixes that were
        never made, sometimes while the report said they had been.
      </p>
      <p>
        The earlier <a href={RA2023}>March 2023 alert on newly registered advisers</a> observed "annual compliance
        reviews that did not address the adequacy of the advisers' policies and procedures and the effectiveness of their
        implementation", and off-the-shelf manuals "that were not tailored for consistency with the advisers'
        operations". A template that is filled in without testing anything has the same problem.
      </p>
      <p>
        For timing, see the <Link to="/guides/new-ria-compliance-calendar">new RIA compliance calendar</Link>; for what
        an examiner will ask for, see the <Link to="/guides/sec-exam-document-request-list">SEC exam document request
        list</Link>. Plumb keeps the review as a dated record with the tests, findings and remediation items, each linked
        to its evidence, so the review and its follow-through can be produced together.
      </p>
    </>
  );
}
