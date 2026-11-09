import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'reg-s-p-amendments-compliance-date',
  title: 'Reg S-P amendments: compliance date and checklist for small RIAs',
  description:
    'The 2024 Reg S-P amendments applied to advisers under $1.5 billion from 3 June 2026, with no SEC delay. What changed, and a checklist for a small RIA.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'The compliance date for smaller entities was 3 June 2026, and for larger entities 3 December 2025. A registered adviser is a larger entity only with $1.5 billion or more in assets under management, so almost every one to five person RIA was due on 3 June 2026. The SEC did not extend either date despite industry requests. Both dates have passed: the written incident response program, 30-day client notice, vendor oversight and new records apply now.',
  sources: [
    {
      label: 'Regulation S-P amendments, Release 34-100155 / IA-6604 (16 May 2024), section II.F, SEC',
      url: 'https://www.sec.gov/files/rules/final/2024/34-100155.pdf',
    },
    {
      label: 'Federal Register, Regulation S-P final rule (89 FR 47688, 3 June 2024)',
      url: 'https://www.federalregister.gov/documents/2024/06/03/2024-11116/regulation-s-p-privacy-of-consumer-financial-information-and-safeguarding-customer-information',
    },
    {
      label: 'SEC, Enhancements to Regulation S-P: A Small Entity Compliance Guide',
      url: 'https://www.sec.gov/files/rules/final/2024/regulation-s-p-small-entity-compliance-guide.pdf',
    },
    {
      label: 'SEC fact sheet, Final Rules: Enhancements to Regulation S-P',
      url: 'https://www.sec.gov/files/34-100155-fact-sheet.pdf',
    },
    {
      label: '17 CFR 248.30, safeguards, incident response and disposal (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/section-248.30',
    },
    {
      label: '17 CFR 248.5, annual privacy notice and exception (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/section-248.5',
    },
    {
      label: 'Rule 204-2(a)(25) and (e)(1), adviser records for Reg S-P (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2',
    },
    {
      label: 'SEC Compliance Outreach Program, Regulation S-P events (2025-2026)',
      url: 'https://www.sec.gov/compliance/compliance-outreach-program/regulation-s-p',
    },
    {
      label: 'SEC Division of Examinations, Fiscal Year 2027 Examination Priorities',
      url: 'https://www.sec.gov/files/2027-exam-priorities.pdf',
    },
  ],
  faq: [
    {
      q: 'Did the SEC delay the Reg S-P compliance dates?',
      a: 'No. Industry groups asked for a 12-month extension, but the SEC kept the dates in the adopting release: 3 December 2025 for larger entities and 3 June 2026 for smaller entities. As of 9 November 2026 we have found no SEC release extending, delaying or proposing to change them.',
    },
    {
      q: 'How is the $1.5 billion measured?',
      a: 'Table 3 of the adopting release treats a registered investment adviser as a larger entity if it has $1.5 billion or more in assets under management, and every adviser below that is a smaller entity. The release estimated the share of larger advisers from regulatory assets under management reported in Form ADV Item 5.F.',
    },
    {
      q: 'I registered after 3 June 2026. Do I get a transition period?',
      a: 'No. The compliance dates have passed, so the amended rule applies from the day your SEC registration is effective. A new registrant should have the written program in place before taking on clients.',
    },
    {
      q: 'Does the 30-day clock start when the breach happens?',
      a: 'It starts when you become aware that unauthorized access to or use of customer information has occurred or is reasonably likely to have occurred. Notice is due as soon as practicable, but not later than 30 days after that.',
    },
  ],
  related: ['reg-s-p-vendor-oversight', 'new-ria-compliance-calendar', 'ria-books-and-records-retention', 'sec-exam-document-request-list'],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        The SEC adopted the amendments on 16 May 2024 in{' '}
        <a href="https://www.sec.gov/files/rules/final/2024/34-100155.pdf">Release 34-100155 (IA-6604)</a>. They were
        published in the{' '}
        <a href="https://www.federalregister.gov/documents/2024/06/03/2024-11116/regulation-s-p-privacy-of-consumer-financial-information-and-safeguarding-customer-information">
          Federal Register on 3 June 2024
        </a>{' '}
        and took effect on 2 August 2024. Compliance dates are set from the publication date. This page is general
        information, not legal advice.
      </p>

      <h2>What is the Reg S-P compliance date for a small RIA?</h2>
      <table>
        <thead>
          <tr>
            <th>Adviser</th>
            <th>Test (Release Table 3)</th>
            <th>Compliance period</th>
            <th>Compliance date</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Larger entity</td>
            <td>$1.5 billion or more in assets under management</td>
            <td>18 months after publication</td>
            <td>3 December 2025</td>
          </tr>
          <tr>
            <td>Smaller entity</td>
            <td>Every registered adviser below $1.5 billion</td>
            <td>24 months after publication</td>
            <td>3 June 2026</td>
          </tr>
        </tbody>
      </table>
      <p>
        The SEC's{' '}
        <a href="https://www.sec.gov/files/rules/final/2024/regulation-s-p-small-entity-compliance-guide.pdf">
          Small Entity Compliance Guide
        </a>{' '}
        states the same two dates. The release estimated that about 23% of registered advisers were larger entities, so
        a one to five person firm is almost certainly in the second row.
      </p>

      <h2>Did the SEC extend or change the dates?</h2>
      <p>
        No. Trade associations asked for a 12-month extension, and the SEC did not grant one. Instead the staff ran{' '}
        <a href="https://www.sec.gov/compliance/compliance-outreach-program/regulation-s-p">compliance outreach events</a>{' '}
        for large firms (25 September 2025), transfer agents (17 December 2025) and small firms (22 January 2026). The
        Division of Examinations'{' '}
        <a href="https://www.sec.gov/files/2027-exam-priorities.pdf">fiscal year 2027 priorities</a> say staff "will
        evaluate response program policies and procedures for unauthorized access to or use of customer information,
        including customer notification procedures and oversight of service providers." As of 9 November 2026 we found
        no SEC release extending, delaying or proposing to change the compliance dates.
      </p>

      <h2>What do the amendments require?</h2>
      <ul>
        <li>
          <strong>Written incident response program.</strong>{' '}
          <a href="https://www.ecfr.gov/current/title-17/section-248.30">Rule 248.30(a)(3)</a> requires a program
          "reasonably designed to detect, respond to, and recover from" unauthorized access to or use of customer
          information, with procedures to assess the incident and the systems and data involved, contain and control it,
          and notify affected individuals.
        </li>
        <li>
          <strong>Customer notice within 30 days.</strong> Under 248.30(a)(4), notify each affected individual whose
          sensitive customer information was, or is reasonably likely to have been, accessed or used without
          authorization, "as soon as practicable, but not later than 30 days" after becoming aware of the incident. No
          notice is needed if a reasonable investigation shows the information has not been, and is not reasonably
          likely to be, used in a way that would cause substantial harm or inconvenience. Paragraph (a)(4)(iv) lists the
          required contents, and if you cannot tell whose data was reached, everyone whose sensitive information sits on
          the affected system gets notice.
        </li>
        <li>
          <strong>Service provider oversight with 72-hour notice.</strong> 248.30(a)(5) requires written policies for
          oversight of service providers through due diligence and monitoring, so that they notify you within 72 hours of
          a breach affecting a customer information system they maintain. A written contract is not required. Our{' '}
          <Link to="/guides/reg-s-p-vendor-oversight">Reg S-P vendor oversight guide</Link> covers this in detail.
        </li>
        <li>
          <strong>Broader "customer information" and disposal.</strong> Before the amendments, the safeguards rule
          protected "customer records and information" and the disposal rule covered "consumer report information". Now
          both cover "customer information", defined in 248.30(d)(5) to include records about customers of other
          financial institutions that were given to you. 248.30(b)(2) requires written disposal policies and procedures.
        </li>
        <li>
          <strong>Records.</strong>{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2">Rule 204-2(a)(25)</a>{' '}
          requires advisers to keep the safeguards policies, documentation of any detected incident and the response,
          the investigation and notice determination with its basis, any notice sent, the service provider policies, any
          service provider agreement, and the disposal policies. Under Rule 204-2(e)(1) these are kept for five years
          from the end of the fiscal year of the last entry, the first two in an appropriate office.
        </li>
        <li>
          <strong>Annual privacy notice exception.</strong>{' '}
          <a href="https://www.ecfr.gov/current/title-17/section-248.5">Rule 248.5(e)</a> now codifies the FAST Act
          exception: no annual notice if you share nonpublic personal information with nonaffiliated third parties only
          under the 248.13, 248.14 or 248.15 exceptions and your disclosure policies have not changed since your last
          notice. If that stops being true, 248.5(e)(2) sets when annual notices resume, including within 100 days of a
          change that does not itself require a revised notice.
        </li>
      </ul>

      <h2>Checklist: what a small RIA should have on file now</h2>
      <ol>
        <li>Written safeguards policies covering administrative, technical and physical safeguards, dated and approved.</li>
        <li>
          An incident response runbook: who decides, how to contain (password resets, revoking access), how to identify
          affected individuals, and the 30-day notice deadline.
        </li>
        <li>A customer notice template that contains every element in 248.30(a)(4)(iv).</li>
        <li>
          A service provider inventory with due diligence and the 72-hour notice evidence for each vendor holding
          customer information.
        </li>
        <li>Written disposal procedures for paper and devices, including old laptops and phones.</li>
        <li>
          An incident log, even if empty, plus a written record of each investigation and notice decision with its
          reasons.
        </li>
        <li>
          A review of your privacy notice practice: are you relying on the 248.5(e) exception, and is that still
          accurate?
        </li>
        <li>An annual test, such as a tabletop exercise, recorded with the date and what you changed.</li>
      </ol>
      <p>
        The rule does not itself require item 8, but your annual compliance review under Rule 206(4)-7 should test
        whether these procedures work. Plumb keeps the vendor register with a review date on each row, holds incident and
        notice decisions as dated records, puts the annual review on your calendar, and includes all of it in the exam
        binder export.
      </p>
    </>
  );
}
