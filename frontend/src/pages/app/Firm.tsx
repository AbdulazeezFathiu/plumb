import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError, fmtDate, fmtDateTime, isPlanActive, type CalendarItem, type EvidenceEvent, type Firm, type VerifyResult } from '../../api';
import { SHOW_PLACES_FROM, usePricing } from '../../components/Sections';
import { SUPPORT_EMAIL as CONTACT_EMAIL, mailto as mailtoGeneral } from '../../contact';
const mailto = (subject: string, body = '') => mailtoGeneral(subject, body, CONTACT_EMAIL);
import { track } from '../../track';
import { markCalendarSeen } from './FirstRun';
import { ReadinessList } from './Program';
import { dueLabel, Empty, ErrorLine, Hash, LoadError, PageHead, saveDownload, Skeleton, toast, useLoad, useSession } from './ui';

/* ============================================================== calendar */

export function Calendar() {
  const { canWrite, me } = useSession();
  const { data, setData, error, status, loading, reload } = useLoad(() => api.calendar());
  const [saving, setSaving] = useState(false);
  useEffect(() => markCalendarSeen(me.firm), [me.firm]);
  const [completing, setCompleting] = useState<CalendarItem['id'] | null>(null);
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState({ title: '', due_date: '', notes: '' });
  const [problem, setProblem] = useState('');
  const [showDone, setShowDone] = useState(false);
  // Items completed in this visit stay on screen, so the tick is seen.
  const [justDone, setJustDone] = useState<Set<CalendarItem['id']>>(new Set());

  const complete = async (e: FormEvent) => {
    e.preventDefault();
    if (completing == null || saving) return;
    if (!note.trim()) return setProblem('Add a short note: what was done, and where the evidence is kept.');
    setSaving(true);
    try {
      const row = await api.completeCalendarItem(completing, note);
      setData((d) => (d ?? []).map((c) => (c.id === row.id ? row : c)));
      setJustDone((s) => new Set(s).add(row.id));
      setCompleting(null);
      setNote('');
      setProblem('');
      toast('Marked complete. Your note is in the record.');
    } catch (err) {
      const e2 = err as ApiError;
      if (e2.status === 409) {
        setCompleting(null);
        reload();
      }
      setProblem(e2.detail);
    } finally {
      setSaving(false);
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!custom.title.trim() || !custom.due_date) return setProblem('Give the deadline a name and a date.');
    setSaving(true);
    try {
      const row = await api.addCalendarItem(custom);
      setData((d) => [...(d ?? []), row]);
      setAdding(false);
      setCustom({ title: '', due_date: '', notes: '' });
      setProblem('');
      toast(`Added "${row.title}" to the calendar.`);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setSaving(false);
    }
  };

  const items = (data ?? []).filter((c) => showDone || !c.completed_at || justDone.has(c.id));
  const standing = items.filter((c) => c.standing);
  const dated = items.filter((c) => !c.standing).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const months = new Map<string, CalendarItem[]>();
  dated.forEach((c) => {
    const k = c.due_date.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), c]);
  });
  const doneCount = (data ?? []).filter((c) => c.completed_at).length;

  return (
    <>
      <PageHead
        eyebrow="Register · deadlines"
        title="Compliance calendar"
        lede={
          <>
            Generated from your <Link to="/app/settings">firm profile</Link> for the next 15 months. Complete each item with a note saying what
            was done and where the evidence is.
          </>
        }
      >
        {canWrite && (
          <button className="button small" onClick={() => setAdding((a) => !a)}>
            {adding ? 'Cancel' : 'Add deadline'}
          </button>
        )}
      </PageHead>

      {adding && (
        <form className="drawer" onSubmit={add} noValidate aria-busy={saving}>
          <div className="form-grid">
            <label className="field">
              <span>Deadline</span>
              <input value={custom.title} onChange={(e) => setCustom({ ...custom, title: e.target.value })} required placeholder="State notice filing, board meeting" />
            </label>
            <label className="field">
              <span>Due</span>
              <input type="date" value={custom.due_date} onChange={(e) => setCustom({ ...custom, due_date: e.target.value })} required />
            </label>
          </div>
          <label className="field">
            <span>Notes</span>
            <input value={custom.notes} onChange={(e) => setCustom({ ...custom, notes: e.target.value })} />
          </label>
          <button className="button small" type="submit" disabled={saving}>
            {saving ? 'Adding…' : 'Add to calendar'}
          </button>
        </form>
      )}

      <div className="toolbar">
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
          <span>Show completed ({doneCount})</span>
        </label>
      </div>

      {loading && !data && <Skeleton rows={6} tall />}
      <LoadError error={error} status={status} onRetry={reload} what="the calendar" />
      <ErrorLine>{problem}</ErrorLine>
      {data && data.length === 0 && (
        <Empty title="No deadlines yet.">
          <p>
            Fill in the <Link to="/app/settings">firm profile</Link> and regenerate the calendar.
          </p>
        </Empty>
      )}

      {standing.length > 0 && (
        <div className="month">
          <h2 className="month-title">Standing · event-driven</h2>
          {standing.map((c) => (
            <CalRow key={c.id} c={c} />
          ))}
        </div>
      )}

      {[...months.entries()].map(([k, list]) => (
        <div className="month" key={k}>
          <h2 className="month-title">{fmtDate(k + '-15', { month: 'long', year: 'numeric' })}</h2>
          {list.map((c) => (
            <CalRow key={c.id} c={c}>
              {!c.completed_at && canWrite && completing !== c.id && (
                <button
                  className="button small outline"
                  onClick={() => { setCompleting(c.id); setNote(''); setProblem(''); }}
                  aria-label={`Complete: ${c.title}`}
                >
                  Complete
                </button>
              )}
              {completing === c.id && (
                <form className="complete-form" onSubmit={complete} noValidate aria-busy={saving}>
                  <label className="sr-only" htmlFor={`note-${c.id}`}>
                    Completion note for {c.title}
                  </label>
                  <input
                    id={`note-${c.id}`}
                    className="input"
                    autoFocus
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setCompleting(null)}
                    placeholder="What was done, where the evidence is"
                  />
                  <button className="button small" type="submit" disabled={saving}>
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button className="button link" type="button" onClick={() => setCompleting(null)}>
                    Cancel
                  </button>
                </form>
              )}
            </CalRow>
          ))}
        </div>
      ))}
    </>
  );
}

