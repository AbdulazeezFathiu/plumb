import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'reg-s-p-vendor-oversight',
  title: 'Reg S-P vendor oversight for small advisers (June 2026)',
  description:
    'The 2024 Reg S-P amendments for SEC-registered advisers under $1.5 billion: incident response, 72-hour vendor notice, 30-day client notice, service provider oversight.',
  published: '2026-10-30',
  updated: '2026-11-06',
  answer:
    'Since 3 June 2026, an SEC-registered adviser with under $1.5 billion in assets under management must have a written incident response program, including written policies and procedures for overseeing service providers. Those policies must be reasonably designed to ensure each provider protects customer information and tells you within 72 hours of a breach affecting a customer information system it maintains. If sensitive customer information was, or is reasonably likely to have been, accessed or used without authorization, you notify each affected individual as soon as practicable, but not later than 30 days after becoming aware of the incident. No notice is needed if, after a reasonable investigation, you determine that the sensitive customer information has not been, and is not reasonably likely to be, used in a manner that would result in substantial harm or inconvenience. The US Attorney General can delay notice where it would pose a substantial risk to national security or public safety. A written contract with each provider is not strictly required.',
  sources: [
    {
      label: 'SEC, Enhancements to Regulation S-P: A Small Entity Compliance Guide',
      url: 'https://www.sec.gov/files/rules/final/2024/regulation-s-p-small-entity-compliance-guide.pdf',
    },
    {
      label: 'Regulation S-P amendments, Release 34-100155 / IA-6604 (16 May 2024)',
      url: 'https://www.sec.gov/files/rules/final/2024/34-100155.pdf',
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
      label: 'Rule 204-2(a)(25), adviser recordkeeping for Reg S-P (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2',
    },
  ],
  faq: [
    {
      q: 'Am I a smaller entity?',
      a: 'For registered investment advisers, the release treats a firm as a larger entity if it has $1.5 billion or more in assets under management. Everyone below that is a smaller entity. Larger entities had to comply by 3 December 2025 and smaller entities by 3 June 2026, so both dates have now passed.',
    },
    {
      q: 'Must every vendor sign a contract with a 72-hour breach clause?',
      a: 'No. The SEC dropped the proposed written contract requirement. Your written policies must be reasonably designed to ensure providers protect customer information and notify you within 72 hours, through due diligence and monitoring. A contract clause is the clearest evidence of that, but for vendors with non-negotiable terms you can document what their terms and security attestations already provide.',
    },
    {
      q: 'Can my custodian notify my clients for me?',
      a: 'You may agree in writing that a service provider will send the notices on your behalf, but Rule 248.30(a)(5)(iii) keeps the obligation to make sure affected individuals are notified with you.',
    },
    {
      q: 'Does Reg S-P apply to state-registered advisers?',
      a: 'Rule 248.30 covers investment advisers registered with the SEC. State-registered advisers are outside that definition, but other federal and state privacy and breach notification laws may apply, so check with your state regulator.',
    },
  ],
  related: ['new-ria-compliance-calendar', 'marketing-books-and-records', 'form-crs-website'],
};

