/* /product: everything in Plumb, part by part. The landing page keeps the short version and links
   here. Keep each claim true to the app (exam binder, policies starter, annual review and team
   seats shipped 6 Nov 2026; AI switch is the firm setting ai_prereview). */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Break } from '../components/Break';
import { CallLink } from '../components/CallCta';
import { ChainLog } from '../components/ChainLog';
import { AiNote, FitsGrid } from '../components/Fits';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { track } from '../track';
import '../styles/convert.css';
import '../styles/home.css';

const PARTS: { h: string; p: string; cite: string }[] = [
  {
    h: 'Marketing review log',
    p: 'Paste the text of a LinkedIn or Instagram caption, a client shout-out you want to repost, or a newsletter; give a page address; or upload a deck (PDF or Word), or a screenshot (PNG or JPEG) if your firm has AI processing on. Plumb checks it against the Marketing Rule items examiners cite (testimonials and endorsements, third-party ratings and awards, performance figures and screenshots, hypothetical returns) and shows what it found and why. You decide: approve, approve with changes, or reject, with notes. A decision is locked; a change is a new version linked to the old.',
    cite: 'Rule 206(4)-1 · Rule 204-2(a)(11)',
  },
  {
    h: 'Promoters and ratings register',
    p: 'Every testimonial, endorsement and third-party rating you use: who, whether paid and how much, the written agreement and its date, the disclosure text, and for ratings the date, period and provider. Paid promoters over $1,000 in 12 months without an agreement are flagged.',
    cite: 'Rule 206(4)-1(b) and (c)',
  },
  {
    h: 'Compliance calendar',
    p: "Built from your firm profile, SEC or state: Form ADV amendment, brochure delivery, code of ethics reports, IARD renewal, IAR continuing education, annual review, and 13F, Form PF or the custody exam only if they apply to you. Each completed with a note. Dates that FINRA publishes each year use the published dates; years not yet published are marked approximate.",
    cite: 'Rules 204-1, 204-3, 204A-1, 206(4)-7; custody 206(4)-2; 13F 13f-1; Form PF 204(b)-1',
  },
  {
    h: 'Service provider (vendor) register',
    p: 'The vendors that touch customer information: last due diligence, how you know each will tell you of a breach within 72 hours (contract, vendor terms or a written attestation), and when each is next due for review. For SEC-registered firms, Reg S-P (in force for smaller advisers since 3 June 2026) requires written policies and procedures for overseeing these providers; an inventory like this is good practice and is what examiners ask to see; state-registered firms can keep the same list for their state and FTC privacy duties.',
    cite: 'Regulation S-P, as amended 2024',
  },
  {
    h: 'Written policies starter',
    p: 'Answer a short questionnaire about how your firm works and Plumb drafts a policies and procedures manual you edit and adopt. Same answers, same draft: it is a template with each section citing its rule, not AI-written, and not legal advice.',
    cite: 'Rule 206(4)-7(a)',
  },
  {
    h: 'Annual review',
    p: 'A checklist for the yearly review of your compliance program, filled in with the facts Plumb already holds for the period (reviews, register changes, deadlines met and missed). You complete it, sign it, and it goes into the record.',
    cite: 'Rule 206(4)-7(b) · Rule 204-2(a)(17)(ii)',
  },
  {
    h: 'Exam binder',
    p: "One click when the letter arrives: an indexed PDF laid out like a typical document request, and a ZIP of every source record (CSV registers, the review log with the content reviewed, the evidence chain and a short script that re-checks it without Plumb). The index says what to gather from elsewhere. Available on every plan and after you cancel.",
    cite: 'index · PDF · CSV · JSON',
  },
  {
    h: 'Team and consultant seats',
    p: 'Up to five seats per firm that can record, owner included. Your outside compliance consultant or auditor gets a free read-only seat that does not count toward the five: they see and export everything and change nothing. Every change of access, and every consultant sign-in and download, is in the evidence chain, and the owner can remove access at any time.',
    cite: 'included in both plans',
  },
];