function CalRow({ c, children }: { c: CalendarItem; children?: ReactNode }) {
  const due = c.standing ? null : dueLabel(c.due_date);
  return (
    <div className={'cal-row' + (c.completed_at ? ' done' : '')}>
      <div className="cal-date">
        {c.standing ? (
          <span className="tag">standing</span>
        ) : (
          <>
            <span className="d">{fmtDate(c.due_date, { day: 'numeric' })}</span>
            <span className="m">{fmtDate(c.due_date, { month: 'short' })}</span>
          </>
        )}
      </div>
      <div className="cal-body">
        <div className="cal-title">
          {c.title}
          {c.approximate && (
            <span className="tag" title="The exact date is published each year. This is an estimate from past years, so check it.">
              estimated date
            </span>
          )}
          {c.custom && <span className="tag">custom</span>}
        </div>
        {c.notes && !c.completed_at && <div className="cal-desc">{c.notes}</div>}
        <div className="cal-src">{c.source}</div>
        {c.completed_at && (
          <div className="cal-done">
            ✓ Completed {fmtDate(c.completed_at)}
            {c.completion_note && <span> · {c.completion_note}</span>}
          </div>
        )}
        {children && <div className="cal-act">{children}</div>}
      </div>
      <div className={'cal-due due ' + (c.completed_at ? '' : due?.tone ?? '')}>{c.completed_at ? 'done' : due?.text ?? ''}</div>
    </div>
  );
}

