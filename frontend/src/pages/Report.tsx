import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, fmtDateTime, groupFindings, type Finding, type ScanCoverage, type ScanResult, type Severity } from '../api';
import { CallLink } from '../components/CallCta';
import { PasteCheck } from '../components/PasteCheck';
import { countItems, ItemCard } from '../components/ScanItems';
import { Wordmark } from '../components/Mark';
import { DISCLAIMER, Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { longDay, SHOW_PLACES_FROM, usePricing } from '../components/Sections';
import { CONTACT_EMAIL, mailto } from '../contact';
import { UPGRADE_SHORT } from '../offer';
import { plumbFor } from '../plumbFor';
import { track } from '../track';
import '../styles/convert.css';

const ORDER: Severity[] = ['high', 'medium', 'low'];
const GROUP_TITLE: Record<Severity, string> = {
  high: 'High · what an examiner is most likely to ask about',
  medium: 'Medium',
  low: 'Low · best practice',
};

/* The scanner guesses the firm name from the page title; menus and taglines sometimes leak in. */
const JUNK = /\b(close menu|open menu|menu|skip to (main )?content|toggle navigation|home page|homepage|icon|facebook|instagram|linkedin)\b/i;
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
        <span className="rule" title="Plumb's own check number, not SEC numbering">Plumb check {f.rule_id}</span>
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

/* What a first exam usually asks a small adviser for beyond the website. General information. */
const EXAM_ASKS: { what: string; detail: string; cite: string; plumb?: boolean }[] = [
  { what: 'Marketing review records.', detail: 'Each advertisement, who reviewed it, when, and the version approved.', cite: 'Rule 206(4)-1, Rule 204-2(a)(11)', plumb: true },
  { what: 'Testimonial, endorsement and rating files.', detail: 'Disclosures, promoter agreements and the date, period and provider of each rating.', cite: 'Rule 206(4)-1(b), (c)', plumb: true },
  { what: 'Written compliance policies and procedures,', detail: 'and evidence of the annual review of them.', cite: 'Rule 206(4)-7' },
  { what: 'Code of ethics,', detail: 'with personal holdings and transaction reports from access persons.', cite: 'Rule 204A-1' },
  { what: 'Form ADV and Form CRS,', detail: 'current, filed on time and delivered to clients.', cite: 'Rules 204-1, 204-3, 204-5' },
  { what: 'Reg S-P program,', detail: 'including incident response and the list of service providers with due diligence and 72-hour breach notice.', cite: 'Regulation S-P, as amended 2024', plumb: true },
  { what: 'Compliance calendar,', detail: 'showing filings and reviews done on time.', cite: 'Rules 204-1, 206(4)-7', plumb: true },
  { what: 'Books and records,', detail: 'kept for the required period and produced promptly.', cite: 'Rule 204-2', plumb: true },
];

/* The same idea for a state-registered firm: the state securities regulator examines it, under state
   rules (many based on NASAA model rules). General information; each state differs. */
const EXAM_ASKS_STATE: { what: string; detail: string; cite: string; plumb?: boolean }[] = [
  { what: 'Advertising review records.', detail: 'Each advertisement, who reviewed it, when, and the version used.', cite: "Your state's advertising and books-and-records rules (often based on NASAA model rules)", plumb: true },
  { what: 'Testimonial, endorsement and rating files.', detail: 'With the disclosures your state requires.', cite: 'State advertising rules', plumb: true },
  { what: 'Written policies and procedures,', detail: 'and evidence that you follow and review them.', cite: 'State rules; NASAA model rules' },
  { what: 'Code of ethics and personal trading records,', detail: 'where your state requires them.', cite: 'State rules' },
  { what: 'Form ADV Parts 1 and 2,', detail: 'current, filed on time through IARD and delivered to clients. Form CRS is for SEC-registered firms and usually does not apply.', cite: 'State rules; IARD' },
  { what: 'Privacy and safeguarding of client information,', detail: 'including the vendors that hold it.', cite: 'FTC Safeguards Rule and state privacy rules (Reg S-P covers SEC-registered firms)', plumb: true },
  { what: 'Compliance calendar,', detail: 'showing filings, renewals and continuing education done on time.', cite: 'State rules; IARD renewal; IAR CE', plumb: true },
  { what: 'Books and records,', detail: 'kept for the period your state requires and produced promptly.', cite: 'State books-and-records rules', plumb: true },
];

const COVERAGE_TEXT: Record<string, string> = {
  javascript: 'The site builds its pages with JavaScript in the browser, so the checker received almost no text from them.',
  thin: 'The pages we reached had very little readable text.',
  one_page: 'We could read only one short page.',
  pages_failed: 'Most of the pages we tried did not load for the checker.',
  blocked: 'The site blocked the checker.',
  robots: "The site's robots.txt asks automated tools not to read it, so the checker did not.",
  unreadable: 'No page on the site could be read.',
};

/* Registration: what the SEC roster or the site settles, said plainly with where it came from. */
function registrationLine(r: ScanResult): { text: string; link?: string; missing?: boolean } {
  const crd = r.registration_crd;
  const sec = crd ? `https://adviserinfo.sec.gov/firm/summary/${encodeURIComponent(crd)}` : undefined;
  if (r.registration === 'sec') {
    if (r.registration_source === 'roster' || r.registration_source === 'roster_crd')
      return { text: `SEC-registered (SEC adviser roster${crd ? `, CRD ${crd}` : ''})`, link: sec };
    if (r.registration_source === 'crs_filing') return { text: 'SEC-registered (Form CRS filed with the SEC)', link: sec };
    if (r.registration_source === 'declared') return { text: 'SEC-registered (as you said)' };
    return { text: 'SEC-registered (the site says so)', link: sec };
  }
  if (r.registration === 'state')
    return { text: r.registration_source === 'declared' ? 'state-registered (as you said)' : 'state-registered (the site says so)', link: sec };
  if (crd && r.crd_on_sec_roster === false)
    return { text: `not on the SEC roster (CRD ${crd}): likely state-registered`, link: sec };
  return { text: 'not confirmed: the address is not on the SEC roster and the site does not say', missing: true };
}

function CoverageNotice({ cov, host }: { cov: ScanCoverage; host: string }) {
  return (
    <div className="coverage" role="alert">
      <h2>We could not read enough of {host} to judge it.</h2>
      <p>
        {COVERAGE_TEXT[cov.reason ?? ''] ?? 'The checker could not read most of the site.'} So this is not a clean result: the
        checks could not see most of your marketing. Read {cov.pages_ok} page{cov.pages_ok === 1 ? '' : 's'}
        {cov.pages_failed ? `, ${cov.pages_failed} failed` : ''}.
      </p>
      <p>
        Paste the text of your home page, about page or a social post below and the same checks run on it. Or write to{' '}
        <a href={mailto(`Website check for ${host}`)}>{CONTACT_EMAIL}</a> and we will check the site by hand.
      </p>
      <PasteCheck initialChannel="website" />
    </div>
  );
}

function NextStep({ r, id, host, attention, limited }: { r: ScanResult; id: string; host: string; attention: number; limited: boolean }) {
  const p = usePricing();
  const signup = `/signup?plan=monthly&from=report&scan=${encodeURIComponent(id)}`;
  const signupFounding = `/signup?plan=founding&from=report&scan=${encodeURIComponent(id)}`;
  const total = p.founding_total ?? 20;
  const left = p.founding_remaining;
  const closes = longDay(p.founding_closes);
  const foundingOpen = p.founding_open !== false && left !== 0;
  const reportLink = typeof window !== 'undefined' ? window.location.href : `/r/${id}`;
  const ask = mailto(`Question about the website check for ${host}`, `Report: ${reportLink}\n\n`);
  const cta = (name: string) => () => track('report_cta', { cta: name, scan: id, findings: (r.items ?? groupFindings(r.findings)).length });
  const crs = r.findings.find((f) => f.rule_id === 'RD-1');
  const state = r.registration === 'state';
  const asks = state ? EXAM_ASKS_STATE : EXAM_ASKS;
  const nItems = (r.items ?? groupFindings(r.findings)).length;

  return (
    <div className="next-step no-print">
      <span className="eyebrow">{attention > 0 ? 'What to do next' : 'Your website, and the rest of the record'}</span>
      {limited && attention === 0 ? (
        <>
          <h2>Your website is one part. Here is what an examiner will ask for beyond it.</h2>
          <ul className="exam-list">
            {asks.map((x) => (
              <li key={x.what}>
                <span className="box" aria-hidden="true" />
                <span>
                  <b>{x.what}</b> {x.detail} <span className="cite">{x.cite}</span>
                  {x.plumb && <span className="kept">Plumb keeps this</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : attention > 0 ? (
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
              the fixed page. That record is what Plumb keeps: the review of {host} before and after the fix, dated and
              fingerprinted.
            </li>
          </ol>
        </>
      ) : (
        <>
          <h2>
            {nItems === 0
              ? `Nothing flagged on the pages we read. Here is what ${state ? 'a state examiner' : 'an examiner'} will still ask for.`
              : `Nothing serious on the public checks. Here is what ${state ? 'a state examiner' : 'an examiner'} will still ask for.`}
          </h2>
          <p className="quiet">
            These checks found {nItems === 0 ? 'none of the common website problems' : 'only best-practice notes'}{' '}
            on the pages they read. That is not the same as compliant, and the website is the part an examiner sees first, not
            the part they spend the exam on. In a first exam they usually ask for documents and records like these:
          </p>
          <ul className="exam-list">
            {asks.map((x) => (
              <li key={x.what}>
                <span className="box" aria-hidden="true" />
                <span>
                  <b>{x.what}</b> {x.detail} <span className="cite">{x.cite}</span>
                  {x.plumb && <span className="kept">Plumb keeps this</span>}
                </span>
              </li>
            ))}
          </ul>
          {state && (
            <p className="quiet">
              Your firm looks state-registered, so the SEC-only items (Form CRS, the federal Marketing Rule and Reg S-P texts) are
              left out. Check your own state's rules, or ask your compliance consultant.
            </p>
          )}
          <p className="quiet">
            The full list, printable, with sources: <Link to="/new-ria-checklist" onClick={cta('checklist')}>what examiners ask new RIAs for</Link>.
            Not sure where your firm stands on any of these?{' '}
            <CallLink where="report-clean" className="inline-link" onClick={cta('call')}>Book a 15-minute call</CallLink> and walk through it with the founder.
          </p>
        </>
      )}
      <div className="actions" style={{ justifyContent: 'flex-start' }}>
        <Link className="button" to={signup} onClick={cta('signup')}>
          Start monthly, ${p.monthly_usd}/mo, cancel anytime
        </Link>
        <CallLink where="report-results" className="button outline" onClick={cta('call')}>
          Book 15 minutes to go over your results
        </CallLink>
      </div>
      {foundingOpen && (
        <p className="founding-deadline next-founding">
          <b>
            Founding offer: ${p.founding_usd_per_year.toLocaleString('en-US')} a year, price locked while you stay, setup with us in
            week one.
          </b>{' '}
          First {total} firms{closes ? `, until ${closes}` : ''}
          {left > 0 && total - left >= SHOW_PLACES_FROM ? `, ${left} of ${total} places left` : ''}.{' '}
          <Link to={signupFounding} onClick={cta('founding')} className="inline-link">
            Take a founding place
          </Link>
        </p>
      )}
      <p className="note next-terms">
        {p.guarantee_days}-day money back on your first payment, on both plans. {foundingOpen ? UPGRADE_SHORT : ''}{' '}
        <Link to="/pricing" onClick={cta('pricing')}>
          Compare the plans
        </Link>
        .
      </p>
      <p className="note">
        Next:{' '}
        <Link to="/check?mode=text" onClick={cta('social')}>
          check a social post
        </Link>{' '}
        ·{' '}
        <Link to="/demo?from=report" onClick={cta('demo')}>
          see a sample record
        </Link>{' '}
        ·{' '}
        <a href="/sample-binder.pdf" target="_blank" rel="noopener" onClick={cta('binder')}>
          see a sample exam binder
        </a>
      </p>
      <p className="ask">
        A question about a finding? Write to <a href={ask} onClick={cta('ask')}>{CONTACT_EMAIL}</a>, usually answered the same day.
        Anything about an account or a refund is handled by a person. Or{' '}
        <CallLink where="report" className="inline-link" onClick={cta('call')}>book a 15-minute call</CallLink>.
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
  const items = r ? r.items ?? groupFindings(r.findings) : [];
  const counts = countItems(items);
  const cov = r?.coverage;
  const limited = !!(finished && cov && cov.level !== 'ok');
  const host = r?.url.replace(/^https?:\/\//, '').replace(/\/$/, '') ?? '';
  const attention = counts.high + counts.medium;

  useEffect(() => {
    if (finished && r)
      track('report_viewed', { scan: id, findings: items.length, high: counts.high, medium: counts.medium, low: counts.low, crs: !!r.form_crs_link }, true);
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
                  Pages read <b className={limited ? 'missing' : ''}>{cov ? cov.pages_ok : r.pages.length}{limited ? ' (not enough to judge)' : ''}</b>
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
                        r.registration_source === 'declared' ? 'not needed (you said state-registered)' : 'not needed (the site says state-registered)'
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

              {finished && (() => {
                const reg = registrationLine(r);
                return (
                  <p className="report-reg">
                    Registration{' '}
                    <b className={reg.missing ? 'unsettled' : ''}>{reg.text}</b>
                    {reg.link && (
                      <>
                        {' · '}
                        <a href={reg.link} target="_blank" rel="noopener noreferrer">
                          SEC record
                        </a>
                      </>
                    )}
                  </p>
                );
              })()}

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

              {finished && limited && cov && <CoverageNotice cov={cov} host={host} />}

              {finished && (
                <>
                  {limited && items.length > 0 && (
                    <p className="quiet">From the little we could read, these items:</p>
                  )}
                  <div className="tally">
                    {ORDER.map((s) => (
                      <div key={s} className={`tally-cell ${s}`}>
                        <span className="n">{counts[s]}</span>
                        <span className="label">{s}</span>
                      </div>
                    ))}
                  </div>

                  <NextStep r={r} id={id} host={host} attention={attention} limited={limited} />

                  {ORDER.filter((s) => counts[s] > 0).map((s) => (
                    <div className="finding-group" key={s}>
                      <h2 className="group-title">
                        {GROUP_TITLE[s]} <span>{counts[s]}</span>
                      </h2>
                      {items
                        .filter((it) => it.severity === s)
                        .map((it, i) => (
                          <ItemCard it={it} key={it.rule_ids.join('-') + i} withPlumb={s !== 'low'} />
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
                        Plumb keeps the review of each page and post, your decision and the date, in a log that shows if anything
                        was edited later, plus the registers, the calendar and an exam binder you can export at any time.
                      </p>
                    </div>
                    <div className="actions" style={{ justifyContent: 'flex-start' }}>
                      <Link
                        className="button"
                        to={`/signup?plan=monthly&from=report&scan=${encodeURIComponent(id)}`}
                        onClick={() => track('report_cta', { cta: 'signup_bottom', scan: id })}
                      >
                        Start monthly, cancel anytime
                      </Link>
                      <CallLink where="report-bottom" className="button outline" onClick={() => track('report_cta', { cta: 'call_bottom', scan: id })}>
                        Book 15 minutes to go over your results
                      </CallLink>
                      <Link className="button link" to="/check?mode=text" onClick={() => track('report_cta', { cta: 'social_bottom', scan: id })}>
                        Check a social post
                      </Link>
                      <a className="button link" href="/sample-binder.pdf" target="_blank" rel="noopener" onClick={() => track('report_cta', { cta: 'binder_bottom', scan: id })}>
                        See a sample exam binder
                      </a>
                      <Link className="button link" to="/security" onClick={() => track('report_cta', { cta: 'security', scan: id })}>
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
