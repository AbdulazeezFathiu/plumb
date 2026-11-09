import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

const COMPLIANCE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7';
const COE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204A-1';
const BROCHURE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-3';
const CRS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-5';
const BOOKS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2';
const MARKETING = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1';
const SP = 'https://www.ecfr.gov/current/title-17/chapter-II/part-248/subpart-A/section-248.30';
const CUSTODY = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-2';
const R120 = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.203A-2';
const S203A = 'https://www.law.cornell.edu/uscode/text/15/80b-3a';
const RA2023 = 'https://www.sec.gov/files/risk-alert-newly-registered-ias-032723.pdf';
const PRIORITIES = 'https://www.sec.gov/files/2027-exam-priorities.pdf';

export const meta: GuideMeta = {
  slug: 'new-ria-first-90-days',
  title: 'New RIA: the first 90 days after SEC registration',
  description:
    'What a newly SEC-registered adviser should set up first, and in what order: compliance program, CCO, code of ethics, Form CRS, records, marketing, Reg S-P.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'Have the compliance program running on the day registration becomes effective: written policies adopted and a chief compliance officer designated under Rule 206(4)-7, a code of ethics with initial holdings reports within 10 days, brochure and Form CRS delivery at signing, books and records set up, marketing reviewed before the first ad, a Regulation S-P program, and a custody check. Then confirm state notice filings, IAR registration and, if it applies, the Rule 203A-2(c) 120-day test.',
  sources: [
    { label: 'Rule 206(4)-7, compliance procedures and practices, 17 CFR 275.206(4)-7 (eCFR)', url: COMPLIANCE },
    { label: 'Rule 204A-1, investment adviser codes of ethics, 17 CFR 275.204A-1 (eCFR)', url: COE },
    { label: 'Rule 204-3, delivery of brochures and brochure supplements, 17 CFR 275.204-3 (eCFR)', url: BROCHURE },
    { label: 'Rule 204-5, delivery of Form CRS, 17 CFR 275.204-5 (eCFR)', url: CRS },
    { label: 'Rule 204-2, books and records, 17 CFR 275.204-2 (eCFR)', url: BOOKS },
    { label: 'Rule 206(4)-1, investment adviser marketing, 17 CFR 275.206(4)-1 (eCFR)', url: MARKETING },
    { label: 'Regulation S-P, 17 CFR 248.30 (eCFR)', url: SP },
    { label: 'Rule 206(4)-2, custody, 17 CFR 275.206(4)-2 (eCFR)', url: CUSTODY },
    { label: 'Rule 203A-2(c), advisers expecting eligibility within 120 days, 17 CFR 275.203A-2 (eCFR)', url: R120 },
    { label: 'Advisers Act section 203A, 15 U.S.C. 80b-3a (Cornell LII)', url: S203A },
    { label: 'SEC Risk Alert, Observations from Examinations of Newly-Registered Advisers (27 Mar 2023)', url: RA2023 },
    { label: 'SEC Division of Examinations, Fiscal Year 2027 Examination Priorities', url: PRIORITIES },
  ],
  faq: [
    {
      q: 'Can I adopt my compliance manual after registration and fix it later?',
      a: 'No. Rule 206(4)-7 makes it unlawful to provide investment advice unless the adviser has adopted and implemented written policies and procedures and designated a chief compliance officer, so both need to be in place when you start advising as an SEC registrant. You can and should refine the manual as the business takes shape.',
    },
    {
      q: 'I am the only access person. Do I still need a code of ethics?',
      a: 'Yes. Rule 204A-1 requires every SEC-registered adviser to have a written code of ethics. Under Rule 204A-1(d) a firm with only one access person does not have to submit reports to itself, but it must keep records of the holdings and transactions that would otherwise be reported.',
    },
    {
      q: 'Is deducting fees from client accounts custody?',
      a: 'Yes. Rule 206(4)-2 defines custody to include any arrangement authorizing you to withdraw client funds or securities from a custodian on your instruction. Paragraph (b)(3) relieves an adviser from the surprise examination when custody arises solely from fee deduction, if the other conditions of the rule are met.',
    },
    {
      q: 'Do my representatives need to register with states if the firm is SEC registered?',
      a: 'Often, yes. Section 203A(b)(1)(A) of the Advisers Act preserves state authority to license investment adviser representatives who have a place of business in the state. Check each state where your representatives have a place of business.',
    },
  ],
  related: [
    'new-ria-compliance-calendar',
    'first-sec-exam-new-ria',
    'ria-code-of-ethics-small-firm',
    'ria-books-and-records-retention',
  ],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        The first 90 days after SEC registration are about proving that the program on paper is running. The rules do
        not give a new adviser a grace period: <a href={COMPLIANCE}>Rule 206(4)-7</a> makes it unlawful to provide advice
        unless written policies are adopted and implemented and a chief compliance officer is designated. The SEC's
        fiscal year 2027 <a href={PRIORITIES}>examination priorities</a> say the Division "will continue to prioritize
        examinations of advisers that have never been examined, with particular emphasis on recently registered
        advisers." Below is a setup order for a one to five person firm. Dates that recur every year are in the{' '}
        <Link to="/guides/new-ria-compliance-calendar">new RIA compliance calendar</Link>. This is general information,
        not legal advice.
      </p>

      <h2>What must be in place on the day registration becomes effective?</h2>
      <ol>
        <li>
          <strong>Compliance policies and a CCO.</strong> Adopt written policies and procedures "reasonably designed to
          prevent violation" of the Advisers Act (<a href={COMPLIANCE}>Rule 206(4)-7(a)</a>) and designate a supervised
          person as chief compliance officer (Rule 206(4)-7(c)). Tailor the manual. The SEC's{' '}
          <a href={RA2023}>March 2023 risk alert on newly registered advisers</a> found "off-the-shelf compliance
          manuals that were not tailored for consistency with the advisers' operations and business lines", and CCOs
          given so many other duties they had limited time for compliance.
        </li>
        <li>
          <strong>Code of ethics.</strong> <a href={COE}>Rule 204A-1(a)</a> requires a written code with a standard of
          conduct, personal trading reporting, prompt reporting of violations to the CCO, and a written acknowledgment
          from each supervised person. Each access person files an initial holdings report "no later than 10 days after
          the person becomes an access person", current as of a date no more than 45 days earlier (Rule
          204A-1(b)(1)(ii)(A)). Collect the acknowledgments and initial reports in the first week.
        </li>
        <li>
          <strong>Client onboarding documents.</strong> Deliver the brochure "before or at the time you enter into an
          investment advisory contract" (<a href={BROCHURE}>Rule 204-3(b)(1)</a>), a brochure supplement for each
          supervised person who will advise the client (Rule 204-3(b)(3)), and, for retail investors, Form CRS at or
          before the contract (<a href={CRS}>Rule 204-5(b)(1)</a>). If you have a website, Form CRS must be posted
          "prominently" on it (Rule 204-5(b)(3)). See{' '}
          <Link to="/guides/form-crs-website">Form CRS on your website</Link>.
        </li>
      </ol>

      <h2>What should be set up in the first 30 days?</h2>
      <ul>
        <li>
          <strong>Books and records.</strong> Decide where each <a href={BOOKS}>Rule 204-2</a> record lives before the
          first client signs: advisory agreements ((a)(10)), written communications about advice, orders and funds,
          including email and texts ((a)(7)), a copy of each brochure and Form CRS given and the dates delivered
          ((a)(14)), each advertisement ((a)(11)), and the compliance policies and annual review records ((a)(17)). Most
          must be kept five years from the end of the fiscal year of the last entry, the first two in an appropriate
          office ((e)(1)). Test that you can retrieve them.
        </li>
        <li>
          <strong>Regulation S-P.</strong> <a href={SP}>17 CFR 248.30</a> requires written policies for administrative,
          technical and physical safeguards, an incident response program, customer notification, and service provider
          oversight. The 2024 amendments applied to smaller advisers from 3 June 2026, so a new registrant needs them
          from the start. See <Link to="/guides/reg-s-p-vendor-oversight">Reg S-P vendor oversight</Link>.
        </li>
        <li>
          <strong>Custody check.</strong> Map every way you could have custody under{' '}
          <a href={CUSTODY}>Rule 206(4)-2</a>: fee deduction, standing letters of authorization, client log-ins, acting as
          trustee. Fee deduction alone is custody but is excepted from the surprise examination by (b)(3) if the
          conditions are met. If a surprise examination is needed, the agreement with the accountant must provide for the
          first one within six months of becoming subject to (a)(4).
        </li>
        <li>
          <strong>Marketing review before the first ad.</strong> Your website, LinkedIn profile and launch announcement
          are almost certainly advertisements under <a href={MARKETING}>Rule 206(4)-1(e)(1)</a>. Review each one
          against the rule, keep the substantiation, keep a copy, and make sure Form ADV Item 5.L matches what you
          actually publish. The 2023 alert found marketing with inaccurate credentials, rankings and performance, and
          claims advisers could not substantiate. Use the{' '}
          <Link to="/guides/marketing-rule-checklist">Marketing Rule checklist</Link>.
        </li>
      </ul>

      <h2>What should be confirmed by day 90?</h2>
      <ul>
        <li>
          <strong>State notice filings.</strong> SEC registrants are not registered by the states, but section 307 of
          the National Securities Markets Improvement Act, reflected in the notes to{' '}
          <a href={S203A}>section 203A</a>, lets states require notice filings, consent to service of process and fees.
          These are made through IARD. Confirm each state where you have a place of business or clients requires or
          has received its notice filing.
        </li>
        <li>
          <strong>IAR registration and continuing education.</strong> Section 203A(b)(1)(A) preserves state licensing of
          investment adviser representatives who have a place of business in the state. Confirm each representative is
          registered where required, and note the continuing education requirement in states that have adopted it.
        </li>
        <li>
          <strong>The 120-day check.</strong> If you registered under <a href={R120}>Rule 203A-2(c)</a> on a reasonable
          expectation of becoming eligible for SEC registration within 120 days, put day 120 on the calendar now. If on
          that day you would be prohibited from SEC registration, you must file Form ADV-W within 120 days after your
          registration became effective.
        </li>
        <li>
          <strong>First operating evidence.</strong> By day 90 there should be records showing the program works: code
          of ethics acknowledgments and initial holdings reports, a delivery log for brochures and Form CRS, a dated
          review for each advertisement, the Reg S-P vendor inventory, and the first quarter's transaction reports
          scheduled for 30 days after quarter end.
        </li>
      </ul>

      <h2>Why does the order matter?</h2>
      <p>
        An examiner tests whether practice matched policy over a review period that can start on your first day. The
        2023 alert says examinations of new advisers "often focus on whether these firms have: (1) identified and
        addressed conflicts of interest; (2) provided clients with full and fair disclosure such that clients can
        provide informed consent; and (3) adopted effective compliance programs." Records created later cannot show
        what you did in month one. Schedule the first annual review within 12 months of registration; see the{' '}
        <Link to="/guides/ria-annual-compliance-review-template">annual compliance review template</Link> and{' '}
        <Link to="/guides/first-sec-exam-new-ria">what to expect at a first SEC exam</Link>.
      </p>
      <p>
        Plumb sets up this list from your registration date and firm profile and keeps each completed item as a dated
        record with its evidence, so the first year's history is in one place when it is asked for.
      </p>
    </>
  );
}
