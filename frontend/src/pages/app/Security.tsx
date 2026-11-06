/* Sign-in security: two-step sign-in (TOTP authenticator app + one-time recovery codes) for the
   signed-in user, and the owner's firm-wide settings (require two-step sign-in for everyone,
   the daily emailed evidence-chain fingerprint). When the firm requires two-step sign-in and this
   user has not set it up, the shell sends them here before anything else. */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, fmtDateTime, type FingerprintSent, type MfaSetup } from '../../api';
import { ErrorLine, Hash, LoadError, PageHead, Skeleton, toast, useLoad, useSession } from './ui';

/** The secret in groups of four, easier to type into an app by hand. */
const grouped = (s: string) => s.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();

function codesText(codes: string[], email: string): string {
  return [
    'Plumb two-step sign-in recovery codes',
    `Account: ${email}`,
    `Saved: ${new Date().toISOString().slice(0, 10)}`,
    '',
    'Each code works once, in place of the 6-digit code from your authenticator app.',
    'Keep them somewhere safe and separate from your phone.',
    '',
    ...codes,
    '',
  ].join('\n');
}

function RecoveryCodes({ codes, email, onDone }: { codes: string[]; email: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      toast('Recovery codes copied.');
    } catch {
      toast('Could not copy. Select the codes and copy them by hand.', 'error');
    }
  };
  const download = () => {
    const blob = new Blob([codesText(codes, email)], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'plumb-recovery-codes.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div className="sheet" data-testid="recovery-codes">
      <h3 className="form-section">Your recovery codes</h3>
      <p>
        If you lose your phone, each of these codes signs you in once in place of the 6-digit code. Plumb shows them only now and keeps
        only a hashed copy, so save them before you leave this page.
      </p>
      <ol className="recovery-codes mono-cell" style={{ columns: 2, fontFamily: 'var(--mono, ui-monospace, monospace)', margin: '12px 0' }}>
        {codes.map((c) => (
          <li key={c}>
            <code>{c}</code>
          </li>
        ))}
      </ol>
      <div className="form-actions">
        <button className="button small outline" type="button" onClick={copy}>
          Copy
        </button>
        <button className="button small outline" type="button" onClick={download}>
          Download .txt
        </button>
      </div>
      <label className="check" style={{ marginTop: 12 }}>
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        <span>I have saved these codes somewhere safe</span>
      </label>
      <div className="form-actions">
        <button className="button" type="button" disabled={!saved} onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

/** A code prompt for actions that need proof of the authenticator (turn off, new recovery codes). */
function CodeAction({ label, busyLabel, danger, onSubmit, onCancel }: { label: string; busyLabel: string; danger?: boolean; onSubmit: (code: string) => Promise<void>; onCancel: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!code.trim()) return setProblem('Type the 6-digit code from your authenticator app, or a recovery code.');
    setBusy(true);
    setProblem('');
    try {
      await onSubmit(code.trim());
    } catch (err) {
      const e2 = err as ApiError;
      setProblem(e2.status === 400 ? 'That code is not right. Try the newest code from your app.' : e2.detail);
      setBusy(false);
    }
  };
  return (
    <form className="drawer" onSubmit={submit} noValidate aria-busy={busy}>
      <label className="field">
        <span>Code from your authenticator app, or a recovery code</span>
        <input name="mfa-confirm-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoFocus />
      </label>
      <div className="form-actions">
        <button className={'button small' + (danger ? ' outline' : '')} type="submit" disabled={busy}>
          {busy ? busyLabel : label}
        </button>
        <button className="button small link" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <ErrorLine>{problem}</ErrorLine>
    </form>
  );
}

function TwoStep() {
  const { me, refresh } = useSession();
  const { data, error, status, loading, reload } = useLoad(() => api.mfa());
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [action, setAction] = useState<'' | 'disable' | 'regenerate'>('');

  if (loading && !data) return <Skeleton rows={3} />;
  if (error && !data) return <LoadError error={error} status={status} onRetry={reload} what="your sign-in settings" />;
  if (!data) return null;

  const start = async () => {
    setBusy(true);
    setProblem('');
    try {
      setSetup(await api.mfaSetup());
      setCode('');
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const confirmCode = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const c = code.replace(/\s/g, '');
    if (!/^\d{6}$/.test(c)) return setProblem('Type the 6-digit code your authenticator app shows for Plumb.');
    setBusy(true);
    setProblem('');
    try {
      const r = await api.mfaEnable(c);
      setSetup(null);
      setCodes(r.recovery_codes);
      toast('Two-step sign-in is on.');
    } catch (err) {
      const e2 = err as ApiError;
      setProblem(e2.status === 400 ? 'That code is not right. Check the clock on your phone, then try the newest code.' : e2.detail);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setCodes(null);
    await Promise.all([reload(), refresh()]);
  };

  if (codes) return <RecoveryCodes codes={codes} email={me.user.email} onDone={finish} />;

  if (!data.enabled) {
    return (
      <div className="sheet">
        <h2 className="form-section">Two-step sign-in</h2>
        <p data-testid="mfa-status">
          <span className="tag">Off</span> Your password alone opens this account. Turn on two-step sign-in and Plumb also asks for a
          6-digit code from an authenticator app on your phone (for example Google Authenticator, Microsoft Authenticator, 1Password or
          Authy).
        </p>
        {!setup ? (
          <div className="form-actions">
            <button className="button" type="button" onClick={start} disabled={busy}>
              {busy ? 'Starting…' : 'Set up two-step sign-in'}
            </button>
          </div>
        ) : (
          <form onSubmit={confirmCode} noValidate aria-busy={busy}>
            <ol className="steps">
              <li>
                <p>Scan this code with your authenticator app.</p>
                <div
                  className="mfa-qr"
                  data-testid="mfa-qr"
                  style={{ width: 200, maxWidth: '100%', background: '#fff', padding: 8 }}
                  dangerouslySetInnerHTML={{ __html: setup.qr_svg }}
                />
              </li>
              <li>
                <p>
                  Or type this key into the app by hand (time-based):{' '}
                  <code className="mono-cell" data-testid="mfa-secret" data-secret={setup.secret}>
                    {grouped(setup.secret)}
                  </code>
                </p>
                <p className="muted small">
                  On this phone? <a href={setup.otpauth_uri}>Open it in your authenticator app</a>.
                </p>
              </li>
              <li>
                <label className="field">
                  <span>Then type the 6-digit code the app shows</span>
                  <input
                    name="mfa-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={7}
                    placeholder="123456"
                    autoFocus
                  />
                </label>
              </li>
            </ol>
            <div className="form-actions">
              <button className="button" type="submit" disabled={busy}>
                {busy ? 'Checking…' : 'Turn on two-step sign-in'}
              </button>
              <button className="button link" type="button" onClick={() => setSetup(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
        <ErrorLine>{problem}</ErrorLine>
      </div>
    );
  }

  return (
    <div className="sheet">
      <h2 className="form-section">Two-step sign-in</h2>
      <p data-testid="mfa-status">
        <span className="tag ok">On</span> Signing in asks for your password and a code from your authenticator app
        {data.enabled_at ? ` (on since ${fmtDateTime(data.enabled_at)})` : ''}.
      </p>
      <p className="muted small">
        {data.recovery_codes_remaining} of 10 recovery codes left.{' '}
        {data.recovery_codes_remaining <= 3 && 'Make a new set soon so you are not locked out if you lose your phone.'}
      </p>
      {action === 'regenerate' ? (
        <CodeAction
          label="Make new recovery codes"
          busyLabel="Making…"
          onCancel={() => setAction('')}
          onSubmit={async (c) => {
            const r = await api.mfaRecoveryCodes(c);
            setAction('');
            setCodes(r.recovery_codes);
            toast('New recovery codes made. The old ones no longer work.');
          }}
        />
      ) : action === 'disable' ? (
        <CodeAction
          label="Turn off two-step sign-in"
          busyLabel="Turning off…"
          danger
          onCancel={() => setAction('')}
          onSubmit={async (c) => {
            await api.mfaDisable(c);
            setAction('');
            toast('Two-step sign-in is off.');
            await Promise.all([reload(), refresh()]);
          }}
        />
      ) : (
        <div className="form-actions">
          <button className="button small outline" type="button" onClick={() => setAction('regenerate')}>
            New recovery codes
          </button>
          <button
            className="button small outline"
            type="button"
            onClick={() => setAction('disable')}
            disabled={data.required_by_firm}
            title={data.required_by_firm ? 'Your firm requires two-step sign-in' : undefined}
          >
            Turn off
          </button>
        </div>
      )}
      {data.required_by_firm && <p className="muted small">Your firm requires two-step sign-in, so it cannot be turned off for this account.</p>}
    </div>
  );
}

function FingerprintLog() {
  const { data, error } = useLoad(() => api.fingerprints());
  if (error) return null;
  if (!data) return null;
  if (data.length === 0)
    return <p className="muted small">No fingerprint emailed yet. The first goes out the day after new events are added to the chain.</p>;
  const count = (r: FingerprintSent['recipients']) => (Array.isArray(r) ? r.length : r);
  return (
    <table className="data">
      <thead>
        <tr>
          <th>Sent</th>
          <th>Events</th>
          <th>New</th>
          <th>Latest fingerprint</th>
          <th>To</th>
        </tr>
      </thead>
      <tbody>
        {data.map((f) => (
          <tr key={f.sent_at + f.chain_head}>
            <td data-label="Sent" className="primary">{fmtDateTime(f.sent_at)}</td>
            <td data-label="Events">{f.chain_length}</td>
            <td data-label="New">{f.new_events}</td>
            <td data-label="Latest fingerprint" className="mono-cell">
              <Hash h={f.chain_head} n={16} />
            </td>
            <td data-label="To">{count(f.recipients)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function FirmSettings() {
  const { me, refresh } = useSession();
  const [busy, setBusy] = useState<'' | 'require' | 'fingerprint'>('');
  const [problem, setProblem] = useState('');
  // Optimistic values while a change is saving, so the checkbox follows the click at once.
  const [pending, setPending] = useState<{ require_mfa?: boolean; fingerprint_email?: boolean }>({});
  const firm = { ...me.firm, ...pending };

  const change = async (which: 'require' | 'fingerprint', b: { require_mfa?: boolean; fingerprint_email?: boolean }) => {
    setBusy(which);
    setProblem('');
    setPending(b);
    try {
      await api.updateFirmSecurity(b);
      await refresh();
      toast('Saved.');
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setPending({});
      setBusy('');
    }
  };

  return (
    <div className="sheet">
      <h2 className="form-section">For everyone at {firm.name}</h2>
      <div className="checks-grid">
        <label className="check">
          <input
            type="checkbox"
            name="require-mfa"
            checked={!!firm.require_mfa}
            disabled={busy !== ''}
            onChange={(e) => change('require', { require_mfa: e.target.checked })}
          />
          <span>
            Require two-step sign-in for everyone at the firm
            <small>
              {me.user.mfa_enabled
                ? 'Anyone without it is asked to set it up before they can open the record. The change is recorded in the evidence chain.'
                : 'Turn on two-step sign-in for your own account first (above).'}
            </small>
          </span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            name="fingerprint-email"
            checked={firm.fingerprint_email !== false}
            disabled={busy !== ''}
            onChange={(e) => change('fingerprint', { fingerprint_email: e.target.checked })}
          />
          <span>
            Email me the daily fingerprint
            <small>
              Each day there are new events in the evidence chain, Plumb emails the owner the latest fingerprint and the event count,
              so a copy sits outside Plumb. An edit made later no longer matches it.
              {firm.fingerprint_last_sent_at ? ` Last sent ${fmtDateTime(firm.fingerprint_last_sent_at)}.` : ''}
            </small>
          </span>
        </label>
      </div>
      <ErrorLine>{problem}</ErrorLine>
      {firm.fingerprint_email !== false && (
        <>
          <h3 className="small-head" style={{ marginTop: 20 }}>Fingerprints emailed</h3>
          <FingerprintLog />
        </>
      )}
    </div>
  );
}

export default function SecurityPage() {
  const { me } = useSession();
  const owner = me.user.role === 'owner' || !me.user.role;
  return (
    <>
      <PageHead
        eyebrow="Firm · security"
        title="Sign-in security"
        lede="Two-step sign-in for your account, and for owners, the settings that apply to everyone at the firm."
      />
      {me.mfa_enrollment_required && (
        <p className="notice" role="status" data-testid="mfa-required-notice">
          <b>Your firm requires two-step sign-in.</b> Set it up below to open the record. It takes about a minute with an authenticator
          app on your phone.
        </p>
      )}
      <TwoStep />
      {owner && !me.mfa_enrollment_required && <FirmSettings />}
      {!me.mfa_enrollment_required && (
        <p className="muted small" style={{ marginTop: 16 }}>
          How Plumb protects your record: <Link to="/security">security</Link> and the <Link to="/vendor-review">vendor review pack</Link>.
        </p>
      )}
    </>
  );
}