export default function Body() {
  return (
    <>
      <p>
        The SEC adopted the amendments on 16 May 2024 in{' '}
        <a href="https://www.sec.gov/files/rules/final/2024/34-100155.pdf">Release 34-100155 (IA-6604)</a>, effective
        2 August 2024. Section II.F gave larger entities 18 months and smaller entities 24 months from Federal
        Register publication (3 June 2024). For registered advisers the release sets the larger-entity line at
        "$1.5 billion or more in assets under management", so a one to five person firm is almost certainly a
        smaller entity with a compliance date of <strong>3 June 2026</strong>. That date has passed. If your
        program is not written down yet, it is overdue, not upcoming.
      </p>

      <h2>What changed in 2024?</h2>
      <ul>
        <li>
          <strong>Incident response program.</strong>{' '}
          <a href="https://www.ecfr.gov/current/title-17/section-248.30">Rule 248.30(a)(3)</a>{' '}
          requires written procedures to assess an incident, contain and control it, and notify affected
          individuals.
        </li>
        <li>
          <strong>Customer notification within 30 days.</strong> Under 248.30(a)(4)(iii), notice goes out "as soon as
          practicable, but not later than 30 days" after you become aware that unauthorized access to customer
          information has occurred or is reasonably likely to have occurred. You can skip notice only if a reasonable
          investigation shows the sensitive customer information has not been, and is not reasonably likely to be,
          used in a way that would cause substantial harm or inconvenience. Paragraph (a)(4)(iv) lists what the notice
          must contain, including contact details and how to place a fraud alert. Notice may be delayed only if the US
          Attorney General determines it poses a substantial risk to national security or public safety and tells the
          Commission in writing.
        </li>
        <li>
          <strong>Service provider oversight.</strong> 248.30(a)(5) requires written policies "reasonably designed to
          require oversight, including through due diligence and monitoring, of service providers". They must be
          reasonably designed to ensure each provider takes appropriate measures to (A) protect against unauthorized
          access to or use of customer information and (B) notify you "as soon as possible, but no later than 72 hours
          after becoming aware" of a breach affecting a customer information system it maintains.
        </li>
        <li>
          <strong>Broader scope and disposal.</strong> "Customer information" now covers records about customers of
          other financial institutions that are given to you, and the disposal rule in 248.30(b) requires written
          disposal procedures.
        </li>
        <li>
          <strong>Records.</strong> For advisers,{' '}
          <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2">Rule 204-2(a)(25)</a>{' '}
          requires keeping the policies, documentation of any detected incident and your response, the notification
          analysis and any notice sent, the service provider policies, and "any contract or agreement entered into"
          under 248.30(a)(5).
        </li>
        <li>
          <strong>Annual privacy notice exception.</strong>{' '}
          <a href="https://www.ecfr.gov/current/title-17/section-248.5">Rule 248.5(e)</a>{' '}
          lets you skip the annual notice if you share nonpublic personal information only under the 248.13 to 248.15
          exceptions and your policies have not changed since your last notice.
        </li>
      </ul>

      <h2>Do I need a 72-hour clause in every vendor contract?</h2>
      <p>
        No. The proposal would have required a written contract, and the final rule dropped it. The release says the
        Commission adopted the amendments "without requiring covered institutions to enter into a written contract with
        their service providers", while building the same protections into your policies. In practice a contract clause
        or a data processing addendum with 72-hour notice is the simplest evidence. Where a large provider's terms are
        fixed, record what its standard terms, security page or SOC 2 report say about breach notice, decide whether
        that is good enough, and write down why. A{' '}
        <strong>service provider</strong> is anyone who "receives, maintains, processes, or otherwise is permitted access
        to customer information" through services provided directly to you (248.30(d)(10)).
      </p>

      <h2>How should a small adviser build the vendor inventory?</h2>
      <p>
        The rule does not ask for an inventory by name. What 248.30(a)(5) requires is written policies and procedures
        for overseeing service providers. A vendor inventory is good practice, and it is what examiners ask to see as
        evidence that the oversight happens.
      </p>
      <ol>
        <li>
          <strong>List every system that touches client data.</strong> Start from your bank statement and card bills:
          every subscription is a candidate.
        </li>
        <li>
          <strong>Mark which ones hold sensitive customer information</strong>, such as Social Security numbers, government ID
          numbers, or account numbers combined with access details like a date of birth or security answer
          (examples from 248.30(d)(9)).
        </li>
        <li>
          <strong>For each, record the evidence:</strong> breach notice terms and the hours they promise, a security
          attestation if one exists, who at the vendor to call, and the date you reviewed it.
        </li>
        <li>
          <strong>Set a review date</strong> and repeat at least annually, or when a vendor changes ownership or terms.
        </li>
        <li>
          <strong>Write the incident runbook</strong>: who decides, how you contain (password resets, revoking access),
          the 30-day notice clock, and a notice template.
        </li>
      </ol>
      <table>
        <thead>
          <tr>
            <th>Vendor type</th>
            <th>Typical data</th>
            <th>What to check</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Custodian</td>
            <td>Account numbers, SSNs, balances</td>
            <td>Adviser agreement and security disclosures; who notifies clients</td>
          </tr>
          <tr>
            <td>CRM</td>
            <td>Names, contact details, notes, sometimes SSNs</td>
            <td>Breach notice terms; whether you store SSNs there at all</td>
          </tr>
          <tr>
            <td>Financial planning software</td>
            <td>Linked accounts, dates of birth, income</td>
            <td>Aggregation partners it passes data to</td>
          </tr>
          <tr>
            <td>Email and office suite</td>
            <td>Everything clients send you</td>
            <td>Multi-factor authentication on; admin audit log available</td>
          </tr>
          <tr>
            <td>File storage and e-signature</td>
            <td>Account forms, statements, IDs</td>
            <td>Sharing links, retention and deletion settings</td>
          </tr>
          <tr>
            <td>Outsourced IT support</td>
            <td>Admin access to all of the above</td>
            <td>Written terms; how and when they tell you about an incident</td>
          </tr>
        </tbody>
      </table>
      <p>
        Leave out tools that never see customer information, but be careful with that test: a compliance tool that
        records testimonials, or a marketing review that quotes a client letter, can hold the fact that someone is your
        client. Plumb is an example: it holds no client account data, but its promoters register can name clients who
        gave testimonials, so list it on the inventory like any other service provider. Its vendor register is also
        where the inventory itself can live, with a review date on each row. The annual review fits the{' '}
        <Link to="/guides/new-ria-compliance-calendar">compliance calendar</Link>, and the records count toward the
        five-year retention in <Link to="/guides/marketing-books-and-records">Rule 204-2</Link>.
      </p>
      <p>
        This is general information, not legal advice. The SEC staff has published{' '}
        <a href="https://www.sec.gov/files/rules/final/2024/regulation-s-p-small-entity-compliance-guide.pdf">
          Enhancements to Regulation S-P: A Small Entity Compliance Guide
        </a>
        ; read it alongside the rule text and the adopting release, which this page relies on.
      </p>
    </>
  );
}
