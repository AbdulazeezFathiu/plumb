import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'plumb-vs-ria-in-a-box-vs-smartria',
  title: 'Plumb vs RIA in a Box vs Smartria vs a compliance consultant',
  description:
    'October 2026 comparison of compliance options for a one to five person RIA: Comply for RIA (formerly RIA in a Box), Smartria, Hadrius, consultants and Plumb.',
  published: '2026-10-30',
  updated: '2026-10-30',
  answer:
    'They solve different problems. A consultant gives advice, drafts your manual and runs mock exams. Comply for RIA (formerly RIA in a Box) and Smartria are broad platforms with calendars, personal trading, archiving and service options. Plumb is narrower: a record-keeping tool for marketing review, promoters, the calendar, Reg S-P vendors and an exam binder, at a published $249 a month or $1,990 a year.',
  sources: [
    { label: 'Comply for RIA (formerly RIA in a Box), product page', url: 'https://www.comply.com/products/comply-ria/' },
    { label: 'Comply, "RIA in a Box is now Comply"', url: 'https://www.comply.com/ria-in-a-box-is-now-comply' },
    {
      label: 'Comply, ComplySci, RIA in a Box, NRS and illumis to operate as COMPLY (Nov 2022)',
      url: 'https://www.comply.com/resource/complysci-ria-in-a-box-nrs-and-illumis-to-operate-as-comply/',
    },
    { label: 'InvestmentNews, RIA in a Box acquired by ComplySci (Dec 2021)', url: 'https://www.investmentnews.com/ria-in-a-box-acquired-complysci-215005' },
    { label: 'Smartria, home page', url: 'https://smart-ria.com/' },
    { label: 'Smartria, pricing page', url: 'https://smart-ria.com/pricing/' },
    { label: 'Hadrius, home page', url: 'https://www.hadrius.com/' },
    { label: 'Rule 206(4)-7, compliance program and CCO, 17 CFR 275.206(4)-7 (eCFR)', url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7' },
  ],
  faq: [
    {
      q: 'Is RIA in a Box still a separate company?',
      a: 'No. ComplySci acquired RIA in a Box in December 2021, and in November 2022 the group took the parent brand COMPLY. The RIA product is now sold as Comply for RIA, formerly RIA in a Box.',
    },
    {
      q: 'Why are there no exact prices for the other options?',
      a: 'As of 30 October 2026, Comply, Smartria and Hadrius did not publish prices on their websites. Smartria says its pricing is customized. The ranges on this page are reported figures from our own market research and must be confirmed with each vendor.',
    },
    {
      q: 'Can I use Plumb and a consultant together?',
      a: 'Yes, and many small firms should. A consultant can write the policies and procedures manual and run a mock exam, while Plumb keeps the dated record of what the CCO actually reviewed and decided between visits.',
    },
    {
      q: 'Does any of these tools make my firm compliant?',
      a: 'No tool does. Under Rule 206(4)-7 the adviser adopts the policies, reviews them at least annually and designates a chief compliance officer. Software and consultants support that work; the responsibility stays with the firm.',
    },
  ],
  related: ['new-ria-compliance-calendar', 'marketing-rule-checklist', 'reg-s-p-vendor-oversight', 'marketing-books-and-records'],
};