export default function Product() {
  useEffect(() => track('product_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked">
        <div className="wrap">
          <span className="eyebrow">The product</span>
          <h1>Check your marketing before it goes out. Keep the record an examiner asks for.</h1>
          <p className="lede">
            Plumb is for the one to five person adviser where the owner is also the CCO. It covers your website, LinkedIn and
            Instagram posts, client shout-outs, performance screenshots, awards, newsletters and decks, and the registers,
            deadlines, policies and annual review around them. It keeps records and cites rules; your CCO makes every decision.
          </p>
          <div className="actions" style={{ justifyContent: 'flex-start' }}>
            <Link className="button" to="/check">
              Check your website free
            </Link>
            <Link className="button outline" to="/check?mode=text">
              Check a social post
            </Link>
            <Link className="button link" to="/demo">
              See a sample record
            </Link>
            <a className="button link" href="/sample-binder.pdf" target="_blank" rel="noopener">
              See a sample exam binder
            </a>
          </div>
        </div>
      </section>

      <section id="parts" className="grey marked" style={{ ['--into-top' as string]: '#f5f4f2', ['--into-bottom' as string]: '#f5f4f2' }}>
        <div className="hatch-edge t" aria-hidden="true" />
        <Break edge="top" seed={21} />
        <Break edge="bottom" seed={33} />
        <div className="wrap">
          <span className="eyebrow">What is in it</span>
          <h2>Eight parts, one record.</h2>
          <div className="three flow" style={{ marginTop: 48 }}>
            {PARTS.map((x, i) => (
              <div className="beat" key={x.h}>
                <div className="num">{String(i + 1).padStart(2, '0')}</div>
                <h3>{x.h}</h3>
                <p>{x.p}</p>
                <p className="figure-line">{x.cite}</p>
              </div>
            ))}
          </div>
          <AiNote long />
        </div>
      </section>

      <section id="fits" className="marked">
        <div className="wrap">
          <span className="eyebrow">Where it fits</span>
          <h2>Alongside your consultant and your other tools.</h2>
          <p className="lede" style={{ marginBottom: 40 }}>
            Plumb does not give advice, run mock exams or write your Form ADV. It keeps the everyday record well, so the people
            and tools that do those things start from evidence. A neutral comparison of options and what they cover is on the{' '}
            <Link to="/pricing#compare">pricing page</Link> and in the <Link to="/guides/plumb-vs-ria-in-a-box-vs-smartria">comparison guide</Link>.
          </p>
          <FitsGrid />
        </div>
      </section>

      <section id="record" className="marked" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="split">
            <div>
              <span className="eyebrow">The evidence chain</span>
              <h2>Dated decisions. Edits show against your saved fingerprint.</h2>
              <p className="quiet" style={{ fontSize: 15.5 }}>
                Every event that changes the record is stored in order with a fingerprint (<code>sha256(prev_hash + event)</code>)
                that covers every event before it. If an entry is changed afterwards, by anyone including Plumb's operator, the
                chain no longer matches a copy of the latest fingerprint taken before the change.
              </p>
              <p className="quiet" style={{ fontSize: 15.5 }}>
                That protection is only as good as the copy, so Plumb puts one outside Plumb: each day there are new events it
                emails your firm the latest fingerprint, and each exam binder export carries the chain and its fingerprint. The
                chain supports the
                Rule 204-2(g) duty to protect electronic records from alteration; it does not replace keeping your own copies.
              </p>
              <p className="quiet" style={{ fontSize: 15.5 }}>
                Plumb stores the text of what you reviewed and its fingerprint. Keep the original file or screenshot of each
                advertisement as it was shown in your own records too.
              </p>
            </div>
            <div>
              <ChainLog interactive />
            </div>
          </div>
          <div className="call-cta" style={{ marginTop: 56 }}>
            <p>
              <b>Want to see it on your own marketing?</b> Book 15 minutes with the founder, or start with the free check.
            </p>
            <CallLink where="product" />
          </div>
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}
