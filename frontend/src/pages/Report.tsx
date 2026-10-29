import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, fmtDateTime, type Finding, type ScanResult, type Severity } from '../api';
import { Wordmark } from '../components/Mark';
import { DISCLAIMER, Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';

const ORDER: Severity[] = ['high', 'medium', 'low'];
const GROUP_TITLE: Record<Severity, string> = {
  high: 'High · common deficiencies in the December 2025 alert',
  medium: 'Medium',
  low: 'Low · best practice',
};

export function FindingCard({ f }: { f: Finding }) {
  return (
    <article className={`finding ${f.severity}`}>
      <header>
        <span className={`sev ${f.severity}`}>{f.severity}</span>
        <span className="rule">{f.rule_id}</span>
        {f.source === 'llm' && (
          <span className="tag" title="Raised by the language-model pass, not by a deterministic rule">
            model-assisted
          </span>
        )}
      </header>
      <h3>{f.title}</h3>
      {f.excerpt && <blockquote>{f.excerpt}</blockquote>}
      <p className="fix">
        <span className="label">{f.fix ? 'What is wrong' : 'How to fix'}</span>
        {f.detail}
      </p>
      {f.fix && (
        <p className="fix">
          <span className="label">How to fix</span>
          {f.fix}
        </p>
      )}
      {f.llm_disputed && (
        <span className="disputed">
          Model check: possibly a false positive{f.llm_note ? `. ${f.llm_note}` : ''}. Kept so you can judge it.
        </span>
      )}
      <footer>
        <span>{f.citation}</span>
        {f.location && <span className="loc">{f.location.replace(/^https?:\/\//, '')}</span>}
      </footer>
    </article>
  );
}

export default function Report() {
  const { id = '' } = useParams();
  const [r, setR] = useState<ScanResult | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const d = await api.getScan(id);
        if (!alive) return;
        setR(d);
        const done = d.status ? d.status === 'done' || d.status === 'error' : !!d.scanned_at;
        if (!done) timer = setTimeout(load, 1500);
      } catch (e) {
        if (alive) setProblem((e as ApiError).status === 404 ? 'There is no report at this link.' : (e as ApiError).detail);
      }
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id]);

  const finished = r && (r.status ? r.status === 'done' : !!r.scanned_at);
  const counts = { high: 0, medium: 0, low: 0 } as Record<Severity, number>;
  r?.findings.forEach((f) => (counts[f.severity] = (counts[f.severity] ?? 0) + 1));
  const host = r?.url.replace(/^https?:\/\//, '').replace(/\/$/, '');

  return (
    <div className="site report-site">
      <Scaffold />
      <div className="no-print">
        <SiteHeader />
      </div>
      <section className="report marked">
        <div className="wrap narrow">
          <div className="print-only print-head">
            <Wordmark />
            <span>plumb · website check</span>
          </div>

          {problem && (
            <>
              <span className="eyebrow">Website check</span>
              <h1>Report not found.</h1>
              <p className="lede">{problem}</p>
              <Link className="button" to="/check">
                Run a new check
              </Link>
            </>
          )}

          {!problem && !r && <p className="note">Loading the report…</p>}

          {r && (
            <>
              <span className="eyebrow">Website check · report</span>
              <h1 className="report-title">{r.firm_name_guess || host}</h1>
              <ul className="ledger report-meta">
                <li>
                  Website <b>{host}</b>
                </li>
                <li>
                  Checked <b>{r.scanned_at ? fmtDateTime(r.scanned_at) : 'in progress'}</b>
                </li>
                <li>
                  Pages read <b>{r.pages.length}</b>
                </li>
                <li>
                  Form CRS link{' '}
                  <b className={r.form_crs_link ? '' : 'missing'}>
                    {r.form_crs_link ? (
                      <a href={r.form_crs_link} target="_blank" rel="noopener noreferrer">
                        found
                      </a>
                    ) : finished ? (
                      'not found'
                    ) : (
                      '…'
                    )}
                  </b>
                </li>
              </ul>

              <p className="report-disclaimer">
                Automated checks, not legal advice. No issues found does not mean compliant.
              </p>

              {!finished && r.status !== 'error' && (
                <p className="note" style={{ margin: '24px 0' }}>
                  <span className="spinner" /> &nbsp;Still reading the site. This page updates by itself.
                </p>
              )}
              {r.status === 'error' && <p className="problem">{r.error || 'The site could not be read.'}</p>}

              {finished && (
                <>
                  <div className="tally">
                    {ORDER.map((s) => (
                      <div key={s} className={`tally-cell ${s}`}>
                        <span className="n">{counts[s]}</span>
                        <span className="label">{s}</span>
                      </div>
                    ))}
                  </div>

                  {r.findings.length === 0 && (
                    <div className="frame" style={{ marginTop: 32 }}>
                      <div className="sheet">
                        <h3 style={{ marginTop: 0 }}>No issues found by these checks.</h3>
                        <p className="quiet" style={{ marginBottom: 0 }}>
                          That is not the same as compliant. The checks read {r.pages.length} pages and look for the common
                          problems in the December 2025 alert; they do not review everything an examiner might.
                        </p>
                      </div>
                    </div>
                  )}

                  {ORDER.filter((s) => counts[s] > 0).map((s) => (
                    <div className="finding-group" key={s}>
                      <h2 className="group-title">
                        {GROUP_TITLE[s]} <span>{counts[s]}</span>
                      </h2>
                      {r.findings
                        .filter((f) => f.severity === s)
                        .map((f, i) => (
                          <FindingCard f={f} key={f.rule_id + i} />
                        ))}
                    </div>
                  ))}

                  <details className="pages-read">
                    <summary>Pages read ({r.pages.length})</summary>
                    <ul>
                      {r.pages.map((p) => (
                        <li key={p.url}>
                          <span>{p.url.replace(/^https?:\/\//, '')}</span>
                          <span className="quiet">{p.title}</span>
                        </li>
                      ))}
                    </ul>
                  </details>

                  <div className="report-cta no-print">
                    <div>
                      <span className="eyebrow">Keep the record</span>
                      <h3>Fixing it is half the job. Recording that you did is the other half.</h3>
                      <p className="quiet">
                        Plumb keeps the review of each page, your decision and the date, in a log that proves it was not
                        edited later. Founding firms pay $1,990 a year, with 30 days money back.
                      </p>
                    </div>
                    <div className="actions" style={{ justifyContent: 'flex-start' }}>
                      <Link className="button" to="/signup">
                        Create an account
                      </Link>
                      <Link className="button outline" to="/pricing">
                        See pricing
                      </Link>
                      <button className="button link" type="button" onClick={() => window.print()}>
                        Print this report
                      </button>
                    </div>
                  </div>
                  <p className="src print-disclaimer">{DISCLAIMER}</p>
                  <p className="src print-only">Report link: {location.href}</p>
                </>
              )}
            </>
          )}
        </div>
      </section>
      <div className="no-print">
        <SiteFooter />
      </div>
    </div>
  );
}
