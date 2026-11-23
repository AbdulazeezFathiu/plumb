/* /guides and /guides/:slug. Prerendered to static HTML at build time, so
   everything here must render the same on the server and in the browser
   (no Date.now, no window, no data fetched before first paint). */
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { GUIDES, guideBySlug, longDate } from '../guides';
import { DISCLAIMER, Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { InlineCheck } from './Landing';
import { NotFound } from './NotFound';
import { track } from '../track';
import type { GuideMeta } from '../guides/types';

export function GuidesIndex() {
  useEffect(() => track('guide_view', { where: 'guides' }, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">Guides</span>
          <h1>Compliance answers for the small adviser.</h1>
          <p className="lede">
            Plain answers to the questions owners of one to five person investment advisers ask most, each dated and linked to
            the SEC rule text, FAQ or risk alert it relies on. General information, not legal advice.
          </p>
          <ol className="guide-list">
            {GUIDES.map((g) => (
              <li key={g.meta.slug}>
                <Link to={`/guides/${g.meta.slug}`}>
                  <span className="t">{g.meta.title}</span>
                  <span className="d">{g.meta.description}</span>
                  <span className="when">Updated {longDate(g.meta.updated)}</span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="note" style={{ marginTop: 16 }}>
            Posting on LinkedIn? <Link to="/linkedin-post-compliance-check">LinkedIn post compliance check for financial advisers</Link>:
            what the rule asks of a post, with the free paste check and a worked example.
          </p>
        </div>
      </section>
      <GuideCta />
      </main>
      <SiteFooter />
    </div>
  );
}

function GuideCta({ kind = 'site', slug }: { kind?: GuideMeta['cta']; slug?: string }) {
  const where = slug ? `guide:${slug}` : 'guides';
  if (kind === 'checklist') {
    return (
      <section className="grey marked guide-cta">
        <div className="wrap narrow">
          <span className="eyebrow">Free checklist</span>
          <h2>What examiners ask new RIAs for, in one checklist.</h2>
          <p className="lede" style={{ marginBottom: 26 }}>
            The documents a first SEC exam request list usually covers, grouped the way you will gather them, each linked to the
            rule it comes from. Print it or download the PDF. No email or account needed.
          </p>
          <div className="actions" style={{ justifyContent: 'flex-start' }}>
            <Link className="button" to="/new-ria-checklist" onClick={() => track('report_cta', { cta: 'guide_checklist', where })}>
              Get the free checklist
            </Link>
          </div>
          <p className="note" style={{ marginTop: 14 }}>
            General information, not legal advice. <Link to="/pricing">Plumb pricing</Link>: $249 a month, or $1,990 a year for the
            first 20 firms until 31 January 2027.
          </p>
        </div>
      </section>
    );
  }
  if (kind === 'paste') {
    return (
      <section className="grey marked guide-cta">
        <div className="wrap narrow">
          <span className="eyebrow">Free post check</span>
          <h2>Paste a post before it goes out.</h2>
          <p className="lede" style={{ marginBottom: 26 }}>
            Paste a LinkedIn post, newsletter paragraph or ad and Plumb flags testimonials, ratings, performance figures and
            guarantee language against the SEC Marketing Rule, with the rule each point comes from. No account needed.
          </p>
          <div className="actions" style={{ justifyContent: 'flex-start' }}>
            <Link className="button" to="/check?mode=text" onClick={() => track('report_cta', { cta: 'guide_paste', where })}>
              Check a post free
            </Link>
          </div>
          <p className="note" style={{ marginTop: 14 }}>
            Automated checks, not legal advice. <Link to="/pricing">Plumb pricing</Link>: $249 a month, or $1,990 a year for the
            first 20 firms until 31 January 2027.
          </p>
        </div>
      </section>
    );
  }
  return (
    <section className="grey marked guide-cta">
      <div className="wrap narrow">
        <span className="eyebrow">Free website check</span>
        <h2>See what an examiner sees on your site.</h2>
        <p className="lede" style={{ marginBottom: 26 }}>
          Plumb reads up to eight pages of your website and reports testimonials, third-party ratings, performance figures and
          Form CRS links against the SEC Marketing Rule, with the rule or risk alert each point comes from. No account needed.
        </p>
        <InlineCheck />
        <p className="note" style={{ marginTop: 14 }}>
          Automated checks, not legal advice. <Link to="/pricing">Plumb pricing</Link>: $249 a month, or $1,990 a year for the first
          20 firms until 31 January 2027.
        </p>
      </div>
    </section>
  );
}

export function GuidePage() {
  const { slug = '' } = useParams();
  const g = guideBySlug(slug);
  useEffect(() => {
    if (g) track('guide_view', { where: `guide:${slug}` }, true);
  }, [g, slug]);
  if (!g) return <NotFound />;
  const { meta, Body } = g;
  const related = (meta.related ?? []).map(guideBySlug).filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <article className="marked guide">
        <div className="wrap narrow">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Plumb</Link> / <Link to="/guides">Guides</Link>
          </nav>
          <h1>{meta.title}</h1>
          <p className="guide-dates">
            Published <time dateTime={meta.published}>{longDate(meta.published)}</time>
            {meta.updated !== meta.published && (
              <>
                {' '}
                · Updated <time dateTime={meta.updated}>{longDate(meta.updated)}</time>
              </>
            )}{' '}
            · By Plumb
          </p>
          <div className="answer">
            <span className="eyebrow">Short answer</span>
            <p>{meta.answer}</p>
          </div>
          <div className="prose">
            <Body />
          </div>

          {meta.faq && meta.faq.length > 0 && (
            <div className="guide-block">
              <h2>Questions</h2>
              <div className="prose qa">
                {meta.faq.map((f) => (
                  <div key={f.q}>
                    <h3>{f.q}</h3>
                    <p>{f.a}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {meta.sources.length > 0 && (
          <div className="guide-block">
            <h2>Sources</h2>
            <ol className="sources">
              {meta.sources.map((s) => (
                <li key={s.url + s.label}>
                  <a href={s.url} rel="noopener">
                    {s.label}
                  </a>
                  <span className="u">{s.url.replace(/^https?:\/\//, '')}</span>
                </li>
              ))}
            </ol>
            <p className="src">
              Sources checked {longDate(meta.updated)}. Rules and staff guidance change; read the source before relying on any
              summary, including this one.
            </p>
          </div>
          )}

          <p className="disclaimer guide-disclaimer">{DISCLAIMER} This page is general information, not legal advice.</p>

          {related.length > 0 && (
            <div className="guide-block">
              <h2>Related guides</h2>
              <ul className="related">
                {related.map((r) => (
                  <li key={r.meta.slug}>
                    <Link to={`/guides/${r.meta.slug}`}>{r.meta.title}</Link>
                  </li>
                ))}
                <li>
                  <Link to="/guides">All guides</Link>
                </li>
              </ul>
            </div>
          )}
        </div>
      </article>
      <GuideCta kind={meta.cta} slug={meta.slug} />
      </main>
      <SiteFooter />
    </div>
  );
}
