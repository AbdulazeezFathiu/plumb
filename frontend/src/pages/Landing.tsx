import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Break } from '../components/Break';
import { ChainLog } from '../components/ChainLog';
import { CompareSection, Faq, PricingSection } from '../components/Sections';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CONTACT_EMAIL, mailto } from '../contact';
import { CallCta, CallLink } from '../components/CallCta';
import { FOUNDER_STORY, LEGAL } from '../legal';
import { track } from '../track';
import '../styles/convert.css';

const STRIP = 'REVIEW LOG · EVIDENCE CHAIN · PROMOTERS · RATINGS · CALENDAR · REG S-P · EXAM BINDER · ';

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

export default function Landing() {
  useEffect(() => track('landing_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />

      {/* ---------------------------------------------------------- hero */}
      <div className="marked first">
        <div className="wrap hero centre">
          <span className="eyebrow">Compliance records for small investment advisers</span>
          <h1>The compliance record an examiner asks for, kept straight.</h1>
          <p className="lede">
            For the adviser who owns the firm and is also its Chief Compliance Officer. Plumb keeps the marketing review log,
            the registers and the calendar that the Marketing Rule and the books and records rule expect, and shows if any
            of it was changed after the fact.
          </p>
          <div className="actions">
            <Link className="button" to="/check">
              Check your website free
            </Link>
            <Link className="button outline" to="/demo" onClick={() => track('report_cta', { cta: 'hero_demo' })}>
              See a sample record
            </Link>
          </div>
          <p className="hero-note">Free check · about a minute · no account · $1,990 a year founding, 30 days money back</p>
          <p className="hero-note founder-note">
            Built by <Link to="/about">{LEGAL.founder}, founder</Link> ·{' '}
            <CallLink where="landing-hero" className="inline-link">
              Book a 15-minute call
            </CallLink>
          </p>
        </div>
        <div className="wrap">
          <div className="ruler" aria-hidden="true" />
        </div>
        <div className="marquee" aria-hidden="true">
          <span className="track">
            {STRIP}
            {STRIP}
            {STRIP}
            {STRIP}
          </span>
        </div>
      </div>

      {/* ---------------------------------------------------- the record */}
      <section id="record" className="marked">
        <div className="wrap">
          <div className="split">
            <div>
              <span className="eyebrow">01 / The record</span>
              <h2>Tamper-evident.</h2>
              <p className="lede" style={{ marginBottom: 22 }}>
                An examiner does not only ask whether you reviewed your marketing. They ask to see the review, the version you
                reviewed and when you decided. A spreadsheet can say anything. This log shows if anything in it has been changed.
              </p>
              <p className="quiet" style={{ fontSize: 15.5 }}>
                Every decision is stored with a fingerprint of the exact content reviewed, who decided and when. Each entry also
                carries the fingerprint of the entry before it, so altering or back-dating any record breaks every link after it.
              </p>
              <div className="formula">hash = sha256( prev_hash + event )</div>
              <p className="quiet" style={{ fontSize: 15.5 }}>
                The exam binder re-checks the whole chain when you export it and prints the result on its first page.
              </p>
            </div>
            <div>
              <ChainLog />
              <p className="chain-caption">An example log. Each prev is the hash on the row above it.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ the risk alert */}
      <section id="alert" className="invert dark marked" style={{ ['--into-top' as string]: '#f5f4f2', ['--into-bottom' as string]: '#eceae6' }}>
        <Break edge="top" seed={7} />
        <Break edge="bottom" seed={12} />
        <div className="wrap">
          <span className="eyebrow">02 / What examiners asked for</span>
          <h2>The Marketing Rule risk alert, 16 December 2025.</h2>
          <p className="lede">
            The SEC's Division of Examinations published what it found when it looked at advisers' marketing. Three findings
            come up again and again at small firms, and each is a record-keeping problem as much as a drafting one.
          </p>

          <div className="three alert-list">
            <div className="beat">
              <div className="num">
                <span>01</span>
                <span>TE-1 to TE-5</span>
              </div>
              <h3>Testimonials without disclosures</h3>
              <p>
                Client quotes and star ratings, often pulled in from Google or Yelp, with nothing saying whether the person is a
                client, whether they were paid, or what conflicts exist.
              </p>
              <p className="figure-line">Rule 206(4)-1(b)(1)</p>
            </div>
            <div className="beat">
              <div className="num">
                <span>02</span>
                <span>TR-1 to TR-4</span>
              </div>
              <h3>Ratings without date or provider</h3>
              <p>
                Awards and rankings shown without the date of the rating, the period it covers, who created it, or whether a fee
                was paid to obtain or use it.
              </p>
              <p className="figure-line">Rule 206(4)-1(b)(3)</p>
            </div>
            <div className="beat">
              <div className="num">
                <span>03</span>
                <span>TE-4</span>
              </div>
              <h3>Promoters without agreements</h3>
              <p>
                Referral partners and solicitors paid more than $1,000 in a year with no written agreement on file, and no record
                of the disclosures they gave.
              </p>
              <p className="figure-line">Rule 206(4)-1(b)(2)</p>
            </div>
          </div>
          <p className="src" style={{ marginTop: 40 }}>
            Paraphrased from the alert. Read the alert itself before relying on any summary, including this one.
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------- product */}
      <section id="product" className="grey marked" style={{ ['--into-bottom' as string]: '#f5f4f2' }}>
        <div className="hatch-edge b" aria-hidden="true" />
        <Break edge="bottom" seed={21} />
        <div className="wrap">
          <span className="eyebrow">03 / The product</span>
          <h2>Six parts, one record.</h2>
          <p className="lede lede-lead" style={{ marginBottom: 64 }}>
            Everything an examiner asks a small adviser to produce about marketing, promoters, deadlines and vendors, kept in one
            place and exported as one binder.
          </p>

          <div className="three flow">
            <div className="beat">
              <div className="num">01</div>
              <h3>Marketing review log</h3>
              <p>
                Paste the text, give a URL or upload the file. Plumb pre-reviews it against the Marketing Rule checklist and shows
                what it found and why. You decide: approve, approve with changes, or reject, with notes. A decision is locked; a
                change is a new version linked to the old.
              </p>
              <p className="figure-line">Rule 206(4)-1 · Rule 204-2(a)(11)</p>
            </div>
            <div className="beat">
              <div className="num">02</div>
              <h3>Evidence chain</h3>
              <p>
                Every event that changes the record, in order, each one hashed together with the one before. One button
                re-verifies the whole chain, and the export carries the result.
              </p>
              <p className="figure-line">sha256 · append only</p>
            </div>
            <div className="beat">
              <div className="num">03</div>
              <h3>Promoters and ratings register</h3>
              <p>
                Every testimonial, endorsement and third-party rating you use: who, whether paid and how much, the agreement and
                its date, the disclosure text, and for ratings the date, period and provider.
              </p>
              <p className="figure-line">Rule 206(4)-1(b)</p>
            </div>
            <div className="beat">
              <div className="num">04</div>
              <h3>Compliance calendar</h3>
              <p>
                Built from your firm profile: Form ADV amendment, brochure delivery, code of ethics reports, 13F, Form PF, custody
                exam, IARD renewal, IAR CE. Each completed with a note. Dates not yet published are marked approximate.
              </p>
              <p className="figure-line">Rules 204-1, 204-3, 204A-1, 206(4)-7</p>
            </div>
            <div className="beat">
              <div className="num">05</div>
              <h3>Reg S-P vendor register</h3>
              <p>
                The service providers that touch customer information: last due diligence, how you know each will tell you of a
                breach within 72 hours (contract, vendor terms or a written attestation), and when each is next due for review. In force for small advisers since 3 June 2026.
              </p>
              <p className="figure-line">Regulation S-P, as amended 2024</p>
            </div>
            <div className="beat">
              <div className="num">06</div>
              <h3>Exam binder export</h3>
              <p>
                One ZIP when the letter arrives: a printable index, CSVs of every register, the review log with the content
                reviewed, and the hash chain with its verification. Yours to keep, whatever happens to your subscription.
              </p>
              <p className="figure-line">index.html · CSV · JSON</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ the check */}
      <section id="check" className="marked">
        <div className="wrap">
          <div className="split" style={{ alignItems: 'center' }}>
            <div>
              <span className="eyebrow">04 / Free website check</span>
              <h2>See what an examiner sees first.</h2>
            </div>
            <div>
              <p className="lede" style={{ marginBottom: 26 }}>
                Give us your website address. Plumb reads up to eight pages and reports testimonials, ratings, performance and
                Form CRS links against the December 2025 checklist. No account needed, and the report has its own link to print
                or forward.
              </p>
              <InlineCheck />
              <p className="note" style={{ marginTop: 14 }}>
                Automated checks, not legal advice.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ who */}
      <section id="who" className="marked" style={{ paddingTop: 40 }}>
        <div className="wrap">
          <span className="eyebrow">05 / Who it is for</span>
          <h2>Firms where the owner is also the CCO.</h2>
          <p className="lede" style={{ marginBottom: 48 }}>
            One to five people, retail clients, and nobody whose only job is compliance. Including new SEC registrants, who are
            often examined early and are building the programme from nothing.
          </p>
          <div className="two" style={{ gap: 56 }}>
            <div>
              <h3>Plumb is for</h3>
              <ul className="ledger plain" style={{ marginTop: 16 }}>
                <li>One to five person advisers, SEC or state registered, with retail clients.</li>
                <li>
                  New SEC registrants setting up their books and records for the first time. See{' '}
                  <Link to="/new-ria-checklist">what examiners ask new RIAs for</Link>.
                </li>
                <li>Owners who know the rules and need the record kept, not a lecture.</li>
                <li>Firms paying a consultant mostly to keep the binder tidy.</li>
              </ul>
            </div>
            <div>
              <h3>It is not for</h3>
              <ul className="ledger plain" style={{ marginTop: 16 }}>
                <li>Anyone who wants compliance decisions made for them. Plumb records your decisions; it does not make them.</li>
                <li>Broker-dealers and dual registrants with FINRA supervision duties. We have not built for those.</li>
                <li>Larger firms with a compliance team and a system already in place.</li>
                <li>Storing client data. Plumb has nowhere to put it.</li>
              </ul>
            </div>
          </div>
        </div>
        <div style={{ height: 40 }} />
      </section>

      {/* ------------------------------------------------- before you pay */}
      <section id="trust" className="marked" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <span className="eyebrow">06 / Before you pay</span>
          <h2>Everything you would ask a vendor, answered up front.</h2>
          <p className="lede" style={{ marginBottom: 48 }}>
            You are the one an examiner asks about your vendors. So here is what Plumb holds, what it does not, and how you
            leave, before you spend anything.
          </p>
          <div className="trust-grid">
            <div className="trust-item">
              <span className="label">Your data</span>
              <h3>Built to hold no client account data.</h3>
              <p>
                No account numbers, Social Security numbers, holdings or client lists, and no place to put them. Encrypted in
                transit and at rest. <Link to="/security">What is stored, and where</Link>.
              </p>
            </div>
            <div className="trust-item">
              <span className="label">Your vendor file</span>
              <h3>Reg S-P due-diligence answers, ready.</h3>
              <p>
                The usual questionnaire answered in plain words, as a file you can drop into your vendor records.{' '}
                <Link to="/security#questionnaire">Read or download it</Link>.
              </p>
            </div>
            <div className="trust-item">
              <span className="label">Your records</span>
              <h3>Export everything, any time.</h3>
              <p>
                One ZIP with a printable index, every register as CSV and the verified hash chain. Still readable and exportable
                after you cancel. <Link to="/demo#binder">See the binder index</Link>.
              </p>
            </div>
            <div className="trust-item">
              <span className="label">Your money</span>
              <h3>30 days, full refund, no conditions.</h3>
              <p>
                Paid at signup by card through Stripe. If it is not worth it, write to{' '}
                <a href={mailto('Refund')}>{CONTACT_EMAIL}</a> within 30 days and you get it all back.
              </p>
            </div>
          </div>
          <p className="trust-ask">
            Still have a question? <a href={mailto('A question about Plumb')} onClick={() => track('contact_click', { where: 'landing' })}>Write to {CONTACT_EMAIL}</a>.
            Refund requests and anything about your account are handled by a person. The contract terms are plain too:{' '}
            <Link to="/terms">Terms</Link>, <Link to="/dpa">Data Processing Addendum</Link> and a prefilled{' '}
            <Link to="/vendor-review">vendor due-diligence pack</Link>.
          </p>

          <div className="founder" id="founder">
            <span className="label">Who you are dealing with</span>
            <h3>Built by {LEGAL.founder}, founder.</h3>
            <p>{FOUNDER_STORY}</p>
            <p className="quiet">
              <Link to="/about">More about Plumb</Link> · <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </p>
          </div>
          <CallCta where="landing-founder" />
        </div>
      </section>

      <PricingSection eyebrow="07 / Pricing" into={{ top: '#f5f4f2', bottom: '#f5f4f2' }} where="landing" />
      <CompareSection eyebrow="08 / What this replaces" />

      {/* ------------------------------------------------------------ faq */}
      <section id="faq" className="grey marked" style={{ ['--into-top' as string]: '#f5f4f2', ['--into-bottom' as string]: '#f5f4f2' }}>
        <div className="hatch-edge t" aria-hidden="true" />
        <Break edge="top" seed={63} />
        <Break edge="bottom" seed={77} />
        <div className="wrap narrow">
          <span className="eyebrow">09 / Questions</span>
          <h2 style={{ marginBottom: 40 }}>Plain answers.</h2>
          <Faq />
          <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 48 }}>
            <Link className="button" to="/check">
              Check your website free
            </Link>
            <Link className="button outline" to="/demo">
              See a sample record
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
