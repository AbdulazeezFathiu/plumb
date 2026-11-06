/* Sections shared by the landing page and /pricing. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Pricing } from '../api';
import { CONTACT_EMAIL, mailto } from '../contact';
import { track } from '../track';
import { Break } from './Break';
import { CallLink } from './CallCta';

/** "30 November 2026" from "2026-11-30" (no Date, so server and browser render the same). */
export function longDay(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}

/* Show the founding-places counter only once some are taken: "50 of 50 left" reads as "nobody
   has bought this", which is true but not useful. The cap itself is always stated. */
export const SHOW_PLACES_FROM = 5;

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
        <h2>One plan. Two ways to pay.</h2>
        <p className="lede" style={{ marginBottom: 28 }}>
          Everything in Plumb, for one firm. No setup fee, no per-user charge, and no tier that holds back the export. You pay
          when you sign up, and the free website check needs no account at all.
        </p>
        {open && closes && (
          <p className="founding-deadline">
            <b>Founding pricing: first {total} firms, closes {closes}.</b> After that, new firms pay monthly.
          </p>
        )}

        <div className="two">
          <div className="frame">
            <div className="sheet price-sheet feature">
              <span className="eyebrow">Founding · first {total} firms{closes ? ` · until ${closes.replace(/ \d{4}$/, '')}` : ''}</span>
              <div className="figure">
                <span className="n">{usd(p.founding_usd_per_year)}</span>
                <p>a year, prepaid · about {usd(perMonth)} a month</p>
              </div>
              <p className="lead-in">
                For the first {total} firms only, until {closes || 'the places are taken'}. Your price stays at{' '}
                {usd(p.founding_usd_per_year)} for as long as you stay subscribed; once {total} firms have joined, or after that
                date, the founding price closes to new firms.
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
                  Against paying monthly <b>saves {usd(saves)} a year</b>
                </li>
                <li>
                  Price <b>locked while subscribed</b>
                </li>
              </ul>
              {open ? (
                <Link className="button" to="/signup?plan=founding" onClick={pick('founding')}>
                  Start with Founding
                </Link>
              ) : (
                <span className="button disabled" aria-disabled="true">
                  Founding pricing has closed
                </span>
              )}
              <p className="risk-line">Card via Stripe · {p.guarantee_days} days money back · export any time</p>
            </div>
          </div>

          <div className="frame">
            <div className="sheet price-sheet">
              <span className="eyebrow">Monthly</span>
              <div className="figure">
                <span className="n">{usd(p.monthly_usd)}</span>
                <p>a month · {usd(yearOfMonthly)} over a year</p>
              </div>
              <p className="lead-in">Month to month. Cancel whenever you like, and keep every record you made.</p>
              <ul className="ledger">
                <li>
                  Everything in Plumb <b>included</b>
                </li>
                <li>
                  Commitment <b>none</b>
                </li>
                <li>
                  Records after cancelling <b>readable, exportable</b>
                </li>
              </ul>
              <Link className="button outline" to="/signup?plan=monthly" onClick={pick('monthly')}>
                Start monthly
              </Link>
              <p className="risk-line">Card via Stripe · {p.guarantee_days} days money back · cancel any time</p>
            </div>
          </div>
        </div>

        <div className="guarantee">
          <span className="n">{p.guarantee_days} days</span>
          <p>
            <b>Money back on both plans.</b> If Plumb is not worth it in the first {p.guarantee_days} days, write to{' '}
            <a href={mailto('Refund')}>{CONTACT_EMAIL}</a> and we refund the full amount to the card you paid with. No form, no
            conditions. Cancelling never locks you out: your records stay readable and exportable.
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
          No free trial: the website check is the free part. Refund requests and anything about your account are handled by a
          person. For your vendor file: the <Link to="/vendor-review">vendor due-diligence pack</Link>, the{' '}
          <Link to="/dpa">Data Processing Addendum</Link> and the <Link to="/security">security page</Link>.
        </p>
      </div>
    </section>
  );
}

