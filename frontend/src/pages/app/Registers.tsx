import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError, fmtDate, NOTICE_72H, type Notice72hEvidence, type Promoter, type PromoterKind, type Vendor } from '../../api';
import { dueLabel, Empty, ErrorLine, LoadError, PageHead, Skeleton, toast, useLoad, useSession } from './ui';

/* The add/edit form. Opens with the first field focused, closes on Escape, and is
   scrolled into view so on a phone it is never off-screen above the table. */
function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    el?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="drawer" ref={ref} role="region" aria-label={title}>
      <div className="panel-head">
        <h2>{title}</h2>
        <button className="button link" type="button" onClick={onClose}>
          Close without saving
        </button>
      </div>
      {children}
    </div>
  );
}

const NOTICE_SHORT: Record<Notice72hEvidence, string> = {
  contract: 'Contract',
  terms: 'Vendor terms',
  attestation: 'Attestation',
  none: 'None yet',
};

const yesNo = (v: boolean | null | undefined) => (v == null ? '' : v ? 'Yes' : 'No');

/* ============================================================= promoters */

const KIND_LABEL: Record<PromoterKind, string> = {
  testimonial: 'Testimonial',
  endorsement: 'Endorsement',
  rating: 'Third-party rating',
};

const blankPromoter: Omit<Promoter, 'id'> = {
  name: '',
  kind: 'testimonial',
  is_client: true,
  compensated: false,
  compensation_desc: '',
  compensation_12m_usd: 0,
  agreement_on_file: false,
  agreement_date: '',
  disclosure_text: '',
  rating_provider: '',
  rating_date: '',
  rating_period: '',
  notes: '',
};

function promoterGaps(p: Promoter): string[] {
  const g: string[] = [];
  if (p.compensated && (p.compensation_12m_usd ?? 0) > 1000 && !p.agreement_on_file) g.push('TE-4 · no written agreement');
  if (p.kind !== 'rating' && !p.disclosure_text) g.push('TE-1 · no disclosure text');
  if (p.kind === 'rating' && (!p.rating_date || !p.rating_provider || !p.rating_period)) g.push('TR-1 to 3 · date, period or provider missing');
  return g;
}

