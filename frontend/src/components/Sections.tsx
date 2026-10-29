/* Sections shared by the landing page and /pricing. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Pricing } from '../api';
import { Break } from './Break';

const DEFAULT_PRICING: Pricing = {
  monthly_usd: 249,
  founding_usd_per_year: 1990,
  founding_remaining: -1,
  founding_total: 50,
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

export function PricingSection({ eyebrow = '06 / Pricing', into = { top: '#eceae6', bottom: '#f5f4f2' } }: { eyebrow?: string; into?: { top: string; bottom: string } }) {
  const p = usePricing();
  const yearOfMonthly = p.monthly_usd * 12;
  const saves = yearOfMonthly - p.founding_usd_per_year;
  const perMonth = Math.round(p.founding_usd_per_year / 12);
  const total = p.founding_total ?? 50;
  const left = p.founding_remaining;
  const taken = left >= 0 ? total - left : 0;

  return (
    <section id="pricing" className="slate marked" style={{ ['--into-top' as string]: into.top, ['--into-bottom' as string]: into.bottom }}>
      <Break edge="top" seed={31} />
      <Break edge="bottom" seed={47} />
      <div className="wrap">
        <span className="eyebrow">{eyebrow}</span>
        <h2>One plan. Two ways to pay.</h2>
        <p className="lede" style={{ marginBottom: 56 }}>
          Everything in Plumb, for one firm. No setup fee, no per-user charge, and no tier that holds back the export. You pay
          when you sign up, and the free website check needs no account at all.
        </p>

        <div className="two">
          <div className="frame">
            <div className="sheet price-sheet feature">
              <span className="eyebrow">Founding · first {total} firms</span>
              <div className="figure">
                <span className="n">{usd(p.founding_usd_per_year)}</span>
                <p>a year, prepaid · about {usd(perMonth)} a month</p>
              </div>
              <p className="lead-in">
                {usd(p.founding_usd_per_year)} a year, about {usd(perMonth)} a month, for the first {total} firms. Locked for as long
                as you stay.
              </p>
              {left >= 0 && (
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
              <Link className="button" to="/signup?plan=founding">
                Start with Founding
              </Link>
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
              <Link className="button outline" to="/signup?plan=monthly">
                Start monthly
              </Link>
            </div>
          </div>
        </div>

        <div className="guarantee">
          <span className="n">{p.guarantee_days} days</span>
          <p>
            <b>Money back on both plans.</b> If Plumb is not worth it in the first {p.guarantee_days} days, email us and we refund in
            full. Cancelling never locks you out: your records stay readable and exportable.
          </p>
        </div>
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

export function Faq() {
  return (
    <div className="faq">
      <details>
        <summary>Is this legal advice?</summary>
        <div className="a">
          <p>
            No. Plumb is a record-keeping tool. Its checks point to the rule and say what is commonly missing, but whether a piece
            of marketing is acceptable is a decision for you as CCO, or for your counsel. Plumb records the decision you make,
            along with the content you made it about.
          </p>
        </div>
      </details>
      <details>
        <summary>Do you store client data?</summary>
        <div className="a">
          <p>
            No. Plumb holds your marketing, your registers, your calendar and your decisions. It holds no client names, account
            numbers, Social Security numbers or holdings, and has nowhere to put them. That keeps your Regulation S-P scope small:
            Plumb is not another vendor with access to customer information.
          </p>
        </div>
      </details>
      <details>
        <summary>Can I export everything and leave?</summary>
        <div className="a">
          <p>
            Yes, at any time, including after you cancel. The exam binder export is one ZIP: a printable index, CSVs of every
            register, the review log with the content reviewed, and the hash chain with its verification result. Your records are
            always readable and exportable. We will never hold a firm's own records hostage.
          </p>
        </div>
      </details>
      <details>
        <summary>What if it is not worth it?</summary>
        <div className="a">
          <p>If Plumb is not worth it in the first 30 days, email us and we refund in full. That applies to both plans.</p>
        </div>
      </details>
      <details>
        <summary>If the free check finds nothing, is my website compliant?</summary>
        <div className="a">
          <p>
            No. It means these automated checks found nothing on the pages they read. They can miss things, they can flag things
            that are fine, and they read up to eight pages. The report says so at the top.
          </p>
        </div>
      </details>
      <details>
        <summary>Who built it?</summary>
        <div className="a">
          <p>
            A small independent software team. We are engineers, not lawyers or compliance consultants, which is why Plumb keeps
            records and cites rules rather than giving opinions. Write to us and the person who built it will answer.
          </p>
        </div>
      </details>
    </div>
  );
}
