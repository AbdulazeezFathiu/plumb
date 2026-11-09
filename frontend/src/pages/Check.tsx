import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, type Registration } from '../api';
import { PasteCheck } from '../components/PasteCheck';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { track } from '../track';
import '../styles/check.css';

const POLL_MS = 1500;
const GIVE_UP_MS = 150_000;

/* /check is prerendered once, without a query string, and the static file cannot vary by query.
   So the page renders BOTH forms (the paste form is in the static HTML too, for crawlers and for a
   fast first paint) and hides the one not in use. For /check?mode=text this script runs while the
   HTML is parsed, before first paint, and marks <html> so the CSS shows the paste form straight
   away; once React is running, its own state takes over and the mark is removed. */
const MODE_SCRIPT =
  "try{if(/[?&]mode=text(&|$)/.test(location.search))document.documentElement.setAttribute('data-check-mode','text')}catch(e){}";

export default function Check() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [url, setUrl] = useState(params.get('url') ?? '');
  const [mode, setMode] = useState<'site' | 'text'>(params.get('mode') === 'text' ? 'text' : 'site');
  const [registration, setRegistration] = useState<Registration>('unsure');
  const [phase, setPhase] = useState<'idle' | 'starting' | 'running' | 'error'>('idle');
  const [problem, setProblem] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const cancelled = useRef(false);
  const started = useRef(false);

  useEffect(() => {
    cancelled.current = false;
    document.documentElement.removeAttribute('data-check-mode');
    return () => {
      cancelled.current = true;
    };
  }, []);

  async function run(target: string) {
    track('check_started', { from: params.get('go') === '1' && !started.current ? 'link' : 'form' });
    setProblem('');
    setLog([]);
    setPhase('starting');
    let id: string;
    try {
      ({ id } = await api.scan(target, registration === 'unsure' ? null : registration));
    } catch (e) {
      const err = e as ApiError;
      setPhase('error');
      setProblem(
        err.status === 429
          ? /day|daily/i.test(err.detail)
            ? 'The free check has reached its limit for today. Try again tomorrow, or write to hello@plumbcompliance.com and we will run it for you.'
            : 'That is the limit of five checks an hour from one connection. Try again in a little while.'
          : err.detail || 'The check could not start. Try again in a minute.',
      );
      return;
    }
    setPhase('running');
    const t0 = Date.now();
    let seen = 0;
    let hiccups = 0; // a dropped poll on a shaky connection should not end the check
    while (!cancelled.current) {
      try {
        const r = await api.getScan(id);
        if (r.pages.length > seen) {
          const fresh = r.pages.slice(seen).map((p) => `read  ${p.url.replace(/^https?:\/\//, '')}`);
          seen = r.pages.length;
          setLog((l) => [...l, ...fresh]);
        }
        if (r.status === 'error') {
          setPhase('error');
          setProblem(r.error || 'The site could not be read. Check the address and try again.');
          return;
        }
        const finished = r.status ? r.status === 'done' : !!r.scanned_at;
        if (finished) {
          nav(`/r/${encodeURIComponent(id)}`);
          return;
        }
      } catch (e) {
        const err = e as ApiError;
        const transient = err.status === 0 || err.status >= 500;
        if (transient && ++hiccups <= 4) {
          await new Promise((r) => setTimeout(r, POLL_MS * hiccups));
          continue;
        }
        if (err.status !== 404) {
          setPhase('error');
          setProblem(
            transient
              ? `The connection dropped while the check was running. The report will still be at its link when it finishes: ${location.origin}/r/${id}`
              : err.detail,
          );
          return;
        }
      }
      if (Date.now() - t0 > GIVE_UP_MS) {
        setPhase('error');
        setProblem('This is taking longer than it should. The report will still be at its link when it finishes.');
        setLog((l) => [...l, `report  ${location.origin}/r/${id}`]);
        return;
      }
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  }

  useEffect(() => {
    track('check_view', { from: params.get('url') ? 'prefilled' : 'blank' }, true);
    if (params.get('go') === '1' && url && !started.current) {
      run(url);
      started.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!url.trim()) return setProblem('Type your website address, for example yourfirm.com.');
    run(url.trim());
  };

  const busy = phase === 'starting' || phase === 'running';

  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked check-page">
        <div className="wrap narrow">
          <span className="eyebrow">Free check</span>
          <h1>Check your marketing against the SEC Marketing Rule.</h1>
          <p className="lede">
            Give a website address and Plumb reads up to eight pages, or paste a LinkedIn or Instagram post, a client shout-out
            or any page text. It looks for testimonials, third-party ratings and awards, performance figures and projected
            returns, then says what an examiner would likely ask about, citing the paragraph of the rule or the SEC risk alert
            each point comes from.
          </p>

          <script dangerouslySetInnerHTML={{ __html: MODE_SCRIPT }} />
          <div className="check-modes" role="group" aria-label="What to check">
            <button type="button" data-mode="site" aria-pressed={mode === 'site'} onClick={() => setMode('site')} disabled={busy}>
              A website
            </button>
            <button type="button" data-mode="text" aria-pressed={mode === 'text'} onClick={() => setMode('text')} disabled={busy}>
              A social post or text
            </button>
          </div>

          <div className="check-panel" data-panel="text" hidden={mode !== 'text'}>
            <div className="frame">
              <div className="sheet check-form">
                <PasteCheck autoFocus={params.get('mode') === 'text'} />
              </div>
            </div>
          </div>
          <div className="check-panel" data-panel="site" hidden={mode !== 'site'}>
          <div className="frame">
            <form className="sheet check-form" onSubmit={submit}>
              <label className="field" style={{ marginBottom: 0 }}>
                <span>Website address</span>
                <input
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  placeholder="https://yourfirm.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  disabled={busy}
                  autoFocus={!url && mode === 'site'}
                  required
                />
              </label>
              <label className="field reg-field">
                <span>Your firm is registered with</span>
                <select value={registration} onChange={(e) => setRegistration(e.target.value as Registration)} disabled={busy}>
                  <option value="unsure">Not sure, or let Plumb look it up</option>
                  <option value="sec">The SEC</option>
                  <option value="state">A state securities regulator</option>
                </select>
              </label>
              <div className="check-actions">
                <button className="button" type="submit" disabled={busy}>
                  {busy ? (
                    <>
                      <span className="spinner" style={{ borderTopColor: 'var(--paper)' }} /> Checking
                    </>
                  ) : (
                    'Run the check'
                  )}
                </button>
                <span className="note">No account. Takes 20 to 60 seconds.</span>
              </div>
              {problem && (
                <p className="problem" role="alert">
                  {problem}
                </p>
              )}

              {(busy || log.length > 0) && (
                <div className="scan-log" aria-live="polite">
                  <div>start  {url.replace(/^https?:\/\//, '')}</div>
                  {log.map((l, i) => (
                    <div key={i}>{l}</div>
                  ))}
                  {busy && (
                    <div className="cursor">
                      {phase === 'starting' ? 'queueing' : 'reading and checking'}
                      <span>_</span>
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>
          </div>

          <ul className="ledger check-facts">
            <li>
              Website pages read <b>up to 8</b>
            </li>
            <li>
              Checked against{' '}
              <b>
                Rule 206(4)-1: testimonials (b), ratings (c), performance (d) · SEC risk alerts of 17 Apr 2024 and 16 Dec 2025 ·
                Form CRS, Rule 204-5, for SEC-registered firms
              </b>
            </li>
            <li>
              Result <b>a report at its own link</b>
            </li>
          </ul>
          <p className="src">
            Automated rule checks, no AI, not legal advice. No issues found does not mean compliant. If we cannot read enough of
            a site, the report says so.
          </p>
          <p className="src">
            Posting on LinkedIn? <Link to="/linkedin-post-compliance-check">What the Marketing Rule asks of a LinkedIn post</Link>:
            client shout-outs, awards, returns and a worked example.
          </p>
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}
