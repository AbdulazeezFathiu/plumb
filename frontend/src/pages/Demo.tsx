/* A read-only sample record: what Plumb keeps for a small firm, before anyone pays.
   The firm is made up and labeled as such. The layout mirrors the real app and the real exam
   binder (backend/app/export.py), so what people see here is what they get. */
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChainLog } from '../components/ChainLog';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { usePricing } from '../components/Sections';
import { CONTACT_EMAIL, mailto } from '../contact';
import { track } from '../track';
import '../styles/convert.css';

const FIRM = 'Sample Advisers LLC';

const REVIEW = {
  title: 'Website home page, October refresh',
  channel: 'website',
  submitted: '02 Oct 2026, 14:12 UTC',
  decided: '03 Oct 2026, 09:40 UTC',
  decision: 'Approved with changes',
  by: 'cco@sampleadvisers.example',
  sha: '4e1f9a0c2b7d3e85a61c0f42d9b8e3a17c5d02f6b4a9e1c3d7f80b2a6c4e9d1f',
  content:
    '"Rated a Five Star Wealth Manager." ... "Our clients say: Sarah and her team made retirement planning simple. (J. P.)" ... Form CRS: footer link.',
  findings: [
    { rule: 'Plumb checks TR-1, TR-2 · Rule 206(4)-1(c)(2)(i)', sev: 'high', text: 'Rating shown without the date given or the period it covers.' },
    { rule: 'Plumb check TE-1 · Rule 206(4)-1(b)(1)(i)', sev: 'high', text: 'Testimonial does not say, next to the quote, whether J. P. is a current client.' },
  ],
  notes:
    'Added "awarded Sept 2026, based on Jan 2025 to Jun 2026 data, Five Star Professional; a fee was paid to use the award" under the rating. Added "J. P. is a current client and was not paid" beside the quote. Ratings register entry #3 and testimonial #2 updated the same day.',
};

const PROMOTERS = [
  { name: 'Five Star Wealth Manager award', kind: 'Third-party rating', paid: 'Fee to use, $1,290', agreement: 'n/a', disclosure: 'Date, period, provider, fee shown' },
  { name: 'J. P. (client)', kind: 'Testimonial', paid: 'No', agreement: 'n/a', disclosure: 'Client, not paid, no conflicts' },
  { name: 'Coastal CPA Group', kind: 'Endorsement, paid referral', paid: '$2,400 in 12 months, all after the agreement', agreement: '12 Jan 2026 · ineligibility check 12 Jan 2026, rechecked 14 Oct 2026', disclosure: 'Not a client, paid, conflicts stated' },
];

const CALENDAR = [
  { due: '15 Sep 2026', item: 'Annual compliance program review', src: 'Rule 206(4)-7', state: 'Done: "Report v2 in shared drive /Compliance/2026"' },
  { due: '9 Nov 2026', item: 'IARD renewal: preliminary statement available', src: 'FINRA 2027 Renewal Program (Regulatory Notice 26-22)', state: 'Open' },
  { due: '7 Dec 2026', item: 'IARD renewal: preliminary statement payment due', src: 'FINRA 2027 Renewal Program (Regulatory Notice 26-22)', state: 'Open' },
  { due: '30 Nov 2026', item: 'Quarterly marketing log self-review', src: 'Rule 206(4)-1 · Plumb', state: 'Open' },
  { due: '31 Dec 2026', item: 'IAR continuing education, 12 credits', src: 'NASAA IAR CE', state: 'Open' },
  { due: '30 Jan 2027', item: 'Code of ethics quarterly transaction reports', src: 'Rule 204A-1', state: 'Open' },
  { due: '31 Mar 2027', item: 'Form ADV annual updating amendment', src: 'Rule 204-1', state: 'Open' },
];

const VENDORS = [
  { name: 'Custodian', svc: 'Custody, client accounts', dd: '12 Jun 2026', clause: 'Vendor terms', next: 'Jun 2027' },
  { name: 'CRM provider', svc: 'Client contact records', dd: '20 Jun 2026', clause: 'Contract addendum', next: 'Jun 2027' },
  { name: 'Email archiving', svc: 'Rule 204-2 email retention', dd: '20 Jun 2026', clause: 'None yet: attestation requested', next: 'Dec 2026' },
  { name: 'Plumb', svc: 'Compliance records; promoters register names testimonial clients', dd: '01 Oct 2026', clause: 'Contract (DPA section 5)', next: 'Oct 2027' },
];

