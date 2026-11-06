/* Sections shared by the landing page and /pricing. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Pricing } from '../api';
import { CONTACT_EMAIL, mailto } from '../contact';
import { track } from '../track';
import { Break } from './Break';
import { CallLink } from './CallCta';
import '../styles/home.css';

/** "30 November 2026" from "2026-11-30" (no Date, so server and browser render the same). */
export function longDay(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}

/* Show the founding-places counter only once at least one place is taken: "20 of 20 left" reads
   as "nobody has bought this". The cap and the closing date are always stated. */
export const SHOW_PLACES_FROM = 1;

const DEFAULT_PRICING: Pricing = {
  monthly_usd: 249,
  founding_usd_per_year: 1990,
  founding_remaining: -1,
  founding_total: 20,
  founding_closes: '2026-11-30',
  founding_open: true,
  guarantee_days: 30,
};

export function usePricing(): Pricing {
  const [p, setP] = useState<Pricing>(DEFAULT_PRICING);
  useEffect(() => {
    api
      .pricing()
      .then((d) => setP({ ...DEFAULT_PRICING, ...d }))
      .catch(() => {});
  }, []);
  return p;
}

const usd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });

export function PricingSection({ eyebrow = '06 / Pricing', into = { top: '#eceae6', bottom: '#f5f4f2' }, where = 'pricing' }: { eyebrow?: string; into?: { top: string; bottom: string }; where?: string }) {
  const p = usePricing();
  const yearOfMonthly = p.monthly_usd * 12;
  const saves = yearOfMonthly - p.founding_usd_per_year;
  const perMonth = Math.round(p.founding_usd_per_year / 12);
  const total = p.founding_total ?? 20;
  const left = p.founding_remaining;
  const taken = left >= 0 ? total - left : 0;
  const closes = longDay(p.founding_closes);
  const open = p.founding_open !== false;
  const pick = (plan: string) => () => track('plan_click', { plan, where: typeof window !== 'undefined' ? window.location.pathname : '' });

  return (
    <section id="pricing" className="slate marked" style={{ ['--into-top' as string]: into.top, ['--into-bottom' as string]: into.bottom }}>
      <Break edge="top" seed={31} />
      <Break edge="bottom" seed={47} />
      <div className="wrap">
        <span className="eyebrow">{eyebrow}</span>
        <h2>Start monthly. Upgrade when it has earned it.</h2>
        <p className="lede" style={{ marginBottom: 28 }}>
          Everything in Plumb, for one firm. No setup fee, no per-user charge, and no tier that holds back the export. You pay
          when you sign up, and the free website check needs no account at all.
        </p>
        {open && closes && (
          <p className="founding-deadline">
            <b>Founding pricing: first {total} firms, closes {closes}.</b> Start monthly and upgrade within 60 days to keep it.
          </p>
        )}

        <div className="two">
          <div className="frame">
            <div className="sheet price-sheet feature">
              <span className="eyebrow">Start here · Monthly</span>
              <div className="figure">
                <span className="n">{usd(p.monthly_usd)}</span>
                <p>a month · {usd(yearOfMonthly)} over a year</p>
              </div>
              <p className="lead-in">No contract. Cancel whenever you like, and keep every record you made.</p>
              <ul className="ledger">
                <li>
                  Everything in Plumb <b>included</b>
                </li>
                <li>
                  Commitment <b>none, cancel any time</b>
                </li>
                <li>
                  Setup with us <b>not included</b>
                </li>
                <li>
                  Records after canceling <b>readable, exportable</b>
                </li>
              </ul>
              <Link className="button" to="/signup?plan=monthly" onClick={pick('monthly')}>
                Start monthly, {usd(p.monthly_usd)}/mo, cancel anytime
              </Link>
              <p className="risk-line">{p.guarantee_days}-day money back · card via Stripe · cancel any time</p>
              {open && (
                <p className="risk-line">Start monthly and upgrade within 60 days to keep founding pricing.</p>
              )}
              <div className="frame">
            <div className="sheet price-sheet">
              <span className="eyebrow">Better value · Founding · first {total} firms{closes ? ` · until ${closes.replace(/ \d{4}$/, '')}` : ''}</span>
              <div className="figure">
                <span className="n">{usd(p.founding_usd_per_year)}</span>
                <p>a year, prepaid · about {usd(perMonth)} a month</p>
              </div>
              <p className="lead-in">
                The Founding Firm offer, for the first {total} firms until {closes || 'the places are taken'}. Your price stays at{' '}
                {usd(p.founding_usd_per_year)} for as long as you stay subscribed (list price {usd(yearOfMonthly)} a year), and
                we set Plumb up with you in week one.
              </p>
              {left >= 0 && taken >= SHOW_PLACES_FROM && (
                <div className="places" aria-label={`${left} of ${total} founding places left`}>
                  <span className="bar" aria-hidden="true">
                    <i style={{ width: `${(taken / total) * 100}%` }} />
                  </span>
                  <span>
                    {left} of {total} places left
                  </span>
                </div>
              )}
              <ul className="ledger">
                <li>
                  Everything in Plumb <b>included</b>
                </li>
                <li>
                  Price <b>locked while subscribed</b>
                </li>
                <li>
                  Against paying monthly <b>saves {usd(saves)} a year</b>
                </li>
                <li>
                  Done-with-you setup <b>in week one</b>
                </li>
                <li>
                  Exam-ready binder <b>in 14 days or money back</b>
                </li>
                <li>
                  Refer a firm <b>3 months added for both</b>
                </li>
              </ul>
              {open ? (
                <Link className="button outline" to="/signup?plan=founding" onClick={pick('founding')}>
                  Lock founding annual, {usd(p.founding_usd_per_year)}/yr
                </Link>
              ) : (
                <span className="button disabled" aria-disabled="true">
                  Founding pricing has closed
                </span>
              )}
              <p className="risk-line">
                Pay online now. We email within one business day to schedule your setup call. {p.guarantee_days} days money back.
              </p>
            </div>
          </div>

        </div>
          </div>
        </div>

        {open && (
          <div className="founding-offer" id="founding">
            <span className="eyebrow">The Founding Firm offer, in full</span>
            <ul className="ledger plain">
              <li>
                <b>Price locked.</b> {usd(p.founding_usd_per_year)} a year for as long as your subscription stays active without a
                break. The same service paid monthly is {usd(yearOfMonthly)} a year.
              </li>
              <li>
                <b>Done-with-you setup in week one.</b> Pay online; within one business day we email you to schedule your setup
                call. You send your
                website and up to 25 social posts or ads; we log them as your first reviews for you to decide, draft your
                compliance manual from your questionnaire answers for you to edit and adopt, and load your deadline calendar and
                vendor list.
              </li>
              <li>
                <b>Exam-ready binder in 14 days or your money back.</b> Within 14 days of you finishing the setup questionnaire and
                sending your materials, every Plumb-held category in your exam binder index is complete: marketing reviews and
                the promoters register, the compliance calendar, the vendor register, a drafted policies manual, and an evidence
                chain that verifies. If not, we refund your Founding payment in full. This is about the completeness of the
                binder only. It is never a promise about an exam's outcome or any regulatory result.
              </li>
              <li>
                <b>Refer a firm, both get 3 months.</b> When a firm you refer subscribes, we add 3 months to both subscriptions.
                Tell us by email; for now it is handled by hand.
              </li>
              <li>
                <b>Start monthly, keep founding pricing.</b> Start on monthly before {closes || 'the offer closes'} and upgrade from
                your billing page within 60 days of starting; the founding price and these terms still apply, even after the
                offer has closed to new firms.
              </li>
              <li>
                <b>Optional, never required:</b> a 20-minute feedback call, and being listed as a founding firm, only if you
                agree.
              </li>
            </ul>
            <p className="note">
              The <Link to="/terms#founding">Founding Firm terms</Link> make these contractual, with the exact definition and
              exclusions.
            </p>
          </div>
        )}

        <div className="guarantee">
          <span className="n">{p.guarantee_days} days</span>
          <p>
            <b>Money back on both plans.</b> If Plumb is not worth it in the first {p.guarantee_days} days, write to{' '}
            <a href={mailto('Refund')}>{CONTACT_EMAIL}</a> and we refund your first payment in full to the card you paid with.
            No form; once per firm. Canceling never locks you out: your records stay readable and exportable.
          </p>
        </div>
        <div className="call-cta">
          <p>
            <b>Questions before you pay? Talk to the founder.</b> A 15-minute call at a time that suits you, with a reply within
            one business day. Or write to{' '}
            <a href={mailto('A question before signing up')} onClick={() => track('contact_click', { where: 'pricing' })}>
              {CONTACT_EMAIL}
            </a>
            .
          </p>
          <CallLink where={where} />
        </div>
        <p className="pricing-ask">
          No free trial: the website check is the free part. Before you pay, see a{' '}
          <a href="/sample-binder.pdf" target="_blank" rel="noopener">sample exam binder</a> and a <Link to="/demo">sample record</Link>. Refund requests and anything about your account are handled by a
          person. For your vendor file: the <Link to="/vendor-review">vendor due-diligence pack</Link>, the{' '}
          <Link to="/dpa">Data Processing Addendum</Link> and the <Link to="/security">security page</Link>.
        </p>
      </div>
    </section>
  );
}

