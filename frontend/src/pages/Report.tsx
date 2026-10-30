import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, fmtDateTime, type Finding, type ScanResult, type Severity } from '../api';
import { Wordmark } from '../components/Mark';
import { DISCLAIMER, Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { usePricing } from '../components/Sections';
import { CONTACT_EMAIL, mailto } from '../contact';
import { plumbFor } from '../plumbFor';
import { track } from '../track';
import '../styles/convert.css';

const ORDER: Severity[] = ['high', 'medium', 'low'];
const GROUP_TITLE: Record<Severity, string> = {
  high: 'High · common deficiencies in the December 2025 alert',
  medium: 'Medium',
  low: 'Low · best practice',
};

/* The scanner guesses the firm name from the page title; menus and taglines sometimes leak in. */
const JUNK = /\b(close menu|open menu|menu|skip to (main )?content|toggle navigation|home page|homepage)\b/i;
export function displayName(guess: string | null | undefined, host: string): string {
  const g = (guess || '').replace(/\s+/g, ' ').trim();
  if (!g || g.length > 70 || JUNK.test(g)) return host;
  return g;
}

export function FindingCard({ f, withPlumb = false }: { f: Finding; withPlumb?: boolean }) {
  const keeps = withPlumb ? plumbFor(f.rule_id) : null;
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
      {keeps && (
        <p className="fix keeps">
          <span className="label">What Plumb keeps about it</span>
          {keeps}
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

function EmailReport({ id }: { id: string }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'unsent' | 'error'>('idle');
  const [problem, setProblem] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setState('busy');
    setProblem('');
    try {
      const res = await api.emailReport(id, email.trim());
      setState(res.sent === false ? 'unsent' : 'sent');
      track('report_emailed', { scan: id });
    } catch (err) {
      const e2 = err as ApiError;
      setState('error');
      setProblem(e2.status === 422 ? 'That email address does not look right.' : e2.detail);
    }
  };
  if (state === 'unsent')
    return (
      <p className="email-report-done" role="status">
        The email could not be sent just now. This report stays at its link, so copy the address bar, or write to{' '}
        {CONTACT_EMAIL} and we will send it.
      </p>
    );
  if (state === 'sent')
    return (
      <p className="email-report-done" role="status">
        Sent to {email}. If it is not there in a few minutes, check the spam folder or write to {CONTACT_EMAIL}.
      </p>
    );
  return (
    <form className="email-report" onSubmit={submit}>
      <label className="label" htmlFor="report-email">
        Email me this report
      </label>
      <div className="email-report-row">
        <input
          id="report-email"
          type="email"
          autoComplete="email"
          placeholder="you@yourfirm.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button className="button outline small" type="submit" disabled={state === 'busy'}>
          {state === 'busy' ? 'Sending' : 'Send the link'}
        </button>
      </div>
      <span className="note">One email with this report's link. No mailing list.</span>
      {problem && <p className="problem">{problem}</p>}
    </form>
  );
}

function NextStep({ r, id, host, attention }: { r: ScanResult; id: string; host: string; attention: number }) {
  const p = usePricing();
  const signup = `/signup?plan=founding&from=report&scan=${encodeURIComponent(id)}`;
  const reportLink = typeof window !== 'undefined' ? window.location.href : `/r/${id}`;
  const ask = mailto(`Question about the website check for ${host}`, `Report: ${reportLink}\n\n`);
  const cta = (name: string) => () => track('report_cta', { cta: name, scan: id, findings: r.findings.length });
  const crs = r.findings.find((f) => f.rule_id === 'RD-1');

  return (
    <div className="next-step no-print">
      <span className="eyebrow">{attention > 0 ? 'What to do next' : 'Your website, and the rest of the record'}</span>
      {attention > 0 ? (
        <>
          <h2>
            {attention} item{attention === 1 ? '' : 's'} an examiner would likely ask about.
          </h2>
          <ol className="steps">
            <li>
              <b>Fix the page.</b> Each item below says what to add and cites the rule.
              {crs
                ? crs.conditional
                  ? ' If you are SEC-registered, a Form CRS link in the footer is usually a ten-minute job for whoever edits your site.'
                  : ' A Form CRS link in the footer is usually a ten-minute job for whoever edits your site.'
                : ''}
            </li>
            <li>
              <b>Check again.</b> Run the check on {host} once the change is live, so you see it clear.
            </li>
            <li>
              <b>Keep the record.</b> An examiner asks to see that you reviewed the page, when, and what changed, not only
              the fixed page. That record is what Plumb keeps.
            </li>
          </ol>
        </>
      ) : (
        <>
          <h2>Nothing on the usual list. The record is the other half.</h2>
          <p className="quiet">
            These checks found none of the common website problems{r.findings.length ? ' beyond best practice' : ''}. That is not
            the same as compliant, and the website is only part of what an examiner asks a small adviser for. They also ask
            for the record behind it:
          </p>
          <ul className="steps plain">
            <li>a dated review of each piece of marketing, with the version you approved;</li>
            <li>the annual compliance review under Rule 206(4)-7, with evidence of what was done;</li>
            <li>your Reg S-P service provider list, with due diligence and breach notice terms.</li>
          </ul>
        </>
      )}
      <div className="actions" style={{ justifyContent: 'flex-start' }}>
        <Link className="button" to={signup} onClick={cta('signup')}>
          Keep the record in Plumb
        </Link>
        <Link className="button outline" to="/demo?from=report" onClick={cta('demo')}>
          See a sample record
        </Link>
      </div>
      <p className="note next-terms">
        ${p.founding_usd_per_year.toLocaleString('en-US')} a year for the first {p.founding_total ?? 50} firms, or $
        {p.monthly_usd} a month. Paid at signup, {p.guarantee_days} days money back, export everything any time.
      </p>
      <p className="ask">
        A question about a finding? Write to <a href={ask} onClick={cta('ask')}>{CONTACT_EMAIL}</a>, usually answered the same day.
        Anything about an account or a refund is handled by a person.
      </p>
    </div>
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
  const host = r?.url.replace(/^https?:\/\//, '').replace(/\/$/, '') ?? '';
  const attention = counts.high + counts.medium;

  useEffect(() => {
    if (finished && r)
      track('report_viewed', { scan: id, findings: r.findings.length, high: counts.high, medium: counts.medium, low: counts.low, crs: !!r.form_crs_link }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, id]);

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

          {!problem && !r && (
            /* Holds the report's shape while it loads, so nothing jumps when it arrives. */
            <div className="report-skeleton" aria-busy="true" role="status">
              <span className="eyebrow">Website check</span>
              <div className="sk sk-title" />
              <div className="sk sk-line" />
              <div className="sk sk-line" />
              <div className="sk sk-line short" />
              <div className="sk sk-box" />
              <div className="sk sk-box" />
              <span className="sr-only">Loading the report</span>
            </div>
          )}

          {r && (
            <>
              <span className="eyebrow">Website check · report</span>
              <h1 className="report-title">{displayName(r.firm_name_guess, host)}</h1>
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
                  <b className={r.form_crs_link || r.registration === 'state' ? '' : 'missing'}>
                    {r.form_crs_link ? (
                      <a href={r.form_crs_link} target="_blank" rel="noopener noreferrer">
                        found
                      </a>
                    ) : finished ? (
                      r.registration === 'state' ? (
                        'not needed (the site says state-registered)'
                      ) : r.registration === 'sec' ? (
                        'not found'
                      ) : (
                        'not found (needed only if SEC-registered)'
                      )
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
              {r.status === 'error' && (
                <>
                  <p className="problem">{r.error || 'The site could not be read.'}</p>
                  <p className="quiet">
                    Some sites block automated readers. <Link to={`/check?url=${encodeURIComponent(host)}`}>Try the check again</Link>,
                    or write to <a href={mailto(`Website check for ${host}`)}>{CONTACT_EMAIL}</a> and we will run it by hand.
                  </p>
                </>
              )}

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

                  <NextStep r={r} id={id} host={host} attention={attention} />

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
                          <FindingCard f={f} key={f.rule_id + i} withPlumb={s !== 'low'} />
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
                      <h3>
                        {attention > 0
                          ? 'Fixing it is half the job. Recording that you did is the other half.'
                          : 'A clean website is half the job. The record behind it is the other half.'}
                      </h3>
                      <p className="quiet">
                        Plumb keeps the review of each page, your decision and the date, in a log that proves it was not edited
                        later, plus the registers, the calendar and an exam binder you can export at any time.
                      </p>
                    </div>
                    <div className="actions" style={{ justifyContent: 'flex-start' }}>
                      <Link
                        className="button"
                        to={`/signup?plan=founding&from=report&scan=${encodeURIComponent(id)}`}
                        onClick={() => track('report_cta', { cta: 'signup_bottom', scan: id })}
                      >
                        Keep the record in Plumb
                      </Link>
                      <Link className="button outline" to="/security" onClick={() => track('report_cta', { cta: 'security', scan: id })}>
                        How your data is handled
                      </Link>
                      <button className="button link" type="button" onClick={() => { track('report_cta', { cta: 'print', scan: id }); window.print(); }}>
                        Print this report
                      </button>
                    </div>
                    <EmailReport id={id} />
                  </div>
                  <p className="src print-disclaimer">{DISCLAIMER}</p>
                  <p className="src print-only">Report link: {typeof window !== 'undefined' ? window.location.href : ''}</p>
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