export default function Body() {
  return (
    <>
      <p>
        Checked 30 October 2026. A small adviser where the owner is also the chief compliance officer has
        four broad options: a compliance consultant, a full compliance platform such as{' '}
        <a href="https://www.comply.com/products/comply-ria/">Comply for RIA</a> (formerly RIA in a Box) or{' '}
        <a href="https://smart-ria.com/">Smartria</a>, a focused tool such as Plumb, or spreadsheets and a
        shared drive. Only Plumb's price is published: $249 a month, or $1,990 a year for the first 20
        founding firms (founding pricing closes 30 November 2026). For the others we give reported ranges from our own research, which you must confirm
        with the vendor.
      </p>

      <h2>Who owns RIA in a Box now?</h2>
      <p>
        ComplySci{' '}
        <a href="https://www.investmentnews.com/ria-in-a-box-acquired-complysci-215005">acquired RIA in a Box in December 2021</a>.
        In November 2022 ComplySci, RIA in a Box, National Regulatory Services (NRS) and illumis{' '}
        <a href="https://www.comply.com/resource/complysci-ria-in-a-box-nrs-and-illumis-to-operate-as-comply/">took the parent brand COMPLY</a>.
        The RIA product is now presented as{' '}
        <a href="https://www.comply.com/ria-in-a-box-is-now-comply">Comply for RIA (formerly RIA in a Box)</a>.
        Its product page lists a compliance calendar and log, Form ADV and registration support,
        communications archiving, Rule 206(4)-7 annual review workflows, risk assessments, personal trading
        and outside business activity oversight, and a cybersecurity module. Comply also sells consulting,
        regulatory filings, new firm registration and managed services.
      </p>

      <h2>What does Smartria offer?</h2>
      <p>
        Smartria's site lists compliance management (tasks, deadlines, calendar, policies and manual),
        trade monitoring with pre-clearance and front-running alerts, employee oversight (code of ethics
        attestations, outside business activities, personal holdings), marketing review, vendor management,
        archiving (SmartArchive), regulatory filings, and mock exams and consulting support. Its{' '}
        <a href="https://smart-ria.com/pricing/">pricing page</a> describes "customized pricing designed to
        fit your firm's size, complexity, and growth stage" and does not list figures.
      </p>

      <h2>How do they compare on scope?</h2>
      <table>
        <thead>
          <tr>
            <th>Scope</th>
            <th>Consultant</th>
            <th>Comply for RIA</th>
            <th>Smartria</th>
            <th>Plumb</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Compliance advice and judgment calls</td>
            <td>Yes</td>
            <td>Via consulting services</td>
            <td>Consulting support listed</td>
            <td>No</td>
          </tr>
          <tr>
            <td>Drafting the policies and procedures manual</td>
            <td>Yes</td>
            <td>Policy builder tools listed</td>
            <td>Policies and manual management listed</td>
            <td>A starter drafted from a questionnaire, which you edit and adopt</td>
          </tr>
          <tr>
            <td>Mock exams</td>
            <td>Usually</td>
            <td>Not stated on the pages we read</td>
            <td>Listed</td>
            <td>No</td>
          </tr>
          <tr>
            <td>Form ADV and registration filing help</td>
            <td>Usually</td>
            <td>Yes</td>
            <td>Filings automation listed</td>
            <td>No (deadline reminders only)</td>
          </tr>
          <tr>
            <td>Compliance calendar</td>
            <td>Often provided</td>
            <td>Yes</td>
            <td>Yes</td>
            <td>Yes, generated from firm profile</td>
          </tr>
          <tr>
            <td>Marketing review log</td>
            <td>Review by request</td>
            <td>Not stated on the pages we read</td>
            <td>Yes</td>
            <td>Yes, with Marketing Rule pre-check and hashed content</td>
          </tr>
          <tr>
            <td>Personal trading, code of ethics, trade surveillance</td>
            <td>Review by request</td>
            <td>Personal trading and pre-clearance</td>
            <td>Trade monitoring and pre-clearance</td>
            <td>No</td>
          </tr>
          <tr>
            <td>Communications archiving</td>
            <td>No</td>
            <td>Yes</td>
            <td>SmartArchive</td>
            <td>No</td>
          </tr>
          <tr>
            <td>Vendor oversight register</td>
            <td>Template or review</td>
            <td>Vendor risk assessment</td>
            <td>Yes</td>
            <td>Yes, Reg S-P fields</td>
          </tr>
          <tr>
            <td>Broker-dealer support</td>
            <td>Depends on firm</td>
            <td>Ask the vendor</td>
            <td>Ask the vendor</td>
            <td>No</td>
          </tr>
          <tr>
            <td>Published price</td>
            <td>No (reported $8,000 to $15,000 a year)</td>
            <td>No (reported $350 to $900 a month)</td>
            <td>No (reported $200 to $500 a month)</td>
            <td>Yes, $249 a month or $1,990 a year</td>
          </tr>
        </tbody>
      </table>
      <p>
        The reported price ranges come from Plumb's own research before launch, not from the vendors. Treat
        them as rough orders of magnitude and ask each vendor for a quote. "Not stated on the pages we read"
        means we did not find it on the public pages listed in the sources, not that the vendor does not offer
        it.
      </p>

      <h2>What about Hadrius and spreadsheets?</h2>
      <p>
        <a href="https://www.hadrius.com/">Hadrius</a> describes an AI-based platform covering marketing
        review, communications surveillance, account and trade surveillance, people oversight and testing,
        for broker-dealers, RIAs, private funds and compliance consultants. It does not publish prices.
        Spreadsheets and a shared drive cost nothing, and a careful sole CCO can run a sound program that way.
        The weak points are that edits leave no trail and the exam request list has to be assembled by hand.
      </p>

      <h2>What does Plumb not do?</h2>
      <ul>
        <li>No legal or compliance advice. It records the CCO's decisions; it does not make them.</li>
        <li>No custom-written manual: the policies starter is a template drafted from your answers, which you edit and adopt.</li>
        <li>No mock exams and no help responding to a live exam.</li>
        <li>No broker-dealer or FINRA member firm support.</li>
        <li>No client account data: no client accounts, custodial feeds or client lists (the promoters register can name people behind testimonials you publish).</li>
        <li>No trade surveillance, personal trading pre-clearance or communications archiving.</li>
        <li>No Form ADV filing. It reminds you of the deadline and stores your evidence that you met it.</li>
      </ul>
      <p>
        What it does: a marketing review log checked against the{' '}
        <Link to="/guides/marketing-rule-checklist">Marketing Rule</Link>, a promoters and ratings register,
        a{' '}<Link to="/guides/new-ria-compliance-calendar">compliance calendar</Link>, a{' '}
        <Link to="/guides/reg-s-p-vendor-oversight">Reg S-P vendor register</Link>, a tamper-evident evidence
        chain, a written policies starter, an annual review checklist, and an indexed exam binder (PDF and ZIP).
      </p>

      <h2>I already have Smartria through XYPN. Do I need Plumb?</h2>
      <p>
        Many XYPN members get Smartria as part of their membership, so the question is what Plumb adds rather
        than what it replaces. Plumb is narrower and deeper on marketing: a tamper-evident log of every
        marketing review with the exact content and a fingerprint, promoter and ratings registers built around
        the December 2025 risk alert, and a one-click indexed exam binder, plus a policies starter and an annual
        review. If Smartria already covers what you need and you use it, keep it.
      </p>

      <h2>When is a consultant or a fuller platform the better choice?</h2>
      <ul>
        <li>You are registering for the first time and need the manual, Form ADV and Form CRS written.</li>
        <li>You want someone to make or check judgment calls, or to run a mock exam before the real one.</li>
        <li>You have several access persons trading and need pre-clearance and surveillance.</li>
        <li>You must archive email, text and social messages, or you are dually registered with a broker-dealer.</li>
        <li>You have private funds, custody issues or a recent deficiency letter that needs remediation.</li>
      </ul>
      <p>
        Plumb fits best as the everyday record beside a program, whether you are building that program now
        (often with a consultant) or already run one. The gap it fills is the dated record: what was reviewed,
        when, by whom, and whether it changed later. Many firms will pair it with a consultant.
      </p>
      <p>
        <em>
          Plumb publishes this page and is one of the products compared. RIA in a Box, Comply, Smartria,
          Hadrius and other names are trademarks of their respective owners, and no endorsement is implied.
          Product details change; check each vendor's current offering before deciding.
        </em>
      </p>
    </>
  );
}
