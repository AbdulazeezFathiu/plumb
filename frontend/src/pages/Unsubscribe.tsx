/* /fingerprint/unsubscribe?f=..&t=.. : the link in the daily fingerprint email. It never acts on
   load (mail scanners open links); the owner presses the button, which POSTs the signed token. */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { Scaffold, SiteHeader } from '../components/SiteChrome';

export default function Unsubscribe() {
  const [params] = useSearchParams();
  const f = params.get('f') ?? '';
  const t = params.get('t') ?? '';
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState('');

  const stop = async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      const r = await api.fingerprintUnsubscribe(f, t);
      setDone(r.firm_name ?? '');
    } catch (err) {
      const e = err as ApiError;
      setProblem(e.status === 400 ? 'This link does not work. It may be incomplete; sign in and turn the email off in Sign-in security instead.' : e.detail);
    } finally {
      setBusy(false);
    }
  };

  const valid = !!f && !!t;

  return (
    <div className="site">
      <Scaffold />
      <SiteHeader minimal />
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">Daily fingerprint email</span>
          {done !== null ? (
            <>
              <h1>The daily fingerprint email is off.</h1>
              <p className="lede">
                Plumb will stop emailing {done ? `${done}'s` : 'your firm’s'} daily evidence-chain fingerprint. The chain itself is
                unchanged. Your exports still hold a copy of the fingerprint, and you can turn the email back on in the app under Sign-in
                security.
              </p>
              <Link className="button" to="/app/security">
                Open Sign-in security
              </Link>
            </>
          ) : (
            <>
              <h1>Stop the daily fingerprint email?</h1>
              <p className="lede">
                Each day there are new events in your evidence chain, Plumb emails the owner the latest fingerprint, so a copy sits outside
                Plumb. If you stop it, keep your exports: they hold that copy instead.
              </p>
              {valid ? (
                <button className="button" type="button" onClick={stop} disabled={busy}>
                  {busy ? 'Turning off…' : 'Stop the daily email'}
                </button>
              ) : (
                <p className="problem" role="alert">
                  This link is incomplete. Sign in and turn the email off in Sign-in security instead.
                </p>
              )}
              {problem && (
                <p className="problem" role="alert">
                  {problem}
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
