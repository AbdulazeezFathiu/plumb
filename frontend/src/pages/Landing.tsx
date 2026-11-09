import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Break } from '../components/Break';
import { ChainLog } from '../components/ChainLog';
import { AiNote, FitsGrid } from '../components/Fits';
import { usePricing } from '../components/Sections';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CONTACT_EMAIL, mailto } from '../contact';
import { CallLink } from '../components/CallCta';
import { COMPANY_LINE } from '../legal';
import { AFTER_CLOSE, BINDER_SCOPE, UPGRADE_SHORT } from '../offer';
import { track } from '../track';
import '../styles/convert.css';
import '../styles/home.css';

/* The guides linked from the home page (slugs must exist in src/guides; the
   prerender fails on a /guides/ link that is not a real page). */
const TOP_GUIDES: [slug: string, label: string, title: string][] = [
  ['marketing-rule-checklist', 'Checklist', 'SEC Marketing Rule checklist for small RIAs'],
  ['testimonials-endorsements-risk-alert-2025', 'Risk alert', 'Testimonials and endorsements: what the SEC found'],
  ['five-star-wealth-manager-award-disclosure', 'Awards', 'How to disclose a Five Star Wealth Manager award'],
];

export function InlineCheck() {
  const nav = useNavigate();
  const [url, setUrl] = useState('');
  const go = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    nav(`/check?url=${encodeURIComponent(url.trim())}&go=1`);
  };
  return (
    <form className="check-inline" onSubmit={go}>
      <label className="sr-only" htmlFor="inline-url">
        Your website address
      </label>
      <input
        id="inline-url"
        type="text"
        inputMode="url"
        autoComplete="url"
        placeholder="yourfirm.com"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <button className="button" type="submit">
        Check it free
      </button>
    </form>
  );
}

/* A bar pinned to the bottom of the screen on phones once the hero has scrolled away. */
function StickyCta() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > window.innerHeight * 0.8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <div className={'sticky-cta' + (show ? ' on' : '')} aria-hidden={!show}>
      <Link className="button" to="/check" tabIndex={show ? 0 : -1} onClick={() => track('report_cta', { cta: 'sticky_check' })}>
        Check your site free
      </Link>
      <Link className="button outline" to="/check?mode=text" tabIndex={show ? 0 : -1} onClick={() => track('report_cta', { cta: 'sticky_post' })}>
        Check a post
      </Link>
    </div>
  );
}