/* ============================================================== evidence */

const PAGE = 25;

const MISMATCH_LABEL: Record<string, string> = {
  content: 'the stored content no longer matches the hash the chain recorded',
  decision: 'the decision, notes or time differ from what the chain recorded',
  'decision not in chain': 'has a decision the chain never recorded',
  'missing from chain': 'is not in the chain at all',
};

export function Evidence() {
  const [items, setItems] = useState<EvidenceEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [checkedAt, setCheckedAt] = useState('');

  const load = async (offset: number) => {
    setLoading(true);
    setError('');
    try {
      const p = await api.evidence(offset, PAGE);
      setItems((prev) => (offset === 0 ? p.items : [...prev, ...p.items]));
      setTotal(p.total);
    } catch (e) {
      setError((e as ApiError).detail);
    } finally {
      setLoading(false);
    }
  };
  const runVerify = async () => {
    setVerifying(true);
    try {
      setVerify(await api.verify());
      setCheckedAt(new Date().toISOString());
    } catch (e) {
      setError((e as ApiError).detail);
    } finally {
      setVerifying(false);
    }
  };
  useEffect(() => {
    load(0);
  }, []);

  return (
    <>
      <PageHead
        eyebrow="Record · append only"
        title="Evidence chain"
        lede="Every event that changed the record, in order. Each event's hash covers the one before it, so an edit or back-dating made later no longer matches a fingerprint copied before it. Plumb emails the owner the latest fingerprint each day there are new events, and your exports keep a copy too."
      >
        <button className="button small" onClick={runVerify} disabled={verifying}>
          {verifying ? 'Verifying' : 'Verify the chain'}
        </button>
      </PageHead>

      <div className="formula-line">
        hash<sub>n</sub> = sha256( hash<sub>n−1</sub> + canonical_json( event<sub>n</sub> ) )
      </div>

      {verify && (
        <div className={'verify-result ' + (verify.ok ? 'ok' : 'bad')} role="status">
          <span className="chain-mark" aria-hidden="true">{verify.ok ? '✓' : '!'}</span>
          <div>
            <b>
              {verify.ok
                ? `Intact. All ${verify.length} events recomputed and linked.`
                : verify.broken_at
                  ? `Broken at event ${verify.broken_at}.`
                  : 'The records do not match the chain.'}
            </b>
            <span>
              {verify.ok
                ? `Every hash was recomputed from its event and the hash before it, and every review was checked against what the chain recorded. Checked ${fmtDateTime(checkedAt)}.`
                : `${verify.reason ? verify.reason.charAt(0).toUpperCase() + verify.reason.slice(1) + '.' : 'Something was changed outside Plumb after it was recorded.'} Export the binder now and contact us.`}
            </span>
            {verify.head && (
              <span className="verify-head">
                Head <Hash h={verify.head} n={64} />
              </span>
            )}
            {!verify.ok && verify.mismatches && verify.mismatches.length > 0 && (
              <ul className="verify-mismatches">
                {verify.mismatches.map((m, i) => (
                  <li key={i}>
                    {m.record === 'review' ? <Link to={`/app/reviews/${m.id}`}>Review #{m.id}</Link> : `${m.record} #${m.id}`}
                    {': '}
                    {MISMATCH_LABEL[m.field] ?? m.field}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <LoadError error={error} onRetry={() => load(0)} what="the evidence chain" />
      {items.length === 0 && loading && <Skeleton rows={6} tall />}
      {items.length > 0 && (
        <table className="data chain-table">
          <thead>
            <tr>
              <th>#</th>
              <th>When</th>
              <th>Event</th>
              <th>Prev</th>
              <th>Hash</th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.seq} className={verify && !verify.ok && verify.broken_at === e.seq ? 'broken' : ''}>
                <td data-label="#" className="mono-cell">{e.seq}</td>
                <td data-label="When" className="mono-cell">{fmtDateTime(e.created_at)}</td>
                <td data-label="Event" className="primary">
                  {e.summary || e.kind}
                  <small>
                    {e.kind}
                    {e.actor ? ` · ${e.actor}` : ''}
                  </small>
                </td>
                <td data-label="Prev"><Hash h={e.prev_hash} /></td>
                <td data-label="Hash"><Hash h={e.hash} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {items.length < total && (
        <div className="more">
          <button className="button small outline" onClick={() => load(items.length)} disabled={loading}>
            {loading ? 'Loading…' : `Show older (${total - items.length} more)`}
          </button>
        </div>
      )}
    </>
  );
}

/* ================================================================ export */

export function ExportPage() {
  const [busy, setBusy] = useState<'' | 'zip' | 'pdf'>('');
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');

  const download = async (kind: 'zip' | 'pdf') => {
    if (busy) return;
    setBusy(kind);
    setProblem('');
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const r = await saveDownload(
        kind === 'zip' ? await api.exportZip() : await api.exportPdf(),
        `plumb-exam-binder-${stamp}.${kind}`,
      );
      setDone(`${r.name} · ${r.kb} KB`);
      toast(
        kind === 'zip'
          ? 'Exam binder downloaded. Open binder.pdf to read or print it; the source records sit beside it.'
          : 'Binder PDF downloaded.',
      );
    } catch (e) {
      setProblem((e as ApiError).detail);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Firm · Rule 204-2"
        title="Exam binder"
        lede="One click, for when the examination letter arrives: an indexed, dated PDF plus a ZIP of every source record. Available on every plan and after canceling."
      />
      <div className="export-grid">
        <div className="frame">
          <div className="sheet">
            <ul className="ledger">
              <li>binder.pdf <b>indexed, dated, printable, with bookmarks</b></li>
              <li>document request index <b>typical SEC request list, mapped</b></li>
              <li>policies/ <b>every manual version, adoption and hash</b></li>
              <li>annual_reviews/ <b>signed annual review reports</b></li>
              <li>reviews.csv + content <b>marketing log, exact content reviewed</b></li>
              <li>promoters, vendors, Form CRS <b>registers as CSV</b></li>
              <li>calendar.csv <b>deadlines, completion notes, history</b></li>
              <li>evidence_chain.jsonl <b>every event, independently verifiable</b></li>
            </ul>
            <div className="form-actions" style={{ marginTop: 24 }}>
              <button className="button" onClick={() => download('zip')} disabled={!!busy}>
                {busy === 'zip' ? (
                  <>
                    <span className="spinner" aria-hidden="true" /> Building the binder
                  </>
                ) : (
                  'Download exam binder'
                )}
              </button>
              <button className="button outline" onClick={() => download('pdf')} disabled={!!busy}>
                {busy === 'pdf' ? 'Building the PDF' : 'PDF only'}
              </button>
            </div>
            {done && <p className="notice ok" style={{ marginTop: 16 }}>Downloaded {done}.</p>}
            <ErrorLine>{problem}</ErrorLine>
          </div>
        </div>
        <div className="export-side">
          <h3>What an examiner gets</h3>
          <p className="muted">
            The PDF opens with an index mapped to the categories in a typical SEC initial document request, with the page for each. The CSVs open in Excel.
            The chain file lets anyone recompute every hash independently, so the verification result does not have to be taken on trust, including ours.
          </p>
          <p className="muted">Plumb holds no client account data, so the binder contains none. The index says what to gather from elsewhere.</p>
        </div>
      </div>

      <section className="panel" style={{ marginTop: 32 }}>
        <div className="panel-head">
          <h2>If the letter came today</h2>
          <span className="muted small">A guide to typical requests, not legal advice. The letter you receive governs.</span>
        </div>
        <ReadinessList />
      </section>
    </>
  );
}

/* =============================================================== billing */

/* Start monthly, upgrade within 60 days and keep founding pricing (server enforces the rules). */
function FoundingUpgrade({ founding, onDone }: { founding: number; onDone: () => unknown }) {
  const [st, setSt] = useState<{ eligible: boolean; reason: string | null; deadline: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    api.upgradeStatus().then(setSt).catch(() => setSt(null));
  }, []);
  if (!st || (!st.eligible && !msg)) return null;
  const up = async () => {
    if (!window.confirm(`Switch to Founding at $${founding.toLocaleString()} a year? Stripe charges the year today, less a credit for the unused part of this month.`)) return;
    setBusy(true);
    try {
      await api.upgradeFounding();
      track('checkout_started', { plan: 'founding' });
      setMsg('Done. Stripe is confirming the change; your plan shows Founding within a minute, and we will email you to start your setup.');
      setTimeout(() => onDone(), 4000);
    } catch (e) {
      setMsg((e as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="notice" style={{ marginTop: 18 }}>
      {msg ? (
        msg
      ) : (
        <>
          <b>Keep founding pricing.</b> Upgrade to Founding (${founding.toLocaleString()} a year, price locked, setup with us in week
          one, binder complete in 14 days or your money back) until{' '}
          {st.deadline ? fmtDate(st.deadline) : 'your 60 days are up'}, 60 days from your first monthly payment, while a founding
          place is free. The upgrade charge is covered by the 30-day money back: ask within 30 days of upgrading.{' '}
          <button className="button small" type="button" onClick={up} disabled={busy} style={{ marginLeft: 6 }}>
            {busy ? 'Upgrading' : 'Upgrade to Founding'}
          </button>
        </>
      )}
    </div>
  );
}

export function Billing() {
  const { me, refresh } = useSession();
  const [params] = useSearchParams();
  const pricing = usePricing();
  const [busy, setBusy] = useState<string>('');
  const [problem, setProblem] = useState('');
  const [unconfigured, setUnconfigured] = useState(false);
  const firm = me.firm;
  const active = isPlanActive(firm);
  const preferred = params.get('plan');

  useEffect(() => {
    if (params.get('checkout') === 'success') refresh();
    if (params.get('checkout') === 'cancel') track('checkout_returned', { status: 'cancel' }, true);
  }, [params, refresh]);
  useEffect(() => {
    if (!active) track('plan_view', { plan: preferred ?? 'none' }, true);
  }, [active, preferred]);

  const go = async (what: 'monthly' | 'founding' | 'portal') => {
    if (what !== 'portal') track('checkout_started', { plan: what });
    setBusy(what);
    setProblem('');
    try {
      const { url } = what === 'portal' ? await api.portal() : await api.checkout(what);
      window.location.assign(url);
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 503) setUnconfigured(true);
      else setProblem(err.detail);
      setBusy('');
    }
  };

  const perMonth = Math.round(pricing.founding_usd_per_year / 12);
  const saves = pricing.monthly_usd * 12 - pricing.founding_usd_per_year;

  return (
    <>
      <PageHead
        eyebrow="Firm · plan"
        title={active ? 'Plan & billing' : 'Choose a plan'}
        lede={active ? undefined : 'Your account is ready. Choose how to pay and you can start recording straight away.'}
      />

      {!active && params.get('checkout') === 'cancel' && (
        <div className="notice">
          Checkout was closed before paying, so nothing was charged. Pick a plan when you are ready, or write to{' '}
          <a href={mailto('A question about the plans')}>{CONTACT_EMAIL}</a> if something got in the way.
        </div>
      )}
      {unconfigured && (
        <div className="notice">
          <b>Payments are not switched on for this server yet.</b> Nothing has been charged. Your records are safe and readable; try again
          later, or write to us and we will set your plan up by hand.
        </div>
      )}

      {active ? (
        <div className="frame" style={{ maxWidth: 640 }}>
          <div className="sheet">
            <ul className="ledger">
              <li>Plan <b>{firm.plan === 'founding' ? `Founding · $${pricing.founding_usd_per_year.toLocaleString()} a year, locked` : `Monthly · $${pricing.monthly_usd} a month`}</b></li>
              <li>Status <b>{firm.plan_status ?? 'active'}</b></li>
              {firm.plan_renews_at && <li>Renews <b>{fmtDate(firm.plan_renews_at)}</b></li>}
              <li>Money back <b>{pricing.guarantee_days} days from first payment</b></li>
            </ul>
            <div className="form-actions" style={{ marginTop: 22 }}>
              <button className="button" onClick={() => go('portal')} disabled={!!busy}>
                {busy === 'portal' ? 'Opening' : 'Manage billing, invoices, cancel'}
              </button>
            </div>
            <p className="muted small" style={{ marginTop: 14 }}>
              Billing is handled by Stripe. If you cancel, your records stay readable and exportable.
            </p>
            {firm.plan === 'monthly' && <FoundingUpgrade founding={pricing.founding_usd_per_year} onDone={refresh} />}
          </div>
        </div>
      ) : (
        <>
          <div className="plan-pick">
            <div className={'frame' + (preferred !== 'monthly' ? ' preferred' : '')}>
              <div className="sheet plan-card">
                <span className="eyebrow">Founding · first {pricing.founding_total ?? 20} firms · closes 30 Nov 2026</span>
                <div className="plan-price">
                  ${pricing.founding_usd_per_year.toLocaleString()}
                  <small> a year</small>
                </div>
                <p className="muted">
                  About ${perMonth} a month. Locked for as long as you stay. Saves ${saves.toLocaleString()} a year against monthly.
                </p>
                {pricing.founding_remaining >= 0 && (pricing.founding_total ?? 20) - pricing.founding_remaining >= SHOW_PLACES_FROM && (
                  <p className="places-line">
                    {pricing.founding_remaining} of {pricing.founding_total ?? 20} places left
                  </p>
                )}
                <button className="button" onClick={() => go('founding')} disabled={!!busy || pricing.founding_remaining === 0}>
                  {busy === 'founding' ? 'Opening checkout' : pricing.founding_open === false ? 'Founding pricing has closed' : pricing.founding_remaining === 0 ? 'Founding places taken' : 'Pay $' + pricing.founding_usd_per_year.toLocaleString() + ' a year'}
                </button>
              </div>
            </div>
            <div className={'frame' + (preferred === 'monthly' ? ' preferred' : '')}>
              <div className="sheet plan-card">
                <span className="eyebrow">Monthly</span>
                <div className="plan-price">
                  ${pricing.monthly_usd}
                  <small> a month</small>
                </div>
                <p className="muted">Month to month. Cancel whenever you like and keep every record.</p>
                <p className="places-line">&nbsp;</p>
                <button className="button outline" onClick={() => go('monthly')} disabled={!!busy}>
                  {busy === 'monthly' ? 'Opening checkout' : `Pay $${pricing.monthly_usd} a month`}
                </button>
              </div>
            </div>
          </div>
          <p className="guarantee-line">
            If Plumb is not worth it in the first {pricing.guarantee_days} days, write to {CONTACT_EMAIL} and we refund your first payment in full
            (once per firm). Founding firms also have the binder guarantee (binder complete in 14 days, or your money back) in the <a href="/terms#founding">Founding Firm terms</a>. Payment is by card through Stripe; Plumb never sees your card number.
          </p>
          <ul className="plan-after">
            <li>After paying you land on your dashboard with the compliance calendar already built from your firm profile.</li>
            <li>Founding is billed once a year at the same price for as long as you stay; monthly can be canceled any time.</li>
            <li>Whatever you choose, your records stay readable and exportable, even after you cancel.</li>
          </ul>
        </>
      )}
      <ErrorLine>{problem}</ErrorLine>
    </>
  );
}

/* ============================================================== settings */

const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

export function Settings() {
  const { me, refresh, canWrite } = useSession();
  const [f, setF] = useState<Firm>(me.firm);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const [problem, setProblem] = useState('');
  const [regen, setRegen] = useState('');
  const [mm, dd] = (f.fiscal_year_end || '12-31').split('-');

  const set = <K extends keyof Firm>(k: K, v: Firm[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setSaved('');
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!f.name.trim()) return setProblem('The firm needs a name.');
    if (f.crd && !/^\d+$/.test(String(f.crd).trim())) return setProblem('The CRD number is digits only. You can find it on adviserinfo.sec.gov.');
    setBusy(true);
    setProblem('');
    try {
      const { id: _id, plan: _p, plan_status: _s, plan_renews_at: _r, created_at: _c, can_write: _w, ...body } = f;
      void _id; void _p; void _s; void _r; void _c; void _w;
      const updated = await api.updateFirm(body);
      setF(updated);
      await refresh();
      setSaved('Saved. The calendar follows the profile: deadlines that no longer apply are dropped, new ones added.');
      toast('Firm profile saved. The calendar has been updated to match.');
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    if (!confirm('Regenerate the calendar from this profile? Completed and custom items are kept.')) return;
    setRegen('working');
    try {
      const r = await api.regenerateCalendar();
      setRegen(`Calendar regenerated: ${r.added} added, ${r.removed} removed. Completed and custom items are kept.`);
      toast('Calendar regenerated from the profile.');
    } catch (err) {
      setRegen('');
      setProblem((err as ApiError).detail);
    }
  };

  const daysIn = new Date(Date.UTC(2025, Number(mm), 0)).getUTCDate();

  return (
    <>
      <PageHead
        eyebrow="Firm · profile"
        title="Firm profile"
        lede="Your compliance calendar is built from these answers. Check them once, press Save, and the calendar updates itself."
      />
      <form className="form-sheet" onSubmit={save} noValidate aria-busy={busy}>
        <h2 className="form-section">The firm</h2>
        <div className="form-grid">
          <label className="field">
            <span>Firm name</span>
            <input value={f.name} onChange={(e) => set('name', e.target.value)} required />
          </label>
          <label className="field">
            <span>CRD number</span>
            <input value={f.crd ?? ''} onChange={(e) => set('crd', e.target.value)} inputMode="numeric" autoComplete="off" />
            <span className="hint">On adviserinfo.sec.gov. Digits only.</span>
          </label>
          <label className="field">
            <span>Website</span>
            <input value={f.website ?? ''} onChange={(e) => set('website', e.target.value)} placeholder="https://" />
          </label>
          <label className="field">
            <span>Registered with</span>
            <select value={f.registration} onChange={(e) => set('registration', e.target.value as Firm['registration'])}>
              <option value="sec">SEC</option>
              <option value="state">State securities regulator</option>
            </select>
          </label>
        </div>

        <h2 className="form-section">Calendar inputs</h2>
        <div className="form-grid">
          <div className="field">
            <span>Fiscal year end</span>
            <div className="inline-pair">
              <select aria-label="Month" value={mm} onChange={(e) => set('fiscal_year_end', `${e.target.value}-${dd}`)}>
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {fmtDate(`2026-${m}-15`, { month: 'long' })}
                  </option>
                ))}
              </select>
              <select aria-label="Day" value={dd} onChange={(e) => set('fiscal_year_end', `${mm}-${e.target.value}`)}>
                {Array.from({ length: daysIn }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
                  <option key={d} value={d}>
                    {Number(d)}
                  </option>
                ))}
              </select>
            </div>
            <span className="hint">Form ADV is due 90 days after, the brochure 120 days after.</span>
          </div>
          <label className="field">
            <span>Annual compliance review</span>
            <input type="date" value={f.annual_review_date ?? ''} onChange={(e) => set('annual_review_date', e.target.value || null)} />
            <span className="hint">Rule 206(4)-7. Defaults to 11 months after you joined.</span>
          </label>
          {f.has_custody && (
            <label className="field">
              <span>Custody surprise examination</span>
              <input type="date" value={f.custody_exam_date ?? ''} onChange={(e) => set('custody_exam_date', e.target.value || null)} />
              <span className="hint">The date your accountant sets.</span>
            </label>
          )}
        </div>
        <div className="checks-grid">
          <label className="check">
            <input type="checkbox" checked={f.has_retail_clients} onChange={(e) => set('has_retail_clients', e.target.checked)} />
            <span>Retail clients<small>{f.registration === 'sec' ? 'Form CRS applies' : 'Form CRS is for SEC-registered firms only'}</small></span>
          </label>
          <label className="check">
            <input type="checkbox" checked={f.files_13f} onChange={(e) => set('files_13f', e.target.checked)} />
            <span>Files Form 13F<small>$100 million or more in 13(f) securities; 45 days after each quarter</small></span>
          </label>
          <label className="check">
            <input type="checkbox" checked={f.has_private_funds} onChange={(e) => set('has_private_funds', e.target.checked)} />
            <span>Advises private funds<small>Form PF only from $150 million in private fund assets</small></span>
          </label>
          {f.has_private_funds && f.registration === 'sec' && (
            <label className="check">
              <input type="checkbox" checked={!!f.private_fund_aum_150m} onChange={(e) => set('private_fund_aum_150m', e.target.checked)} />
              <span>$150 million or more in private fund assets<small>At your last fiscal year end. Adds the Form PF filing.</small></span>
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={!!f.sole_access_person} onChange={(e) => set('sole_access_person', e.target.checked)} />
            <span>
              I am the only access person
              <small>No personal trading reports to yourself (Rule 204A-1(d)); you keep records of your own trades instead.</small>
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={f.has_custody} onChange={(e) => set('has_custody', e.target.checked)} />
            <span>Has custody<small>Annual surprise examination</small></span>
          </label>
          <label className="check">
            <input type="checkbox" checked={f.iar_ce_state} onChange={(e) => set('iar_ce_state', e.target.checked)} />
            <span>IARs in a state with CE<small>12 credits by 31 December</small></span>
          </label>
          <label className="check">
            <input type="checkbox" name="ai-processing" checked={!!f.ai_prereview} onChange={(e) => set('ai_prereview', e.target.checked)} />
            <span>
              AI processing (Anthropic): pre-review and screenshot reading
              <small>
                Off: rule checks only, and screenshots cannot be uploaded (PDF, Word and pasted text still work). On: the text of each new
                review is sent to Anthropic for a labeled AI read on top of the rule checks, and uploaded screenshots are sent so their text
                can be read. Anthropic does not train on API inputs by default and deletes them within 30 days, longer only if flagged under
                its usage policy (up to 2 years) or where the law requires. Plumb has no zero data retention agreement.{' '}
                <a href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data" target="_blank" rel="noopener">
                  Anthropic's retention policy
                </a>
                .
              </small>
            </span>
          </label>
        </div>

        <div className="form-actions">
          <button className="button" type="submit" disabled={busy || !canWrite}>
            {busy ? 'Saving…' : 'Save profile'}
          </button>
          <button className="button outline" type="button" onClick={regenerate} disabled={!canWrite || regen === 'working'}>
            {regen === 'working' ? 'Regenerating' : 'Regenerate calendar'}
          </button>
        </div>
        {saved && <p className="notice ok" style={{ marginTop: 16 }}>{saved}</p>}
        {regen && regen !== 'working' && <p className="notice ok" style={{ marginTop: 16 }}>{regen} <Link to="/app/calendar">Open the calendar</Link></p>}
        <ErrorLine>{problem}</ErrorLine>
      </form>
    </>
  );
}