export function CompareSection({ eyebrow = 'Where Plumb fits' }: { eyebrow?: string }) {
  return (
    <section id="compare" className="marked">
      <div className="wrap">
        <span className="eyebrow">{eyebrow} · checked Oct 2026</span>
        <h2>What each option covers.</h2>
        <p className="lede" style={{ marginBottom: 48 }}>
          These are not alternatives so much as different jobs, and many firms use more than one. A consultant gives advice and
          sits through exams with you; Plumb does not. Plumb keeps the dated marketing and exam record, and works alongside
          either.
        </p>
        <div className="frame">
          <div className="sheet" style={{ padding: '6px 20px 8px' }}>
            <table className="compare">
              <thead>
                <tr>
                  <th>Option</th>
                  <th>Price</th>
                  <th>What it covers</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Compliance consultant</td>
                  <td className="n" data-label="Price">Varies, often thousands a year</td>
                  <td data-label="Covers">Advice and judgment calls, policies, annual reviews, mock exams, help during an exam.</td>
                </tr>
                <tr>
                  <td>Comply for RIA (formerly RIA in a Box)</td>
                  <td className="n" data-label="Price">Not published</td>
                  <td data-label="Covers">Broad compliance platform with archiving, filings and consulting options.</td>
                </tr>
                <tr>
                  <td>Smartria</td>
                  <td className="n" data-label="Price">Not published; included for XYPN members</td>
                  <td data-label="Covers">Broad compliance platform: calendar, trading oversight, marketing review, archiving.</td>
                </tr>
                <tr className="us">
                  <td>Plumb</td>
                  <td className="n" data-label="Price">$249 a month, or $1,990 a year (Founding)</td>
                  <td data-label="Covers">
                    Marketing review log with a tamper-evident record, promoter and ratings registers, calendar, vendor register,
                    policies starter, annual review, indexed exam binder.
                    <small>No advice. You make the decisions.</small>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <ol className="notes">
          <li>
            Only Plumb publishes its price. For the others, ask each vendor for a quote; a fuller comparison with sources is in
            the <Link to="/guides/plumb-vs-ria-in-a-box-vs-smartria">comparison guide</Link>.
          </li>
          <li>Plumb is not affiliated with any company named here, and the names are their owners' trademarks.</li>
        </ol>
      </div>
    </section>
  );
}