export default function Landing() {
  useEffect(() => track('landing_view', {}, true), []);
  const p = usePricing();
  const usd = (n: number) => '$' + n.toLocaleString('en-US');

  return (
    <div className="site home">
      <Scaffold />
      <SiteHeader />
      <main id="main">

      {/* ---------------------------------------------------------- hero */}
      <div className="marked first">
        <div className="wrap hero centre">
          <span className="eyebrow">Marketing review and exam records for small RIAs</span>
          <h1>The compliance record an examiner asks for, kept straight.</h1>
          <p className="lede">
            For the adviser who is also the firm's CCO. Check your marketing before it goes out, from website pages to
            LinkedIn and Instagram posts, client shout-outs and awards, and keep a dated record you can hand an examiner.
          </p>
          <div className="actions">
            <Link className="button" to="/check" onClick={() => track('report_cta', { cta: 'hero_check' })}>
              Check your website free
            </Link>
            <Link className="button" to="/check?mode=text" onClick={() => track('report_cta', { cta: 'hero_post' })}>
              Paste a social post
            </Link>
            <Link className="button outline" to="/demo" onClick={() => track('report_cta', { cta: 'hero_demo' })}>
              See a sample record
            </Link>
            <a className="button link" href="/sample-binder.pdf" target="_blank" rel="noopener" onClick={() => track('report_cta', { cta: 'hero_binder' })}>
              See a sample exam binder
            </a>
          </div>
          <p className="hero-note">
            Both checks are free · no account · rule checks, no AI
          </p>
          <p className="hero-note">
            New SEC registrant? Examiners prioritize advisers never examined.{' '}
            <Link to="/new-ria-checklist" onClick={() => track('report_cta', { cta: 'hero_checklist' })}>
              See what they ask for
            </Link>
            , free.
          </p>
        </div>
        <div className="wrap">
          <div className="ruler" aria-hidden="true" />
        </div>
      </div>

      {/* --------------------------------------------------------- the job */}
      <section id="job" className="marked">
        <div className="wrap">
          <span className="eyebrow">01 / What you do with it</span>
          <h2>Check it before it goes out. Keep the proof.</h2>
          <p className="lede" style={{ marginBottom: 48 }}>
            Website pages, LinkedIn and Instagram posts, client shout-outs, performance screenshots, awards, newsletters and
            decks. Each one checked against the SEC Marketing Rule items examiners cite, decided by you, and kept with its date.
          </p>
          <div className="three flow">
            <div className="beat">
              <div className="num">01</div>
              <h3>Paste it in</h3>
              <p>
                A caption, a post, a page address or the file. Plumb flags testimonials without disclosures, awards without
                dates, and performance without the required context, and says why.
              </p>
            </div>
            <div className="beat">
              <div className="num">02</div>
              <h3>Decide</h3>
              <p>
                Approve, approve with changes, or reject, with a note. The decision is dated and locked. A fix is a new version
                linked to the old one.
              </p>
            </div>
            <div className="beat">
              <div className="num">03</div>
              <h3>Hand it over</h3>
              <p>
                When the exam letter comes, one click makes an indexed binder: reviews, promoter and ratings registers,
                calendar, vendors, written policies and your annual review.
              </p>
            </div>
          </div>
          <div className="job-links">
            <Link to="/demo" onClick={() => track('report_cta', { cta: 'job_demo' })}>
              <span className="label">Sample record</span>
              <b>See what Plumb keeps for a two-person firm</b>
            </Link>
            <Link to="/new-ria-checklist">
              <span className="label">New RIA?</span>
              <b>What examiners ask newly registered firms for</b>
            </Link>
            <Link to="/product">
              <span className="label">The product</span>
              <b>Everything in Plumb, part by part</b>
            </Link>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ the risk alert */}
      <section id="alert" className="invert dark marked" style={{ ['--into-top' as string]: '#f5f4f2', ['--into-bottom' as string]: '#f5f4f2' }}>
        <Break edge="top" seed={7} />
        <Break edge="bottom" seed={12} />
        <div className="wrap">
          <span className="eyebrow">02 / What examiners asked for</span>
          <h2>The Marketing Rule risk alert, 16 December 2025.</h2>
          <p className="lede">
            The SEC's Division of Examinations published what it found in advisers' marketing. Here are the three findings from the
            alert that matter most to a small firm, and each is a record-keeping problem as much as a drafting one.
          </p>

          <div className="three alert-list">
            <div className="beat">
              <div className="num">
                <span>01</span>
                <span>Plumb checks TE-1 to TE-5</span>
              </div>
              <h3>Testimonials without disclosures</h3>
              <p>
                Client reviews, quotes and shout-outs, on your site or reposted on Instagram and LinkedIn, with nothing saying
                whether the person is a client, whether they were paid, or what conflicts exist.
              </p>
              <p className="figure-line">Rule 206(4)-1(b)(1)</p>
            </div>
            <div className="beat">
              <div className="num">
                <span>02</span>
                <span>Plumb checks TR-1 to TR-4</span>
              </div>
              <h3>Ratings without date or provider</h3>
              <p>
                Awards and rankings shown without the date of the rating, the period it covers, who created it, or whether a fee
                was paid to obtain or use it.
              </p>
              <p className="figure-line">Rule 206(4)-1(c)</p>
            </div>
            <div className="beat">
              <div className="num">
                <span>03</span>
                <span>Plumb's promoters register</span>
              </div>
              <h3>Promoters without agreements</h3>
              <p>
                Paid referral partners with no written agreement on file. One is needed once a promoter who is not part of the
                firm is paid more than $1,000 over 12 months.
              </p>
              <p className="figure-line">Rule 206(4)-1(b)(2)(ii)</p>
            </div>
          </div>
          <p className="src" style={{ marginTop: 40 }}>
            Paraphrased from the alert. TE and TR are the names of Plumb's own checks, not the SEC's numbering. Read the alert
            itself before relying on any summary, including this one.
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------ the check */}
      <section id="check" className="marked">
        <div className="wrap">
          <div className="split" style={{ alignItems: 'center' }}>
            <div>
              <span className="eyebrow">03 / Free check</span>
              <h2>See what an examiner sees first.</h2>
            </div>
            <div>
              <p className="lede" style={{ marginBottom: 26 }}>
                Give us your website address and Plumb reads up to eight pages for testimonials, ratings, performance and the
                Form CRS link. Most of your marketing lives on social? <Link to="/check?mode=text">Paste a post</Link> instead.
                No account, and the report has its own link to print or forward.
              </p>
              <InlineCheck />
              <p className="note" style={{ marginTop: 14 }}>
                Automated checks, not legal advice.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- where it fits */}
      <section id="fits" className="grey marked" style={{ ['--into-top' as string]: '#f5f4f2', ['--into-bottom' as string]: '#f5f4f2' }}>
        <div className="hatch-edge t" aria-hidden="true" />
        <Break edge="top" seed={21} />
        <Break edge="bottom" seed={33} />
        <div className="wrap">
          <span className="eyebrow">04 / Where it fits</span>
          <h2>For firms where the owner is also the CCO.</h2>
          <p className="lede" style={{ marginBottom: 40 }}>
            One to five people, retail clients, SEC or state registered, including firms preparing for their first exam. Not
            built for broker-dealers or firms with a compliance team.
          </p>
          <FitsGrid />
          <p className="phone-only" style={{ marginTop: 18 }}>
            <Link to="/product#fits">How Plumb fits with your consultant, Smartria and state rules</Link>
          </p>
        </div>
      </section>

      {/* ---------------------------------------------------- the record */}
      <section id="record" className="marked">
        <div className="wrap">
          <div className="split">
            <div>
              <span className="eyebrow">05 / The record</span>
              <h2>Every decision dated. Edits show against your saved fingerprint.</h2>
              <p className="lede" style={{ marginBottom: 22 }}>
                A spreadsheet can say anything. Each Plumb decision is stored with a fingerprint of what you reviewed, who
                decided and when, chained to the entry before it.
              </p>
              <p className="quiet" style={{ fontSize: 15.5 }}>
                If an entry is changed afterwards, by anyone including us, the chain no longer matches a copy of the latest
                fingerprint taken before the change. Anyone who holds that copy can see the edit. Plumb emails your firm the
                latest fingerprint each day there are new events, so a copy sits outside Plumb, and your exports keep one too.
              </p>
              <details className="how">
                <summary>How the fingerprint works</summary>
                <p className="quiet">
                  Each entry's hash is <code>sha256(prev_hash + event)</code>, so it covers every entry before it. The example
                  log here is hashed on this page with that formula and checked against a saved copy of the fingerprints: back-date
                  a row and see what changes. The exam binder runs the same check and prints the result on its first page.
                </p>
              </details>
              <AiNote />
              <p className="phone-only">
                <Link to="/demo#chain">See the evidence chain in the sample record</Link>
              </p>
            </div>
            <div className="record-chain">
              <ChainLog interactive />
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------- before you pay */}
      <section id="trust" className="marked" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <span className="eyebrow">06 / Before you pay</span>
          <h2>What a vendor file asks, answered up front.</h2>
          <p className="phone-only">
            Full answers on the <Link to="/security">security page</Link> and in the <Link to="/vendor-review">vendor pack</Link>.
          </p>
          <div className="trust-grid" style={{ marginTop: 32 }}>
            <div className="trust-item">
              <span className="label">Your data</span>
              <h3>No client account data.</h3>
              <p>
                No account numbers, Social Security numbers or holdings. The promoters register can name people behind the
                testimonials you publish, so list Plumb in your vendor inventory. <Link to="/security">Details</Link>.
              </p>
            </div>
            <div className="trust-item">
              <span className="label">Your vendor file</span>
              <h3>Due-diligence answers, ready.</h3>
              <p>
                The usual questionnaire in plain words, plus a <Link to="/dpa">DPA</Link> with 72-hour breach notice.{' '}
                <Link to="/vendor-review">Vendor pack</Link>.
              </p>
            </div>
            <div className="trust-item">
              <span className="label">Your records</span>
              <h3>Export everything, any time.</h3>
              <p>
                One click, including after you cancel. Keep each export in your own files: it is your copy of the record.
              </p>
            </div>
            <div className="trust-item">
              <span className="label">Your money</span>
              <h3>30 days money back.</h3>
              <p>
                Write to <a href={mailto('Refund')}>{CONTACT_EMAIL}</a> within 30 days of your first payment for a full refund,
                once per firm.
              </p>
            </div>
          </div>

          <div className="founder short" id="founder">
            <span className="label">Who you are dealing with</span>
            <p>
              {COMPANY_LINE} Plumb keeps records and cites the rules; your CCO makes every decision.{' '}
              <Link to="/about">About Plumb</Link>.
            </p>
            <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
              <CallLink where="landing-company" />
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- guides */}
      <section id="guides" className="marked" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <span className="eyebrow">Guides</span>
          <h2>Dated, sourced answers for small RIAs.</h2>
          <div className="job-links guide-links" style={{ marginTop: 32 }}>
            {TOP_GUIDES.map(([slug, label, title]) => (
              <Link key={slug} to={`/guides/${slug}`}>
                <span className="label">{label}</span>
                <b>{title}</b>
              </Link>
            ))}
          </div>
          <p className="note" style={{ marginTop: 16 }}>
            <Link to="/guides">All guides</Link>: your first SEC exam, the document request list, Form ADV, Reg S-P, the annual
            review, the first-year calendar. Posting on
            LinkedIn? <Link to="/linkedin-post-compliance-check">Check a LinkedIn post before it goes out</Link>.
          </p>
        </div>
      </section>

      {/* -------------------------------------------------------- pricing */}
      <section id="pricing" className="slate marked" style={{ ['--into-top' as string]: '#f5f4f2', ['--into-bottom' as string]: '#f5f4f2' }}>
        <Break edge="top" seed={31} />
        <Break edge="bottom" seed={47} />
        <div className="wrap">
          <span className="eyebrow">07 / Pricing</span>
          <h2>
            {usd(p.monthly_usd)} a month, or {usd(p.founding_usd_per_year)} a year.
          </h2>
          <p className="lede" style={{ marginBottom: 12 }}>
            Everything in Plumb, for one firm, on either plan. Paid at signup, export any time, including after you cancel.
          </p>
          <ul className="ledger plain price-points" style={{ marginBottom: 20 }}>
            <li>
              <b>Monthly, {usd(p.monthly_usd)} a month.</b> No contract, cancel any time.
            </li>
            <li>
              <b>Founding, {usd(p.founding_usd_per_year)} a year, prepaid.</b> For the first 20 firms, until 30 November 2026.
              Price locked while subscribed, setup with us in week one, and the binder complete in 14 days or your money back.{' '}
              {BINDER_SCOPE}
            </li>
            <li>
              <b>Both: 30 days money back.</b> Ask within 30 days of your first payment and we refund it in full, once per firm.
            </li>
          </ul>
          <div className="actions" style={{ justifyContent: 'flex-start' }}>
            <Link className="button" to="/signup?plan=monthly" onClick={() => track('plan_click', { plan: 'monthly', where: '/' })}>
              Start monthly, {usd(p.monthly_usd)}/mo, cancel anytime
            </Link>
            <Link className="button outline" to="/pricing#founding" onClick={() => track('report_cta', { cta: 'landing_founding' })}>
              The Founding offer in full
            </Link>
            <CallLink where="landing-pricing" />
          </div>
          <p className="note" style={{ marginTop: 12 }}>
            {UPGRADE_SHORT} {AFTER_CLOSE}{' '}
            <a href="/sample-binder.pdf" target="_blank" rel="noopener">See a sample exam binder</a> first.
          </p>
          <p className="pricing-ask" style={{ marginTop: 28 }}>
            Questions? <Link to="/pricing#faq">Plain answers</Link>, <Link to="/pricing#compare">where Plumb fits next to other
            options</Link>, or{' '}
            <a href={mailto('A question about Plumb')} onClick={() => track('contact_click', { where: 'landing' })}>
              write to {CONTACT_EMAIL}
            </a>
            .
          </p>
        </div>
      </section>

      </main>
      <SiteFooter />
      <StickyCta />
    </div>
  );
}
