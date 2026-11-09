import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'form-adv-annual-amendment-deadline',
  title: 'Form ADV annual amendment deadline (and what to update)',
  description:
    'Form ADV annual updating amendment: due within 90 days of fiscal year end (31 March 2027 for December), what to update, brochure delivery and IARD fees.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'An SEC-registered adviser must file its Form ADV annual updating amendment within 90 days after the end of its fiscal year (Rule 204-1(a)(1)). With a 31 December 2026 year end, that is Wednesday 31 March 2027. The amendment updates every item in Part 1A and the Part 2A brochure, with regulatory assets under management valued within 90 days before filing. If the brochure changed materially, clients get it or a summary of material changes by 30 April 2027.',
  sources: [
    {
      label: 'Rule 204-1, amendments to Form ADV, 17 CFR 275.204-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-1',
    },
    {
      label: 'Form ADV General Instructions (Instructions 4, 12 and 16), SEC',
      url: 'https://www.sec.gov/about/forms/formadv-instructions.pdf',
    },
    {
      label: 'Form ADV Part 2 (brochure and brochure supplement), SEC',
      url: 'https://www.sec.gov/about/forms/formadv-part2.pdf',
    },
    {
      label: 'Rule 204-3, delivery of brochures and brochure supplements, 17 CFR 275.204-3 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-3',
    },
    {
      label: 'Form CRS instructions (General Instruction 8, amendments), SEC',
      url: 'https://www.sec.gov/files/formcrs.pdf',
    },
    {
      label: 'IARD filing fees for investment advisers, SEC',
      url: 'https://www.sec.gov/investment/electronic-filing-for-investment-advisers-on-iard-iard-filing-fees',
    },
    {
      label: 'Rule 204-2(a)(14), records of brochure and Form CRS delivery, 17 CFR 275.204-2 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2',
    },
    {
      label: 'Rule 203A-1, eligibility for SEC registration, 17 CFR 275.203A-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.203A-1',
    },
  ],
  faq: [
    {
      q: 'Is there a filing fee for the annual amendment?',
      a: 'Yes. The SEC-approved IARD fee for an SEC-registered adviser is $40 under $25 million in assets under management, $150 from $25 million to $100 million, and $225 at $100 million or more. Other-than-annual amendments carry no IARD filing fee. State notice filing fees are separate and also paid through IARD.',
    },
    {
      q: 'Do I have to file Form CRS with the annual amendment?',
      a: 'No. Form ADV General Instruction 4 says you may, but are not required to, include an amended Form CRS in the annual updating amendment. Form CRS has its own clock: amend within 30 days of it becoming materially inaccurate, and tell existing retail clients within 60 days.',
    },
    {
      q: 'Must I send every client the new brochure each year?',
      a: 'Only if there were material changes since your last annual updating amendment. Rule 204-3(b)(2) then requires either the current brochure or a summary of material changes that offers the brochure, within 120 days after fiscal year end. If nothing material changed, no annual delivery is required.',
    },
    {
      q: 'What happens if my assets under management fall below $90 million?',
      a: 'An SEC-registered adviser relying on assets under management may stay registered at $90 million or more. If the annual amendment shows you are no longer eligible, you check box 13 in Item 2.A and must withdraw from SEC registration within 180 days after fiscal year end by filing Form ADV-W.',
    },
  ],
  related: ['new-ria-compliance-calendar', 'form-crs-website', 'ria-annual-compliance-review-template', 'first-sec-exam-new-ria'],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-1">Rule 204-1(a)(1)</a>{' '}
        requires you to amend Parts 1 and 2 of Form ADV "at least annually, within 90 days of the end of your fiscal
        year", and more often if the Form ADV instructions require it. For a 31 December 2026 fiscal year end, day 90
        is <strong>Wednesday 31 March 2027</strong>, a business day, so there is no weekend question this cycle. The
        rule has no exception for a short first year: a firm registered in late 2026 still files by 31 March 2027.
        This page is general information, not legal advice.
      </p>

      <h2>What does the annual updating amendment cover?</h2>
      <p>
        <a href="https://www.sec.gov/about/forms/formadv-instructions.pdf">Form ADV General Instruction 4</a> says that
        when you submit the annual updating amendment you "must update your responses to all items in Part 1A, 1B, 2A
        and 2B (as applicable)", including the matching sections of Schedules A, B, C and D. In practice, for a small
        SEC-registered firm:
      </p>
      <table>
        <thead>
          <tr>
            <th>Part</th>
            <th>What to do</th>
            <th>Filed through IARD?</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Part 1A and schedules</td>
            <td>
              Re-answer every item. Item 2.A reaffirms SEC eligibility; Item 5.F reports regulatory assets under
              management; Item 5.L covers marketing; Schedules A and B list owners and executive officers.
            </td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Part 2A brochure</td>
            <td>
              Update the whole brochure and add the Item 2 summary of material changes, either in the brochure or as an
              exhibit to it.
            </td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Part 2B supplements</td>
            <td>Update for each supervised person who needs one; keep a copy.</td>
            <td>No, keep in your files (Rule 204-1(b)(1))</td>
          </tr>
          <tr>
            <td>Part 3, Form CRS</td>
            <td>Optional with the annual amendment; required within 30 days whenever it becomes materially inaccurate.</td>
            <td>Yes, when amended</td>
          </tr>
        </tbody>
      </table>
      <p>
        <strong>Regulatory assets under management.</strong> The Part 1A instructions say to determine regulatory
        assets under management "based on the current market value of the assets as determined within 90 days prior to
        the date of filing this Form ADV", using the same method you use to report account values to clients or to
        calculate fees. If you file on 25 March 2027, a valuation as of 31 December 2026 is within that window. The
        figure also drives Item 2.A: an SEC-registered adviser may stay registered at $90 million or more (
        <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.203A-1">Rule 203A-1(a)</a>), and
        one that reports it is no longer eligible must file Form ADV-W within 180 days after fiscal year end
        (General Instruction 12).
      </p>

      <h2>When must clients receive the updated brochure?</h2>
      <p>
        Under <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-3">Rule 204-3(b)(2)</a>,
        if there are material changes in your brochure since your last annual updating amendment, you deliver to each
        client, within 120 days after fiscal year end and without charge, either the current brochure or the summary of
        material changes. The summary must offer the brochure free and give a website address (if available), an email
        address (if available) and a phone number for getting it, plus the IAPD website address. For a 31 December year
        end the deadline is <strong>Friday 30 April 2027</strong>. If nothing material changed, no annual delivery is
        required, but write down that conclusion. Rule 204-2(a)(14) requires a record of the dates each brochure,
        supplement and summary was given to clients.
      </p>

      <h2>What about Form CRS?</h2>
      <p>
        Form CRS does not run on the annual cycle. General Instruction 4 says you "may, but are not required to" include
        it in the annual updating amendment. The{' '}
        <a href="https://www.sec.gov/files/formcrs.pdf">Form CRS instructions</a> require an amendment within 30 days
        whenever information becomes materially inaccurate, with an exhibit highlighting the changes, and communication
        of the changes to existing retail clients within 60 days. The annual amendment is a natural moment to reread it
        against your updated brochure. See <Link to="/guides/form-crs-website">posting Form CRS on your website</Link>.
      </p>

      <h2>How do I pay the IARD fee and state notice filing fees?</h2>
      <p>
        Rule 204-1(c) says your amendment "will not be accepted by FINRA, and thus will not be considered filed with the
        Commission, until you have paid the filing fee". The{' '}
        <a href="https://www.sec.gov/investment/electronic-filing-for-investment-advisers-on-iard-iard-filing-fees">
          SEC's IARD fee page
        </a>{' '}
        lists the annual updating amendment fee by assets under management: $40 under $25 million, $150 from $25
        million to $100 million, $225 at $100 million or more. It also says to deposit funds in your IARD account at
        least 48 hours before submitting. State notice filing fees are paid through IARD too, and each state sets its
        own requirements, so check with each state where you notice file. Remember that the IARD renewal program, with
        its own November and December payment dates, is a separate bill from the annual amendment fee (see the{' '}
        <Link to="/guides/new-ria-compliance-calendar">compliance calendar</Link>).
      </p>

      <h2>When do I amend Form ADV between annual filings?</h2>
      <p>General Instruction 4 requires an other-than-annual amendment "promptly" if:</p>
      <ul>
        <li>
          information in Items 1 (except 1.O and Section 1.F of Schedule D), 3, 9 (except 9.A(2), 9.B(2), 9.E and 9.F)
          or 11 of Part 1A becomes inaccurate in any way;
        </li>
        <li>information in Items 4, 8 or 10 of Part 1A becomes materially inaccurate; or</li>
        <li>information in your brochure becomes materially inaccurate.</li>
      </ul>
      <p>
        You do not need to amend the brochure between annual filings only because assets under management or your fee
        schedule changed. Brochure supplements must be amended promptly if they become materially inaccurate. If a
        brochure amendment adds or materially revises disciplinary information, Rule 204-3(b)(4) requires prompt
        delivery to clients. Other-than-annual amendments carry no IARD filing fee.
      </p>

      <h2>A practical timeline for a December year end</h2>
      <ol>
        <li>
          <strong>January.</strong> Pull 31 December values for regulatory assets under management, list changes in
          owners, staff, services, fees, custody and marketing over the year.
        </li>
        <li>
          <strong>February.</strong> Redline the brochure, draft the summary of material changes, update supplements,
          reread Form CRS.
        </li>
        <li>
          <strong>Early March.</strong> Fund the IARD account, then file. Aim well before 31 March.
        </li>
        <li>
          <strong>By 30 April.</strong> Deliver the brochure or summary to each client if anything material changed,
          and record the delivery dates.
        </li>
      </ol>
      <p>
        Plumb puts the 90-day and 120-day dates on your calendar from your fiscal year end, keeps each filed brochure
        version and delivery date as a dated record, and includes them in the exam binder export. For what examiners
        look at in a first exam, see{' '}
        <Link to="/guides/first-sec-exam-new-ria">the first SEC exam for a new RIA</Link>.
      </p>
    </>
  );
}
