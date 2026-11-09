import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, isPlanActive, needsMfa, type Me, type RosterFirm } from '../api';
import { Wordmark } from '../components/Mark';
import { Scaffold } from '../components/SiteChrome';
import { CONTACT_EMAIL, SUPPORT_EMAIL, mailto } from '../contact';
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

/* A password box with a Show button: typing a long password blind is where people slip. */
function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  hint,
  error,
  id,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hint?: string;
  error?: string;
  id: string;
  autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  const describedBy = [error ? `${id}-err` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={'field pw-field' + (error ? ' invalid' : '')}>
      <label htmlFor={id}>
        <span>{label}</span>
      </label>
      <div className="pw-wrap">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          required
        />
        <button type="button" className="pw-toggle" onClick={() => setShow((x) => !x)} aria-pressed={show} aria-controls={id}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && <span className="field-error" id={`${id}-err`}>{error}</span>}
      {hint && <span className="hint" id={`${id}-hint`}>{hint}</span>}
    </div>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const input = useRef<HTMLInputElement>(null);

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
        // A name filled in for the visitor (from their website check) should not pop the list open.
        setOpen(document.activeElement === input.current);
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
          ref={input}
          type="text"
          value={value}
          required
          autoComplete="organization"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="firm-results"
          aria-activedescendant={open && active >= 0 ? `firm-opt-${active}` : undefined}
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
              id={`firm-opt-${i}`}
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
  const [problem, setProblem] = useState<ReactNode>('');
  const [errs, setErrs] = useState<{ firm?: string; email?: string; password?: string }>({});
  const [fromScan, setFromScan] = useState('');
  const typed = useRef(false);

  // Coming from a website check: the report already knows the firm (the SEC roster entry for the
  // site, or the name on the site), so fill it in and leave only email and password to type.
  useEffect(() => {
    if (!scan) return;
    let alive = true;
    api
      .getScan(scan)
      .then((r) => {
        if (!alive) return;
        const host = r.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
        const onRoster = !!r.registration_crd && !!r.registration_firm && r.crd_on_sec_roster !== false &&
          (r.registration_source === 'roster' || r.registration_source === 'roster_crd' || r.registration_source === 'crs_filing');
        const guess = (r.firm_name_guess || '').replace(/\s+/g, ' ').trim();
        const name = onRoster ? niceFirmName(r.registration_firm as string) : guess.length > 2 && guess.length <= 70 ? guess : '';
        if (!name || typed.current) return;
        setFirmName(name);
        if (onRoster) setPicked({ crd: r.registration_crd as string, name: r.registration_firm as string });
        setFromScan(host);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [scan]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const next: typeof errs = {};
    if (!firmName.trim()) next.firm = 'Type your firm name. Pick it from the list if it appears.';
    if (!EMAIL_RE.test(email.trim())) next.email = email.trim() ? 'That does not look like an email address.' : 'Type the email you will sign in with.';
    if (password.length < 10) next.password = password ? `Use at least 10 characters (${password.length} so far).` : 'Choose a password of at least 10 characters.';
    setErrs(next);
    if (next.firm || next.email || next.password) return;
    setBusy(true);
    setProblem('');
    try {
      const me = await api.signup({ email: email.trim(), password, firm_name: firmName.trim(), crd: picked?.crd ?? null });
      track('signup_completed', { plan: plan ?? 'none', from, scan, firm: String(me.firm?.id ?? '') });
      nav('/app/billing' + (plan === 'founding' || plan === 'monthly' ? `?plan=${plan}` : ''), { replace: true });
    } catch (err) {
      const e2 = err as ApiError;
      setProblem(
        e2.status === 409 ? (
          <>
            An account already uses this email. <Link to="/login">Sign in</Link>, or <Link to="/forgot">reset the password</Link>.
          </>
        ) : (
          e2.detail
        ),
      );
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
      <form onSubmit={submit} noValidate aria-busy={busy}>
        <FirmSearch
          value={firmName}
          onChange={(v) => {
            typed.current = true;
            setFirmName(v);
            setFromScan('');
            if (errs.firm) setErrs((x) => ({ ...x, firm: undefined }));
          }}
          onPick={setPicked}
        />
        {errs.firm && <span className="field-error">{errs.firm}</span>}
        <p className="hint-line">
          {picked ? (
            <>
              Matched SEC roster · CRD {picked.crd}
              {picked.city ? ` · ${picked.city}, ${picked.state}` : ''}
              {fromScan ? ` · from your check of ${fromScan}` : ''}
            </>
          ) : fromScan ? (
            `Filled in from your check of ${fromScan}. Change it if it is not your firm's name.`
          ) : (
            'Start typing to match your firm on the SEC adviser roster, or enter it as you like.'
          )}
        </p>
        <label className={'field' + (errs.email ? ' invalid' : '')}>
          <span>Work email</span>
          <input
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errs.email) setErrs((x) => ({ ...x, email: undefined }));
            }}
            required
            autoComplete="email"
            aria-invalid={!!errs.email}
            aria-describedby={errs.email ? 'su-email-err' : undefined}
          />
        </label>
        {errs.email && <span className="field-error" id="su-email-err">{errs.email}</span>}
        <PasswordField
          id="su-password"
          label="Password"
          value={password}
          onChange={(v) => {
            setPassword(v);
            if (errs.password && v.length >= 10) setErrs((x) => ({ ...x, password: undefined }));
          }}
          autoComplete="new-password"
          hint="At least 10 characters. A short sentence works well."
          error={errs.password}
        />
        <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
        {problem && <p className="problem" role="alert">{problem}</p>}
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
  // Second step: the account uses two-step sign-in, so the password alone does not open it.
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);

  const enter = (me: Me) => {
    const next = params.get('next');
    if (me.mfa_enrollment_required) nav('/app/security', { replace: true });
    else if (!isPlanActive(me.firm)) nav('/app/billing', { replace: true });
    else nav(next && next.startsWith('/app') ? next : '/app', { replace: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!EMAIL_RE.test(email.trim())) return setProblem(email.trim() ? 'That does not look like an email address.' : 'Type the email you signed up with.');
    if (!password) return setProblem('Type your password.');
    setBusy(true);
    setProblem('');
    try {
      const r = await api.login({ email: email.trim(), password });
      if (needsMfa(r)) {
        setStep('code');
        setCode('');
        setBusy(false);
        return;
      }
      enter(r);
    } catch (err) {
      const e2 = err as ApiError;
      setProblem(e2.status === 401 ? 'That email and password do not match.' : e2.detail);
      setBusy(false);
    }
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const c = code.trim();
    if (!c) return setProblem(recovery ? 'Type one of your recovery codes.' : 'Type the 6-digit code from your authenticator app.');
    if (!recovery && !/^\d{6}$/.test(c.replace(/\s/g, ''))) return setProblem('The code from your authenticator app is 6 digits.');
    setBusy(true);
    setProblem('');
    try {
      enter(await api.loginMfa(recovery ? c : c.replace(/\s/g, '')));
    } catch (err) {
      const e2 = err as ApiError;
      if (e2.status === 400) {
        setStep('password');
        setPassword('');
        setProblem('That sign-in took too long. Type your password again.');
      } else if (e2.status === 401) {
        setProblem(recovery ? 'That recovery code is not right, or it has been used.' : 'That code is not right. Check the clock on your phone, then try the newest code.');
      } else {
        setProblem(e2.detail);
      }
      setBusy(false);
    }
  };

  if (step === 'code') {
    return (
      <AuthFrame eyebrow="Two-step sign-in" title="Enter your code." foot={<>Lost your phone and your recovery codes? Write to <a href={mailto('Locked out of two-step sign-in', '', SUPPORT_EMAIL)}>{SUPPORT_EMAIL}</a>.</>}>
        <p className="auth-lede">
          {recovery
            ? 'Type one of the recovery codes you saved when you turned on two-step sign-in. Each code works once.'
            : `Open your authenticator app and type the 6-digit code for Plumb (${email.trim()}).`}
        </p>
        <form onSubmit={submitCode} noValidate aria-busy={busy}>
          <label className="field">
            <span>{recovery ? 'Recovery code' : 'Authenticator code'}</span>
            <input
              key={recovery ? 'rc' : 'otp'}
              name={recovery ? 'recovery-code' : 'otp'}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode={recovery ? 'text' : 'numeric'}
              autoComplete={recovery ? 'off' : 'one-time-code'}
              placeholder={recovery ? 'xxxxx-xxxxx' : '123456'}
              maxLength={recovery ? 32 : 7}
              autoFocus
              required
            />
          </label>
          <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
          {problem && <p className="problem" role="alert">{problem}</p>}
          <p className="auth-small">
            <button
              className="button link"
              type="button"
              onClick={() => {
                setRecovery((r) => !r);
                setCode('');
                setProblem('');
              }}
            >
              {recovery ? 'Use the authenticator app instead' : 'Use a recovery code instead'}
            </button>
            {' · '}
            <button
              className="button link"
              type="button"
              onClick={() => {
                setStep('password');
                setPassword('');
                setProblem('');
              }}
            >
              Start again
            </button>
          </p>
        </form>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame eyebrow="Sign in" title="Welcome back." foot={<>New to Plumb? <Link to="/signup">Create an account</Link></>}>
      {params.get('expired') && <p className="auth-lede">Your session ended. Sign in again to carry on where you were.</p>}
      {params.get('signed_out') && <p className="auth-lede">You are signed out. Your record is safe.</p>}
      <form onSubmit={submit} noValidate aria-busy={busy}>
        <label className="field">
          <span>Email</span>
          <input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
        </label>
        <PasswordField id="li-password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        {problem && <p className="problem" role="alert">{problem}</p>}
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
    if (busy) return;
    if (!EMAIL_RE.test(email.trim())) return setProblem(email.trim() ? 'That does not look like an email address.' : 'Type the email you signed up with.');
    setBusy(true);
    setProblem('');
    try {
      await api.forgot(email.trim());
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
        <>
          <p className="auth-lede">
            If an account uses {email}, a link to set a new password is on its way. It works once and expires in an hour. If nothing
            arrives in a few minutes, check the spam folder.
          </p>
          <button className="button link" type="button" onClick={() => setSent(false)}>
            Use a different email
          </button>
        </>
      ) : (
        <form onSubmit={submit} noValidate aria-busy={busy}>
          <p className="auth-lede">Enter the email you signed up with and we will send a link to set a new password.</p>
          <label className="field">
            <span>Email</span>
            <input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
          </label>
          <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Sending…' : 'Send the link'}
          </button>
          {problem && <p className="problem" role="alert">{problem}</p>}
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
  const [problem, setProblem] = useState<ReactNode>('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (password.length < 10) return setProblem('Use at least 10 characters.');
    if (password !== confirm) return setProblem('The two passwords do not match. Type the same password in both boxes.');
    setBusy(true);
    setProblem('');
    try {
      await api.reset(token, password);
      setDone(true);
    } catch (err) {
      const e2 = err as ApiError;
      setProblem(
        e2.status === 400 || e2.status === 422 ? (
          <>
            This reset link has expired or was already used. <Link to="/forgot">Ask for a new link</Link>; it takes a minute.
          </>
        ) : (
          e2.detail
        ),
      );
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
        <form onSubmit={submit} noValidate aria-busy={busy}>
          <PasswordField id="rs-password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" hint="At least 10 characters." autoFocus />
          <PasswordField id="rs-confirm" label="Same again" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Saving…' : 'Set password'}
          </button>
          {problem && <p className="problem" role="alert">{problem}</p>}
        </form>
      )}
    </AuthFrame>
  );
}

/* A seat invitation: /invite?token=... The invited email is fixed; they choose a password. */
export function Invite() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const token = params.get('token') ?? '';
  const [info, setInfo] = useState<{ email: string; role: string; firm_name: string } | null>(null);
  const [dead, setDead] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!token) return setDead('This link is missing its token.');
    api.inviteInfo(token).then(setInfo, (e) => setDead((e as ApiError).detail));
  }, [token]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (password.length < 10) return setProblem('Use at least 10 characters.');
    setBusy(true);
    setProblem('');
    try {
      await api.acceptInvite(token, password);
      nav('/app', { replace: true });
    } catch (err) {
      setProblem((err as ApiError).detail);
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Invitation" title={info ? `Join ${info.firm_name}.` : dead ? 'This invitation does not work.' : 'Opening your invitation.'}>
      {dead ? (
        <>
          <p className="auth-lede">{dead}</p>
          <Link className="button" to="/login">Sign in</Link>
        </>
      ) : !info ? (
        <p className="auth-lede">One moment.</p>
      ) : (
        <form onSubmit={submit} noValidate aria-busy={busy}>
          <p className="auth-lede">
            You were invited to {info.firm_name}'s compliance record on Plumb with{' '}
            {info.role === 'viewer' ? 'read-only access: you can see and export everything, and change nothing.' : 'access to record reviews, registers and calendar items.'}
          </p>
          <label className="field">
            <span>Email</span>
            <input value={info.email} readOnly />
          </label>
          <PasswordField id="inv-password" label="Choose a password" value={password} onChange={setPassword} autoComplete="new-password" hint="At least 10 characters." autoFocus />
          <button className="button" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Joining…' : 'Accept and open the record'}
          </button>
          {problem && <p className="problem" role="alert">{problem}</p>}
        </form>
      )}
    </AuthFrame>
  );
}