const BINDER = [
  ['1. Evidence chain', '128 events · chain verified · re-checked when the binder is generated'],
  ['2. Firm profile', 'Registration, fiscal year end and the inputs the calendar is built from'],
  ['3. Marketing review log', 'Every review with decision, reviewer, time and the SHA-256 of the exact content'],
  ['4. Promoters, testimonials, endorsements and ratings', 'Who, paid or not, agreement date, disclosure text, rating date and period'],
  ['5. Service providers (Regulation S-P)', 'Due diligence date, evidence of 72-hour breach notice (contract, vendor terms or attestation), next review'],
  ['6. Compliance calendar', 'Each deadline with its source, and completion notes'],
  ['7. Files', 'reviews.csv, reviews/<id>.txt, promoters.csv, vendors.csv, calendar.csv, evidence_chain.jsonl, verify_chain.py'],
];

export default function Demo() {
  const [params] = useSearchParams();
  const p = usePricing();
  useEffect(() => track('demo_view', { from: params.get('from') ?? undefined }, true), [params]);
  const cta = (name: string) => () => track('report_cta', { cta: 'demo_' + name });

  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <section className="marked">
        <div className="wrap">
          <span className="eyebrow">Sample record · read only</span>
          <h1>What Plumb keeps for a two-person firm.</h1>
          <p className="lede">
            {FIRM} is made up. Everything else on this page is laid out the way Plumb records it and the way the exam binder
            prints it: one review with its decision, the registers, the calendar, the evidence chain and the binder index.
          </p>
          <nav className="demo-nav" aria-label="Sample record sections">
            <a href="#review">Review log</a>
            <a href="#registers">Promoters and ratings</a>
            <a href="#calendar">Calendar</a>
            <a href="#vendors">Vendors</a>
            <a href="#chain">Evidence chain</a>
            <a href="#binder">Exam binder</a>
          </nav>

          {/* ------------------------------------------------------ review */}
          <div className="demo-block" id="review">
            <span className="eyebrow">01 / Marketing review log</span>
            <h2>One review, as an examiner would see it.</h2>
            <div className="frame">
              <div className="sheet">
                <ul className="ledger">
                  <li>
                    Item <b>{REVIEW.title}</b>
                  </li>
                  <li>
                    Channel <b>{REVIEW.channel}</b>
                  </li>
                  <li>
                    Submitted <b>{REVIEW.submitted}</b>
                  </li>
                  <li>
                    Decision <b>{REVIEW.decision}</b>
                  </li>
                  <li>
                    Decided by <b>{REVIEW.by}</b>
                  </li>
                  <li>
                    Decided at <b>{REVIEW.decided}</b>
                  </li>
                  <li>
                    Content fingerprint <b className="hash">sha256 {REVIEW.sha.slice(0, 16)}…</b>
                  </li>
                </ul>
                <span className="label" style={{ marginTop: 20 }}>
                  Content reviewed (excerpt)
                </span>
                <blockquote className="demo-quote">{REVIEW.content}</blockquote>
                <span className="label">Pre-review found</span>
                <ul className="demo-findings">
                  {REVIEW.findings.map((f) => (
                    <li key={f.rule}>
                      <span className={`sev ${f.sev}`}>{f.sev}</span> <span className="rule">{f.rule}</span> {f.text}
                    </li>
                  ))}
                </ul>
                <span className="label">CCO decision notes</span>
                <p className="demo-notes">{REVIEW.notes}</p>
                <p className="note">
                  Locked once decided. A later change is a new review linked to this one, so the history stays intact.
                </p>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------- registers */}
          <div className="demo-block" id="registers">
            <span className="eyebrow">02 / Promoters, testimonials and ratings</span>
            <h2>The register behind every quote and award.</h2>
            <div className="frame">
              <div className="sheet" style={{ padding: '6px 20px 8px' }}>
                <table className="compare">
                  <thead>
                    <tr>
                      <th>Who or what</th>
                      <th>Kind</th>
                      <th>Compensation</th>
                      <th>Agreement</th>
                      <th>Disclosure</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PROMOTERS.map((r) => (
                      <tr key={r.name}>
                        <td>{r.name}</td>
                        <td data-label="Kind">{r.kind}</td>
                        <td data-label="Paid">{r.paid}</td>
                        <td data-label="Agreement">{r.agreement}</td>
                        <td data-label="Disclosure">{r.disclosure}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ---------------------------------------------------- calendar */}
          <div className="demo-block" id="calendar">
            <span className="eyebrow">03 / Compliance calendar</span>
            <h2>Built from the firm profile, completed with evidence.</h2>
            <div className="frame">
              <div className="sheet" style={{ padding: '6px 20px 8px' }}>
                <table className="compare">
                  <thead>
                    <tr>
                      <th>Due</th>
                      <th>Deadline</th>
                      <th>Source</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CALENDAR.map((c) => (
                      <tr key={c.item}>
                        <td className="n">{c.due}</td>
                        <td data-label="Deadline">{c.item}</td>
                        <td data-label="Source">{c.src}</td>
                        <td data-label="Status">{c.state}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ----------------------------------------------------- vendors */}
          <div className="demo-block" id="vendors">
            <span className="eyebrow">04 / Service providers (Reg S-P)</span>
            <h2>The vendor list an examiner asks for.</h2>
            <div className="frame">
              <div className="sheet" style={{ padding: '6px 20px 8px' }}>
                <table className="compare">
                  <thead>
                    <tr>
                      <th>Provider</th>
                      <th>Service</th>
                      <th>Due diligence</th>
                      <th>72-hour notice evidence</th>
                      <th>Next review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VENDORS.map((v) => (
                      <tr key={v.name}>
                        <td>{v.name}</td>
                        <td data-label="Service">{v.svc}</td>
                        <td data-label="Diligence">{v.dd}</td>
                        <td data-label="72h notice">{v.clause}</td>
                        <td data-label="Next">{v.next}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------- chain */}
          <div className="demo-block" id="chain">
            <span className="eyebrow">05 / Evidence chain</span>
            <h2>Every change, in order, each one hashed with the one before.</h2>
            <div className="split">
              <div>
                <p className="quiet">
                  Each row's hash is sha256 of the previous hash plus the row, so it covers every row before it. The hashes on the
                  right are computed from the rows with that formula (they are in the page itself, not drawn) and checked against a
                  saved copy of the fingerprints. Back-date a row and see which ones stop matching. In Plumb, your exports hold
                  that saved copy outside Plumb, so an edit made later, by anyone, shows.
                </p>
              </div>
              <div>
                <ChainLog interactive />
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------ binder */}
          <div className="demo-block" id="binder">
            <span className="eyebrow">06 / Exam binder</span>
            <h2>One binder when the letter arrives.</h2>
            <p className="quiet" style={{ maxWidth: '62ch' }}>
              <a href="/sample-binder.pdf" target="_blank" rel="noopener">Open the full sample exam binder (PDF)</a>, made by
              Plumb for a fictional two-person firm.
            </p>
            <p className="quiet" style={{ maxWidth: '62ch' }}>
              The printable index.html opens with the chain verification result. The folder also carries a short Python script
              that re-verifies the chain without Plumb, so the firm can check its exported record independently.
            </p>
            <div className="frame">
              <div className="sheet binder-index">
                <div className="binder-title">
                  <span className="label">index.html</span>
                  <b>Compliance record: {FIRM}</b>
                  <span className="note">Generated 30 Oct 2026 by Plumb · all times UTC</span>
                </div>
                <ol>
                  {BINDER.map(([h, d]) => (
                    <li key={h}>
                      <b>{h}</b>
                      <span>{d}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>

          <div className="report-cta demo-cta">
            <div>
              <span className="eyebrow">Your firm's record</span>
              <h3>Start keeping this for your firm today.</h3>
              <p className="quiet">
                ${p.monthly_usd} a month, cancel anytime, {p.guarantee_days} days money back; or $
                {p.founding_usd_per_year.toLocaleString('en-US')} a year for the first {p.founding_total ?? 20} founding firms. Export
                everything any time.
              </p>
            </div>
            <div className="actions" style={{ justifyContent: 'flex-start' }}>
              <Link className="button" to="/signup?plan=monthly&from=demo" onClick={cta('signup')}>
                Start monthly, ${p.monthly_usd}/mo, cancel anytime
              </Link>
              <a className="button outline" href="/sample-binder.pdf" target="_blank" rel="noopener" onClick={cta('binder')}>
                See a sample exam binder
              </a>
              <Link className="button outline" to="/check" onClick={cta('check')}>
                Check your website free
              </Link>
              <a className="button link" href={mailto('A question about the sample record')} onClick={cta('ask')}>
                Ask {CONTACT_EMAIL}
              </a>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