/* The FAQ is data so the same words feed the page and the FAQPage JSON-LD. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Is this legal advice?',
    a: 'No. Plumb is a record-keeping tool. Its checks point to the rule and say what is commonly missing, but whether a piece of marketing is acceptable is a decision for you as CCO, or for your counsel. Plumb records the decision you make, along with the content you made it about.',
  },
  {
    q: 'Do you store client data?',
    a: 'Plumb is built to hold no client account data: no account numbers, Social Security numbers, holdings or client lists. It does hold your marketing, registers, calendar and decisions, and the promoters register can name the people behind testimonials you publish (often clients, by name or initials), so treat Plumb as a service provider and list it on your Reg S-P vendor inventory. The security page sets out what is stored, where, and the answers to the usual vendor due-diligence questions.',
  },
  {
    q: 'Can I export everything and leave?',
    a: "Yes, at any time, including after you cancel. The exam binder export is one ZIP: a printable index, CSVs of every register, the review log with the content reviewed, and the hash chain with its verification result. Your records are always readable and exportable. We will never hold a firm's own records hostage.",
  },
  {
    q: 'What if it is not worth it?',
    a: 'Write to hello@plumbcompliance.com within 30 days of your first payment and we refund that payment in full to the card you paid with. No form, on both plans, once per firm. Founding firms also have the 14-day exam-ready binder guarantee, set out in the Founding Firm terms. Your records stay readable and exportable after a refund.',
  },
  {
    q: 'Why is there no free trial?',
    a: 'The website check is free and needs no account. The rest of Plumb proves itself over months, as the review log, the calendar and the evidence chain build up, not in 14 days. So instead of a trial you pay at signup and have 30 days to ask for your money back in full.',
  },
  {
    q: 'Is Plumb a service provider for Reg S-P purposes?',
    a: 'Yes: list it on your vendor inventory. The promoters register and the marketing you review can contain customer information (for example a client named in a testimonial), so it is the right answer, and it is what an examiner would expect to see. The vendor due-diligence pack at plumbcompliance.com/vendor-review answers the usual questions (what is stored, where, who can see it, encryption, subprocessors, 72-hour breach notice, backups, export and continuity) and prints for your vendor records, and the Data Processing Addendum makes the commitments contractual.',
  },
  {
    q: 'Can I ask questions before paying?',
    a: 'Yes. Write to hello@plumbcompliance.com and we reply within one business day, or book a 15-minute call with the founder. You can also look around a read-only sample record first, at plumbcompliance.com/demo.',
  },
  {
    q: 'Does Plumb use AI?',
    a: "Optionally. Every review runs Plumb's fixed rule checks. On top of those, an AI pre-review (Anthropic's Claude) can read the marketing text and add items, each labeled as AI. It is off by default: the firm's owner turns it on in the firm settings, and the same switch lets Plumb read the text of uploaded screenshots. The free website check never uses AI. Under Anthropic's commercial terms it does not train on API inputs by default and deletes them within 30 days (longer only if flagged under its usage policy, or where the law requires). The CCO makes every decision.",
  },
  {
    q: 'We are state-registered. Is Plumb for us?',
    a: "Yes, with one difference to know. The review log, promoters register, calendar, vendor list and exam binder are the same records a state examiner asks for. Form CRS and the federal Marketing Rule and Regulation S-P texts are SEC items; your state's advertising rules (many follow NASAA's model rule) and privacy rules apply instead. Set the firm to state-registered and the calendar and Form CRS items adjust.",
  },
  {
    q: 'We work with a compliance consultant. Does Plumb replace them?',
    a: 'No. Plumb does not give advice, run mock exams or sit through an exam with you. It keeps the everyday record between your consultant\'s visits. Give them a read-only seat: they see and export everything and change nothing, so the annual review starts with the evidence in order.',
  },
  {
    q: 'If the free check finds nothing, is my website compliant?',
    a: 'No. It means these automated checks found nothing on the pages they read. They can miss things, they can flag things that are fine, and they read up to eight pages. The report says so at the top.',
  },
  {
    q: 'Who built it?',
    a: 'Plumb is a product of The Meridian Intelligence, a small software company. We are engineers, not lawyers or compliance consultants, which is why Plumb keeps records and cites rules rather than giving opinions. A named accountable founder is available to customers on request for vendor due diligence. Write to hello@plumbcompliance.com or book a 15-minute call at plumbcompliance.com/call.',
  },
  {
    q: 'What are the contract terms?',
    a: 'The Terms of Service and the Data Processing Addendum at plumbcompliance.com/terms and /dpa apply to every account. They include 72-hour breach notice to your firm, the subprocessor list, a full export at any time, records produced on request even after you cancel, and what happens if Plumb shuts down. A prefilled vendor due-diligence pack for your Reg S-P file is at plumbcompliance.com/vendor-review.',
  },
];

export function Faq({ items = FAQ }: { items?: { q: string; a: string }[] }) {
  return (
    <div className="faq">
      {items.map((f) => (
        <details key={f.q}>
          <summary>{f.q}</summary>
          <div className="a">
            <p>{f.a}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