export function CompareSection({ eyebrow = '07 / What this replaces' }: { eyebrow?: string }) {
  return (
    <section id="compare" className="marked">
      <div className="wrap">
        <span className="eyebrow">{eyebrow} · Oct 2026</span>
        <h2>What small firms pay today.</h2>
        <p className="lede" style={{ marginBottom: 48 }}>
          These are not like for like. A consultant gives advice, and Plumb does not. But much of what a small firm pays for is
          keeping the record straight, and that part is what Plumb does.
        </p>
        <div className="frame">
          <div className="sheet" style={{ padding: '6px 20px 8px' }}>
            <table className="compare">
              <thead>
                <tr>
                  <th>Option</th>
                  <th>Price</th>
                  <th>Over a year</th>
                  <th>What it covers</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Compliance consultant</td>
                  <td className="n" data-label="Price">$8k to $15k a year</td>
                  <td className="n" data-label="A year">$8,000 to $15,000</td>
                  <td data-label="Covers">Advice, policies and procedures, mock exams, often the binder as well.</td>
                </tr>
                <tr>
                  <td>RIA in a Box</td>
                  <td className="n" data-label="Price">$350 to $900 a month</td>
                  <td className="n" data-label="A year">$4,200 to $10,800</td>
                  <td data-label="Covers">Compliance software and support, in tiers.</td>
                </tr>
                <tr>
                  <td>Smartria</td>
                  <td className="n" data-label="Price">$200 to $500 a month</td>
                  <td className="n" data-label="A year">$2,400 to $6,000</td>
                  <td data-label="Covers">Compliance software, in tiers.</td>
                </tr>
                <tr className="us">
                  <td>Plumb, Founding</td>
                  <td className="n" data-label="Price">$1,990 a year</td>
                  <td className="n" data-label="A year">$1,990</td>
                  <td data-label="Covers">
                    The record: review log, evidence chain, registers, calendar, exam binder.
                    <small>No advice. You make the decisions.</small>
                  </td>
                </tr>
                <tr className="us">
                  <td>Plumb, Monthly</td>
                  <td className="n" data-label="Price">$249 a month</td>
                  <td className="n" data-label="A year">$2,988</td>
                  <td data-label="Covers">The same, month to month.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <ol className="notes">
          <li>
            Published or reported prices, October 2026, from vendor pages and from prices advisers and industry press have
            reported. Vendors change their prices; check with each one before deciding.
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
    a: 'Plumb is built to hold none. It keeps your marketing, your registers, your calendar and your decisions, and has no place for account numbers, Social Security numbers, holdings or client lists. The one place a person is named is the promoters register, for testimonials and endorsements you already publish. The security page sets out what is stored, where, and the answers to the usual vendor due-diligence questions.',
  },
  {
    q: 'Can I export everything and leave?',
    a: "Yes, at any time, including after you cancel. The exam binder export is one ZIP: a printable index, CSVs of every register, the review log with the content reviewed, and the hash chain with its verification result. Your records are always readable and exportable. We will never hold a firm's own records hostage.",
  },
  {
    q: 'What if it is not worth it?',
    a: 'Write to hello@plumbcompliance.com within 30 days of your first payment and we refund the full amount to the card you paid with. No form and no conditions, on both plans. Your records stay readable and exportable after that.',
  },
  {
    q: 'Why is there no free trial?',
    a: 'The website check is free and needs no account. The rest of Plumb proves itself over months, as the review log, the calendar and the evidence chain build up, not in 14 days. So instead of a trial you pay at signup and have 30 days to ask for your money back in full.',
  },
  {
    q: 'Is Plumb a service provider for Reg S-P purposes?',
    a: 'Treat it as one and put it on your vendor list: it is the cautious answer, and it is what an examiner would expect to see. The vendor due-diligence pack at plumbcompliance.com/vendor-review answers the usual questions (what is stored, where, who can see it, encryption, subprocessors, 72-hour breach notice, backups, export and continuity) and prints for your vendor records, and the Data Processing Addendum makes the commitments contractual.',
  },
  {
    q: 'Can I ask questions before paying?',
    a: 'Yes. Write to hello@plumbcompliance.com. Factual questions get a quick answer from our support process; refund requests and anything about your account are handled by a person. You can also look around a read-only sample record first, at plumbcompliance.com/demo.',
  },
  {
    q: 'If the free check finds nothing, is my website compliant?',
    a: 'No. It means these automated checks found nothing on the pages they read. They can miss things, they can flag things that are fine, and they read up to eight pages. The report says so at the top.',
  },
  {
    q: 'Who built it?',
    a: 'Subomi Olagoke, the founder, a software builder who made Plumb for one to five person RIAs after studying the SEC Marketing Rule risk alert and new-registrant exam findings. He is an engineer, not a lawyer or compliance consultant, which is why Plumb keeps records and cites rules rather than giving opinions. Write to hello@plumbcompliance.com or book a 15-minute call at plumbcompliance.com/call.',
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
