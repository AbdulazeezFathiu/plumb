import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, isPlanActive, type RosterFirm } from '../api';
import { Wordmark } from '../components/Mark';
import { Scaffold } from '../components/SiteChrome';
import { CONTACT_EMAIL, mailto } from '../contact';
import { track } from '../track';

function AuthFrame({ eyebrow, title, children, foot }: { eyebrow: string; title: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="site auth">
      <Scaffold />
      <div className="auth-top">
        <Wordmark />
        <Link className="note" to="/">Back to plumb</Link>
      </div>
      <main className="auth-main">
        <div className="frame auth-frame">
          <div className="sheet">
            <span className="eyebrow">{eyebrow}</span>
            <h1 className="auth-title">{title}</h1>
            {children}
          </div>
        </div>
        {foot && <div className="auth-foot">{foot}</div>}
      </main>
      <div className="wrap"><div className="ruler" aria-hidden="true" /></div>
    </div>
  );
}

/* --------------------------------------------------------------- signup */

// The SEC roster is ALL CAPS. Show and prefill firm names the way a firm writes its own name,
// keeping legal suffixes and short acronyms in capitals.
const KEEP_UPPER = new Set(['LLC', 'LP', 'LLP', 'PLLC', 'PC', 'PA', 'INC', 'II', 'III', 'IV', 'USA', 'US', 'RIA', 'CPA', 'CFP', 'NA']);
function niceFirmName(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name
    .split(/(\s+|-|\/|&)/)
    .map((w) => {
      const bare = w.replace(/[^A-Z]/g, '');
      if (!bare) return w;
      if (KEEP_UPPER.has(bare) || (bare.length <= 3 && !/[AEIOUY]/.test(bare))) return w;
      return w.charAt(0) + w.slice(1).toLowerCase();
    })
    .join('');
}

function FirmSearch({ value, onChange, onPick }: { value: string; onChange: (v: string) => void; onPick: (f: RosterFirm | null) => void }) {
  const [results, setResults] = useState<RosterFirm[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const skip = useRef(false);

  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    const q = value.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchFirms(q).then((r) => {
        setResults(r);
        setOpen(true);
        setActive(-1);
      }).catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(t);
  }, [value]);

  const pick = (f: RosterFirm) => {
    skip.current = true;
    onChange(niceFirmName(f.name));
    onPick(f);
    setOpen(false);
  };

  return (
    <div className="typeahead">
      <label className="field" style={{ marginBottom: 0 }}>
        <span>Firm name</span>
        <input
          type="text"
          value={value}
          required
          autoComplete="organization"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="firm-results"
          aria-autocomplete="list"
          onChange={(e) => {
            onChange(e.target.value);
            onPick(null);
          }}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (!open || !results.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(results[active]); }
            if (e.key === 'Escape') setOpen(false);
          }}
        />
      </label>
      {open && results.length > 0 && (
        <ul className="ta-list" id="firm-results" role="listbox">
          {results.map((f, i) => (
            <li
              key={f.crd}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'on' : ''}
              onMouseDown={(e) => { e.preventDefault(); pick(f); }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="ta-name">{niceFirmName(f.name)}</span>
              <span className="ta-meta">
                {[f.city, f.state].filter(Boolean).join(', ')} · CRD {f.crd}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Signup() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const plan = params.get('plan');
  const from = params.get('from') || undefined;
  const scan = params.get('scan') || undefined;
  useEffect(() => track('signup_started', { plan: plan ?? 'none', from, scan }, true), [plan, from, scan]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firmName, setFirmName] = useState('');
  const [picked, setPicked] = useState<RosterFirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const me = await api.signup({ email, password, firm_name: firmName, crd: picked?.crd ?? null });
      track('signup_completed', { plan: plan ?? 'none', from, scan, firm: String(me.firm?.id ?? '') });
      nav('/app/billing' + (plan === 'founding' || plan === 'monthly' ? `?plan=${plan}` : ''), { replace: true });
    } catch (err) {
      setProblem((err as ApiError).detail);
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      eyebrow="Create an account"
      title="Start your firm's record."
      foot={<>Already have an account? <Link to="/login">Sign in</Link></>}
    >
      <p className="auth-lede">
        {plan === 'founding'
          ? 'Next you confirm the Founding plan, $1,990 a year, and pay by card through Stripe. 30 days money back.'
          : plan === 'monthly'
            ? 'Next you confirm the monthly plan, $249 a month, and pay by card through Stripe. 30 days money back.'
            : 'You choose a plan on the next step and pay by card through Stripe. 30 days money back on both.'}
      </p>
      <form onSubmit={submit}>
        <FirmSearch value={firmName} onChange={setFirmName} onPick={setPicked} />
        <p className="hint-line">
          {picked ? (
            <>Matched SEC roster · CRD {picked.crd}{picked.city ? ` · ${picked.city}, ${picked.state}` : ''}</>
          ) : (
            'Start typing to match your firm on the SEC adviser roster, or enter it as you like.'
          )}
        </p>
        <label className="field">
          <span>Work email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} autoComplete="new-password" />
          <span className="hint">At least 10 characters.</span>
        </label>
        <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Creating account' : 'Create account'}
        </button>
        {problem && <p className="problem">{problem}</p>}
        <ul className="auth-assure">
          <li>Built to hold no client account data. <Link to="/security">How data is handled</Link>.</li>
          <li>Export everything any time, including after you cancel.</li>
          <li>
            Questions first? <a href={mailto('A question before signing up')}>{CONTACT_EMAIL}</a>
          </li>
        </ul>
        <p className="auth-small">Plumb is a record-keeping tool, not legal advice.</p>
      </form>
    </AuthFrame>
  );
}

/* ---------------------------------------------------------------- login */

export function Login() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const me = await api.login({ email, password });
      const next = params.get('next');
      if (!isPlanActive(me.firm)) nav('/app/billing', { replace: true });
      else nav(next && next.startsWith('/app') ? next : '/app', { replace: true });
    } catch (err) {
      const e2 = err as ApiError;
      setProblem(e2.status === 401 ? 'That email and password do not match.' : e2.detail);
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Sign in" title="Welcome back." foot={<>New to Plumb? <Link to="/signup">Create an account</Link></>}>
      {params.get('expired') && <p className="auth-lede">Your session ended. Sign in again to carry on.</p>}
      <form onSubmit={submit}>
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Signing in' : 'Sign in'}
        </button>
        {problem && <p className="problem">{problem}</p>}
        <p className="auth-small">
          <Link to="/forgot">Forgotten your password?</Link>
        </p>
      </form>
    </AuthFrame>
  );
}