export function Promoters() {
  const { canWrite } = useSession();
  const { data, setData, error, status, loading, reload } = useLoad(() => api.promoters());
  const [editing, setEditing] = useState<Promoter | Omit<Promoter, 'id'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [nameErr, setNameErr] = useState('');
  const close = useRef(() => setEditing(null)).current;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || busy) return;
    if (!editing.name.trim()) return setNameErr('Give the person, firm or rating a name.');
    setNameErr('');
    setBusy(true);
    setProblem('');
    const body = { ...editing, compensation_12m_usd: Number(editing.compensation_12m_usd) || 0 };
    for (const k of ['agreement_date', 'rating_date'] as const) if (!body[k]) body[k] = null;
    try {
      if ('id' in editing) {
        const row = await api.updatePromoter(editing.id, body);
        setData((d) => (d ?? []).map((x) => (x.id === row.id ? row : x)));
        toast(`${row.name} updated. The change is in the evidence chain.`);
      } else {
        const row = await api.createPromoter(body);
        setData((d) => [...(d ?? []), row]);
        toast(`${row.name} added to the register.`);
      }
      setEditing(null);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: Promoter) => {
    if (!confirm(`Remove ${p.name} from the register? The record is kept and the removal is noted in the evidence chain.`)) return;
    const before = data;
    setData((d) => (d ?? []).filter((x) => x.id !== p.id));
    setEditing(null);
    try {
      await api.deletePromoter(p.id);
      toast(`${p.name} removed from the register.`);
    } catch (err) {
      setData(before);
      toast((err as ApiError).detail, 'error');
    }
  };

  const set = <K extends keyof Promoter>(k: K, v: Promoter[K]) => setEditing((e) => (e ? { ...e, [k]: v } : e));

  return (
    <>
      <PageHead
        eyebrow="Register · Rule 206(4)-1(b)"
        title="Promoters & ratings"
        lede="Every testimonial, endorsement and third-party rating you use in marketing, with what was paid and what you disclose."
      >
        {canWrite && !editing && (
          <button className="button small" onClick={() => { setProblem(''); setNameErr(''); setEditing({ ...blankPromoter }); }}>
            Add entry
          </button>
        )}
      </PageHead>

      {editing && (
        <Drawer title={'id' in editing ? `Edit ${editing.name}` : 'New entry'} onClose={close}>
          <form onSubmit={save} noValidate aria-busy={busy}>
            <div className="form-grid">
              <div>
              <label className={'field' + (nameErr ? ' invalid' : '')}>
                <span>Name</span>
                <input
                  value={editing.name}
                  onChange={(e) => { set('name', e.target.value); setNameErr(''); }}
                  required
                  aria-invalid={!!nameErr}
                  aria-describedby={nameErr ? 'p-name-err' : undefined}
                  placeholder="Person, firm or rating"
                />
              </label>
              {nameErr && <span className="field-error" id="p-name-err">{nameErr}</span>}
              </div>
              <label className="field">
                <span>Type</span>
                <select value={editing.kind} onChange={(e) => set('kind', e.target.value as PromoterKind)}>
                  {Object.entries(KIND_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="checks-row">
              {editing.kind !== 'rating' && (
                <label className="check">
                  <input type="checkbox" checked={!!editing.is_client} onChange={(e) => set('is_client', e.target.checked)} />
                  <span>Current client</span>
                </label>
              )}
              <label className="check">
                <input type="checkbox" checked={editing.compensated} onChange={(e) => set('compensated', e.target.checked)} />
                <span>Compensated, cash or non-cash</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={editing.agreement_on_file} onChange={(e) => set('agreement_on_file', e.target.checked)} />
                <span>Written agreement on file</span>
              </label>
            </div>
            {editing.compensated && (
              <div className="form-grid">
                <label className="field">
                  <span>What was paid</span>
                  <input value={editing.compensation_desc ?? ''} onChange={(e) => set('compensation_desc', e.target.value)} placeholder="Referral fee, gift card, license fee" />
                </label>
                <label className="field">
                  <span>Paid in last 12 months, USD</span>
                  <input type="number" min={0} step={1} value={editing.compensation_12m_usd ?? 0} onChange={(e) => set('compensation_12m_usd', Number(e.target.value))} />
                  <span className="hint">Over $1,000 needs a written agreement.</span>
                </label>
              </div>
            )}
            {editing.agreement_on_file && (
              <label className="field" style={{ maxWidth: 260 }}>
                <span>Agreement dated</span>
                <input type="date" value={editing.agreement_date ?? ''} onChange={(e) => set('agreement_date', e.target.value)} />
              </label>
            )}
            {editing.kind === 'rating' && (
              <div className="form-grid three-up">
                <label className="field">
                  <span>Provider</span>
                  <input value={editing.rating_provider ?? ''} onChange={(e) => set('rating_provider', e.target.value)} placeholder="Who created the rating" />
                </label>
                <label className="field">
                  <span>Date of rating</span>
                  <input type="date" value={editing.rating_date ?? ''} onChange={(e) => set('rating_date', e.target.value)} />
                </label>
                <label className="field">
                  <span>Period it covers</span>
                  <input value={editing.rating_period ?? ''} onChange={(e) => set('rating_period', e.target.value)} placeholder="1 Jan to 31 Dec 2025" />
                </label>
              </div>
            )}
            <label className="field">
              <span>Disclosure text used</span>
              <textarea rows={3} style={{ minHeight: 80 }} value={editing.disclosure_text ?? ''} onChange={(e) => set('disclosure_text', e.target.value)} placeholder="Exactly as it appears next to the testimonial or rating." />
            </label>
            <label className="field">
              <span>Notes</span>
              <input value={editing.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Where it is used, since when" />
            </label>
            <div className="form-actions">
              <button className="button" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save entry'}
              </button>
              {'id' in editing && (
                <button className="button link" type="button" onClick={() => remove(editing as Promoter)}>
                  Remove from register
                </button>
              )}
            </div>
            <ErrorLine>{problem}</ErrorLine>
          </form>
        </Drawer>
      )}

      {loading && !data && <Skeleton rows={3} tall />}
      <LoadError error={error} status={status} onRetry={reload} what="the register" />
      {!editing && <ErrorLine>{problem}</ErrorLine>}
      {data && data.length === 0 && !editing && (
        <Empty title="The register is empty.">
          <p>
            If your marketing quotes a client, names a referral partner, or shows an award or rating, add it here with what was paid
            and the disclosure you use. If you use none, there is nothing to add.
          </p>
          {canWrite && (
            <p style={{ marginTop: 16 }}>
              <button className="button small" onClick={() => setEditing({ ...blankPromoter })}>
                Add the first entry
              </button>
            </p>
          )}
        </Empty>
      )}
      {data && data.length > 0 && (
        <table className="data">
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Paid</th>
              <th>Agreement</th>
              <th>Rating date · provider</th>
              <th>Gaps</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.map((p) => {
              const gaps = promoterGaps(p);
              return (
                <tr key={p.id}>
                  <td data-label="Name" className="primary">
                    {p.name}
                    {p.kind !== 'rating' && p.is_client != null && <small>{p.is_client ? 'client' : 'not a client'}</small>}
                  </td>
                  <td data-label="Type">{KIND_LABEL[p.kind]}</td>
                  <td data-label="Paid" className="mono-cell">
                    {p.compensated ? `$${(p.compensation_12m_usd ?? 0).toLocaleString('en-US')}` : 'No'}
                  </td>
                  <td data-label="Agreement" className="mono-cell">
                    {p.agreement_on_file ? fmtDate(p.agreement_date) || 'Yes' : 'None'}
                  </td>
                  <td data-label="Rating" className="mono-cell">
                    {p.kind === 'rating' ? [fmtDate(p.rating_date), p.rating_provider].filter(Boolean).join(' · ') || 'missing' : ''}
                  </td>
                  <td data-label="Gaps">
                    {gaps.length === 0 ? (
                      <span className="tag ok">Complete</span>
                    ) : (
                      gaps.map((g) => (
                        <span key={g} className={'sev ' + (g.startsWith('TE-4') ? 'high' : 'medium')} style={{ marginRight: 4, marginBottom: 4 }}>
                          {g}
                        </span>
                      ))
                    )}
                  </td>
                  <td className="actions-cell">
                    {canWrite && (
                      <button className="button link" onClick={() => { setProblem(''); setEditing({ ...p }); }} aria-label={`Edit ${p.name}`}>
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

/* =============================================================== vendors */

const blankVendor: Omit<Vendor, 'id'> = {
  name: '',
  service: '',
  touches_customer_info: true,
  due_diligence_date: '',
  notice_72h_evidence: 'none',
  next_review_date: '',
  notes: '',
};

export function Vendors() {
  const { canWrite } = useSession();
  const { data, setData, error, status, loading, reload } = useLoad(() => api.vendors());
  const [editing, setEditing] = useState<Vendor | Omit<Vendor, 'id'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [errs, setErrs] = useState<{ name?: string; service?: string }>({});
  const close = useRef(() => setEditing(null)).current;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || busy) return;
    const next: typeof errs = {};
    if (!editing.name.trim()) next.name = 'Give the vendor a name.';
    if (!editing.service.trim()) next.service = 'Say what the vendor does for you, for example "CRM" or "Custodian".';
    setErrs(next);
    if (next.name || next.service) return;
    setBusy(true);
    setProblem('');
    const body = { ...editing };
    for (const k of ['due_diligence_date', 'next_review_date'] as const) if (!body[k]) body[k] = null;
    try {
      if ('id' in editing) {
        const row = await api.updateVendor(editing.id, body);
        setData((d) => (d ?? []).map((x) => (x.id === row.id ? row : x)));
        toast(`${row.name} updated. The change is in the evidence chain.`);
      } else {
        const row = await api.createVendor(body);
        setData((d) => [...(d ?? []), row]);
        toast(`${row.name} added to the vendor register.`);
      }
      setEditing(null);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (v: Vendor) => {
    if (!confirm(`Remove ${v.name} from the register? The record is kept and the removal is noted in the evidence chain.`)) return;
    const before = data;
    setData((d) => (d ?? []).filter((x) => x.id !== v.id));
    setEditing(null);
    try {
      await api.deleteVendor(v.id);
      toast(`${v.name} removed from the register.`);
    } catch (err) {
      setData(before);
      toast((err as ApiError).detail, 'error');
    }
  };

  const set = <K extends keyof Vendor>(k: K, val: Vendor[K]) => setEditing((e) => (e ? { ...e, [k]: val } : e));
  const sorted = [...(data ?? [])].sort((a, b) => (a.next_review_date ?? '9999').localeCompare(b.next_review_date ?? '9999'));

  return (
    <>
      <PageHead
        eyebrow="Register · Regulation S-P"
        title="Vendors"
        lede="Service providers that touch customer information: due diligence, how you know each will tell you of a breach within 72 hours, and when each is next reviewed."
      >
        {canWrite && !editing && (
          <button className="button small" onClick={() => { setProblem(''); setErrs({}); setEditing({ ...blankVendor }); }}>
            Add vendor
          </button>
        )}
      </PageHead>

      {editing && (
        <Drawer title={'id' in editing ? `Edit ${editing.name}` : 'New vendor'} onClose={close}>
          <form onSubmit={save} noValidate aria-busy={busy}>
            <div className="form-grid">
              <div>
              <label className={'field' + (errs.name ? ' invalid' : '')}>
                <span>Vendor</span>
                <input
                  value={editing.name}
                  onChange={(e) => { set('name', e.target.value); setErrs((x) => ({ ...x, name: undefined })); }}
                  required
                  aria-invalid={!!errs.name}
                  aria-describedby={errs.name ? 'v-name-err' : undefined}
                  placeholder="Company name"
                />
              </label>
              {errs.name && <span className="field-error" id="v-name-err">{errs.name}</span>}
              </div>
              <div>
              <label className={'field' + (errs.service ? ' invalid' : '')}>
                <span>Service</span>
                <input
                  value={editing.service}
                  onChange={(e) => { set('service', e.target.value); setErrs((x) => ({ ...x, service: undefined })); }}
                  required
                  aria-invalid={!!errs.service}
                  aria-describedby={errs.service ? 'v-svc-err' : undefined}
                  placeholder="CRM, custodian, email archiving"
                />
              </label>
              {errs.service && <span className="field-error" id="v-svc-err">{errs.service}</span>}
              </div>
            </div>
            <div className="checks-row">
              <label className="check">
                <input type="checkbox" checked={editing.touches_customer_info} onChange={(e) => set('touches_customer_info', e.target.checked)} />
                <span>Touches customer information</span>
              </label>
            </div>
            <fieldset className="radio-list">
              <legend>72-hour breach notice: how do you know?</legend>
              <div className="opts">
                {NOTICE_72H.map((o) => (
                  <label key={o.value} className={editing.notice_72h_evidence === o.value ? 'on' : ''}>
                    <input
                      type="radio"
                      name="notice_72h_evidence"
                      value={o.value}
                      checked={editing.notice_72h_evidence === o.value}
                      onChange={() => set('notice_72h_evidence', o.value)}
                    />
                    <span>
                      {o.label}
                      <small>{o.hint}</small>
                    </span>
                  </label>
                ))}
              </div>
              <p className="muted small" style={{ margin: '8px 0 0' }}>
                Reg S-P (as amended 2024) requires you to oversee providers so they notify you within 72 hours of a breach. It does not
                require a contract: the vendor's terms or a written attestation count. Note where it is in Notes.
              </p>
            </fieldset>
            <div className="form-grid">
              <label className="field">
                <span>Due diligence done</span>
                <input type="date" value={editing.due_diligence_date ?? ''} onChange={(e) => set('due_diligence_date', e.target.value)} />
              </label>
              <label className="field">
                <span>Next review</span>
                <input type="date" value={editing.next_review_date ?? ''} onChange={(e) => set('next_review_date', e.target.value)} />
              </label>
            </div>
            <label className="field">
              <span>Notes</span>
              <input value={editing.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="What you checked, where the contract is kept" />
            </label>
            <div className="form-actions">
              <button className="button" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save vendor'}
              </button>
              {'id' in editing && (
                <button className="button link" type="button" onClick={() => remove(editing as Vendor)}>
                  Remove from register
                </button>
              )}
            </div>
            <ErrorLine>{problem}</ErrorLine>
          </form>
        </Drawer>
      )}

      {loading && !data && <Skeleton rows={3} tall />}
      <LoadError error={error} status={status} onRetry={reload} what="the vendor register" />
      {!editing && <ErrorLine>{problem}</ErrorLine>}
      {data && data.length === 0 && !editing && (
        <Empty title="No vendors recorded yet.">
          <p>
            Start with the providers that hold client information: your custodian, CRM, email, and email or text archiving. For each,
            note when you checked them and how you know they will tell you of a breach within 72 hours.
          </p>
          {canWrite && (
            <p style={{ marginTop: 16 }}>
              <button className="button small" onClick={() => setEditing({ ...blankVendor })}>
                Add your first vendor
              </button>
            </p>
          )}
        </Empty>
      )}
      {sorted.length > 0 && (
        <table className="data">
          <thead>
            <tr>
              <th>Vendor</th>
              <th>Customer info</th>
              <th>Due diligence</th>
              <th>72-hour notice</th>
              <th>Next review</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((v) => {
              const due = v.next_review_date ? dueLabel(v.next_review_date) : null;
              return (
                <tr key={v.id}>
                  <td data-label="Vendor" className="primary">
                    {v.name}
                    <small>{v.service}</small>
                  </td>
                  <td data-label="Customer info">{yesNo(v.touches_customer_info)}</td>
                  <td data-label="Due diligence" className="mono-cell">
                    {v.due_diligence_date ? fmtDate(v.due_diligence_date) : <span className="sev medium">not done</span>}
                  </td>
                  <td data-label="72-hour notice">
                    {v.notice_72h_evidence && v.notice_72h_evidence !== 'none' ? (
                      <span className="tag ok">{NOTICE_SHORT[v.notice_72h_evidence]}</span>
                    ) : (
                      <span className="sev medium">none yet</span>
                    )}
                  </td>
                  <td data-label="Next review" className="mono-cell">
                    {v.next_review_date ? (
                      <>
                        {fmtDate(v.next_review_date)}
                        {due && due.tone && <small className={'due ' + due.tone}>{due.text}</small>}
                      </>
                    ) : (
                      ''
                    )}
                  </td>
                  <td className="actions-cell">
                    {canWrite && (
                      <button className="button link" onClick={() => { setProblem(''); setErrs({}); setEditing({ ...v }); }} aria-label={`Edit ${v.name}`}>
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
