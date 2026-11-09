/* /linkedin-post-compliance-check: what the SEC Marketing Rule means for a LinkedIn post, with the
   free paste check embedded (the same PasteCheck as /check?mode=text, "Fix my post" included).
   Prerendered like the guides, so everything here renders the same on the server and in the
   browser. Facts, FAQ and sources live in src/socialCheck.ts (shared with seo.ts and llms.txt). */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CallLink } from '../components/CallCta';
import { PasteCheck } from '../components/PasteCheck';
import { DISCLAIMER, Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { longDate } from '../guides';
import { BOOKS, EXAMPLE_FIXED, EXAMPLE_POST, FAQ_URL, FR, RA2024, RA2025, RULE, SOCIAL_CHECK as S } from '../socialCheck';
import { track } from '../track';
import '../styles/check.css';
import '../styles/convert.css';

const FINDINGS: [problem: string, rule: string, fix: string][] = [
  [
    'Performance without 1, 5 and 10-year periods',
    '(d)(1), (d)(2), (a)(2)',
    'One year of returns, with no net-of-fees label, and "beating the S&P 500" with nothing to back it. Either show net 1, 5 and 10-year returns through the last year-end with equal prominence and keep the proof, or take the figure out.',
  ],
  [
    'Award or rating shown without the required disclosures',
    '(c)(2)',
    'The post names who gave the award but not the date it was given, the period it was based on, or whether a fee was paid to be considered for it or to use it.',
  ],
  [
    'Testimonial without the required disclosures',
    '(b)(1)',
    '"My client Dana" states client status, but the post does not say whether Dana was given anything for the note or whether there are material conflicts.',
  ],
  [
    '"As seen in" media claim to substantiate',
    '(a)(1) to (3)',
    'A media mention implies independent recognition. Keep the segment on file and say if the appearance was paid, or drop the line.',
  ],
];

export default function SocialCheck() {
  useEffect(() => track('legal_view', { where: 'linkedin-post-check' }, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
        <article className="marked guide">
          <div className="wrap narrow">
            <nav className="crumbs" aria-label="Breadcrumb">
              <Link to="/">Plumb</Link> / <Link to="/check">Free check</Link>
            </nav>
            <span className="eyebrow">Free check for social posts</span>
            <h1>{S.title}</h1>
            <p className="guide-dates">
              Updated <time dateTime={S.updated}>{longDate(S.updated)}</time> · By Plumb · General information, not legal advice
            </p>
            <div className="answer">
              <span className="eyebrow">Short answer</span>
              <p>{S.answer}</p>
            </div>

            <div className="prose">
              <h2 id="check">Check a post before you publish it</h2>
              <p>
                Paste the text of a LinkedIn post (or an Instagram or Facebook caption, a client shout-out you want to repost,
                a newsletter paragraph). The check reads it against the paragraphs of the rule below and returns each item
                with the rule it comes from, then a suggested corrected version you can edit: "Fix my post".
              </p>
            </div>
            <div className="frame">
              <div className="sheet check-form">
                <PasteCheck />
              </div>
            </div>
            <p className="src">
              Rule checks only, no AI, nothing stored. It can miss things and can flag things that are fine; a post with nothing
              flagged is not an approved post. Prefer a full page? Use the <Link to="/check?mode=text">paste check on /check</Link>,
              or <Link to="/check">check your whole website</Link>.
            </p>

            <div className="prose">
              <h2>When is a LinkedIn post an advertisement?</h2>
              <p>
                The SEC Marketing Rule, <a href={RULE}>Rule 206(4)-1</a>, applies to advisers registered (or required to be
                registered) with the SEC. Under paragraph (e)(1), an advertisement is any communication to more than one person
                that offers your advisory services, plus any testimonial or endorsement you pay for. A post that promotes your
                firm, its results, an award or what a client said is almost always one. A purely educational post that offers
                no services may not be, but that turns on the facts.
              </p>
              <p>
                For a one-person firm, your personal profile is where the firm is marketed, so treat it like a company page.
                The adopting release says posts by employees on their own accounts are judged on the adviser's supervision: a
                firm with policies that keep personal accounts out of its marketing generally would not be treated as
                marketing through them (<a href={FR}>86 FR 13029 to 13030</a>).
              </p>

              <h2>Comments, likes, reposts and recommendations</h2>
              <p>
                Content other people write becomes yours when you adopt it or get entangled in it (
                <a href={FR}>86 FR 13028 to 13029</a>). According to the release:
              </p>
              <ul>
                <li>
                  Merely allowing people to like, share or "endorse" on a platform does not bring the rule in. LinkedIn skill
                  endorsements fall here.
                </li>
                <li>
                  Letting anyone comment, without editing, does not make the comments yours. Deleting negative comments,
                  pinning or prioritizing positive ones, or helping write them does. Removing spam or profanity under a
                  neutral, pre-existing policy does not.
                </li>
                <li>
                  Reposting a client's praise, or asking for a recommendation and choosing to show it on your profile, are
                  affirmative steps. In our reading, each is then a testimonial (from a client) or an endorsement (from anyone
                  else) and needs the disclosures below.
                </li>
              </ul>

              <h2>What each part of the rule asks of a post</h2>
              <h3>Client shout-outs and recommendations: paragraph (b)</h3>
              <p>
                At the time of the post, state clearly and prominently whether the person is a current client, whether they
                were given anything (cash, a gift card, a fee discount), and a brief statement of any material conflict.{' '}
                <a href={RULE}>(b)(1)</a> applies whether or not they were paid. The adopting release says they should "appear close to
                the associated statement such that the statement and disclosures are read at the same time, rather than
                referring the reader somewhere else" (<a href={FR}>86 FR 13047</a>), so not behind a link. The <a href={RA2025}>December 2025 risk alert</a> found missing disclosures were
                the most common failure, and cites disclosures behind links and in smaller type. If anyone is paid more than
                $1,000 in 12 months for testimonials or endorsements, a written agreement is required too. More in{' '}
                <Link to="/guides/testimonials-endorsements-risk-alert-2025">what the risk alert found</Link>.
              </p>
              <h3>"Named a top advisor": paragraph (c)</h3>
              <p>
                A third-party rating or award must show the date it was given and the period it was based on, who created it,
                and whether you paid anything to be considered for it or to use it (<a href={RULE}>(c)(2)</a>), and you need a
                reasonable basis to believe any survey behind it was fair ((c)(1)). The same release passage on hyperlinks
                applies (<a href={FR}>86 FR 13066</a>). See{' '}
                <Link to="/guides/five-star-wealth-manager-award-disclosure">how to disclose an award</Link>.
              </p>
              <h3>Returns: paragraph (d)</h3>
              <p>
                Portfolio results need 1, 5 and 10-year periods (or the life of a younger portfolio), each equally prominent
                and ending no earlier than the latest calendar year-end ((d)(2)), and gross figures only alongside net ((d)(1)).
                The <a href={FAQ_URL}>staff FAQ</a> allows interim figures for a reasonable period after year-end, generally
                not more than a month. Model, backtested and target returns are hypothetical performance, which the release
                says generally cannot go in advertisements for a mass audience (<a href={FR}>86 FR 13083</a>). Comparisons such
                as "beat the market" must be fair, balanced and provable ((a)(2), (a)(6)). On a social post, leaving
                performance out is often the simpler choice.
              </p>
              <h3>"As seen in" and "as featured on": paragraph (a)</h3>
              <p>
                A media mention is not a rating, but it is a statement of fact you must be able to substantiate on demand ((a)(2))
                and must not mislead ((a)(1), (a)(3)). The <a href={RA2024}>April 2024 risk alert</a> cites "as seen on" claims
                where the appearance was a paid placement. Keep the article or segment on file and say if it was paid.
              </p>

              <h2>A worked example (fictional)</h2>
              <p>
                A made-up owner of a made-up two-person firm drafts this LinkedIn post. The client, award, newspaper and radio
                station are invented.
              </p>
            </div>
            <div className="fix-post">
              <div className="fix-post-head">
                <h3>The draft</h3>
              </div>
              <pre className="fix-post-text" tabIndex={0}>
                {EXAMPLE_POST}
              </pre>
            </div>
            <div className="prose" style={{ marginTop: 24 }}>
              <p>Pasted into the check above, it comes back with four items:</p>
              <ul className="example-findings">
                {FINDINGS.map(([problem, rule, fix]) => (
                  <li key={problem}>
                    <strong>{problem}</strong>. Rule 206(4)-1{rule}. {fix}
                  </li>
                ))}
              </ul>
              <p>
                "Fix my post" then offers a version with every gap marked in [brackets]. The owner fills them in from the
                award notice and a note on file from the client, drops the return and the radio line, and the CCO approves
                this:
              </p>
            </div>
            <div className="fix-post">
              <div className="fix-post-head">
                <h3>The version that goes out</h3>
              </div>
              <pre className="fix-post-text" tabIndex={0}>
                {EXAMPLE_FIXED}
              </pre>
            </div>
            <div className="prose" style={{ marginTop: 24 }}>
              <p>
                Run again, the check flags nothing. That means these rules found no gap, not that the post is compliant or that
                an examiner will agree: every statement still has to be true, and the CCO decides. What an examiner asks for
                is the record: a copy of the post as published, the disclosures, the award notice and your decision, kept five
                years under <a href={BOOKS}>Rule 204-2</a> ((a)(11), (a)(15), (e)(3)). The{' '}
                <a href={RA2024}>April 2024 risk alert</a> cites advisers who did not keep their social media posts.
              </p>

              <h2>Instagram and Facebook</h2>
              <p>
                The same rule applies to any platform. Instagram and Facebook captions get the same treatment, Stories that
                disappear after a day are still advertisements you must keep a copy of, and a disclosure only in your bio is
                no better than one behind a link. Paid influencers and creators promoting the firm are promoters under
                paragraph (b), which the December 2025 risk alert singles out.
              </p>
            </div>

            <div className="guide-block">
              <h2>Questions</h2>
              <div className="prose qa">
                {S.faq.map((f) => (
                  <div key={f.q}>
                    <h3>{f.q}</h3>
                    <p>{f.a}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="next-step" style={{ marginTop: 48 }}>
              <span className="eyebrow">Keeping the record</span>
              <h2>Plumb keeps the decision, not just the check.</h2>
              <p className="quiet">
                In Plumb, this check is the first step of a marketing review: the CCO approves, changes or rejects the post,
                and the exact text, the decision and the date go into a record that shows any later edit. Promoters, awards
                and their disclosures sit in one register, and the exam binder exports it all.
              </p>
              <div className="actions" style={{ justifyContent: 'flex-start' }}>
                <Link className="button" to="/demo" onClick={() => track('report_cta', { cta: 'linkedin_demo' })}>
                  See a sample record
                </Link>
                <CallLink where="linkedin-post-check" />
                <Link className="button link" to="/pricing" onClick={() => track('report_cta', { cta: 'linkedin_pricing' })}>
                  Pricing
                </Link>
              </div>
            </div>

            <div className="guide-block">
              <h2>Sources</h2>
              <ol className="sources">
                {S.sources.map((s) => (
                  <li key={s.url + s.label}>
                    <a href={s.url} rel="noopener">
                      {s.label}
                    </a>
                    <span className="u">{s.url.replace(/^https?:\/\//, '')}</span>
                  </li>
                ))}
              </ol>
              <p className="src">
                Sources checked {longDate(S.updated)}. Rules and staff guidance change; read the source before relying on any
                summary, including this one. This page is about the SEC rule for investment advisers; broker-dealer
                communications fall under FINRA's rules instead.
              </p>
            </div>

            <p className="disclaimer guide-disclaimer">{DISCLAIMER} This page is general information, not legal advice.</p>

            <div className="guide-block">
              <h2>Related guides</h2>
              <ul className="related">
                <li>
                  <Link to="/guides/marketing-rule-checklist">SEC Marketing Rule checklist for small RIAs</Link>
                </li>
                <li>
                  <Link to="/guides/testimonials-endorsements-risk-alert-2025">Testimonials and endorsements: the December 2025 risk alert</Link>
                </li>
                <li>
                  <Link to="/guides/five-star-wealth-manager-award-disclosure">How to disclose an award</Link>
                </li>
                <li>
                  <Link to="/guides/marketing-books-and-records">Marketing books and records</Link>
                </li>
              </ul>
            </div>
          </div>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