/* --------------------------------------------------------------- forgot */

export function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      await api.forgot(email);
      setSent(true);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Reset password" title={sent ? 'Check your email.' : 'Forgotten your password?'} foot={<Link to="/login">Back to sign in</Link>}>
      {sent ? (
        <p className="auth-lede">
          If an account uses {email}, a link to set a new password is on its way. It works once and expires in an hour.
        </p>
      ) : (
        <form onSubmit={submit}>
          <p className="auth-lede">Enter the email you signed up with and we will send a link to set a new password.</p>
          <label className="field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
          </label>
          <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Sending' : 'Send the link'}
          </button>
          {problem && <p className="problem">{problem}</p>}
        </form>
      )}
    </AuthFrame>
  );
}

/* ---------------------------------------------------------------- reset */

export function Reset() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setProblem('The two passwords do not match.');
      return;
    }
    setBusy(true);
    setProblem('');
    try {
      await api.reset(token, password);
      setDone(true);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Reset password" title={done ? 'Password changed.' : 'Set a new password.'}>
      {done ? (
        <>
          <p className="auth-lede">You can sign in with the new password now.</p>
          <Link className="button" to="/login">Sign in</Link>
        </>
      ) : !token ? (
        <>
          <p className="auth-lede">This link is missing its token. Ask for a new one.</p>
          <Link className="button" to="/forgot">Request a new link</Link>
        </>
      ) : (
        <form onSubmit={submit}>
          <label className="field">
            <span>New password</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} autoComplete="new-password" autoFocus />
            <span className="hint">At least 10 characters.</span>
          </label>
          <label className="field">
            <span>Same again</span>
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
          </label>
          <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Saving' : 'Set password'}
          </button>
          {problem && <p className="problem">{problem}</p>}
        </form>
      )}
    </AuthFrame>
  );
}
