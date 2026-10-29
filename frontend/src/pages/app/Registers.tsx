import { useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError, fmtDate, type Promoter, type PromoterKind, type Vendor } from '../../api';
import { dueLabel, Empty, ErrorLine, Loading, PageHead, useLoad, useSession } from './ui';

function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="drawer">
      <div className="panel-head">
        <h2>{title}</h2>
        <button className="button link" type="button" onClick={onClose}>
          Close
        </button>
      </div>
      {children}
    </div>
  );
}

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
  const { data, setData, error, loading } = useLoad(() => api.promoters());
  const [editing, setEditing] = useState<Promoter | Omit<Promoter, 'id'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setProblem('');
    const body = { ...editing, compensation_12m_usd: Number(editing.compensation_12m_usd) || 0 };
    for (const k of ['agreement_date', 'rating_date'] as const) if (!body[k]) body[k] = null;
    try {
      if ('id' in editing) {
        const row = await api.updatePromoter(editing.id, body);
        setData((d) => (d ?? []).map((x) => (x.id === row.id ? row : x)));
      } else {
        const row = await api.createPromoter(body);
        setData((d) => [...(d ?? []), row]);
      }
      setEditing(null);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: Promoter) => {
    if (!confirm(`Remove ${p.name} from the register? The removal is recorded in the evidence chain.`)) return;
    try {
      await api.deletePromoter(p.id);
      setData((d) => (d ?? []).filter((x) => x.id !== p.id));
      setEditing(null);
    } catch (err) {
      setProblem((err as ApiError).detail);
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
          <button className="button small" onClick={() => setEditing({ ...blankPromoter })}>
            Add entry
          </button>
        )}
      </PageHead>

      {editing && (
        <Drawer title={'id' in editing ? `Edit ${editing.name}` : 'New entry'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <div className="form-grid">
              <label className="field">
                <span>Name</span>
                <input value={editing.name} onChange={(e) => set('name', e.target.value)} required placeholder="Person, firm or rating" />
              </label>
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
                  <input value={editing.compensation_desc ?? ''} onChange={(e) => set('compensation_desc', e.target.value)} placeholder="Referral fee, gift card, licence fee" />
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
                {busy ? 'Saving' : 'Save entry'}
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

      {loading && !data && <Loading />}
      <ErrorLine>{!editing && (error || problem)}</ErrorLine>
      {data && data.length === 0 && (
        <Empty title="The register is empty.">
          <p>If your marketing quotes a client, names a referral partner or shows an award, it belongs here.</p>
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
                      <button className="button link" onClick={() => setEditing({ ...p })}>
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
  breach_notice_72h: false,
  next_review_date: '',
  notes: '',
};

export function Vendors() {
  const { canWrite } = useSession();
  const { data, setData, error, loading } = useLoad(() => api.vendors());
  const [editing, setEditing] = useState<Vendor | Omit<Vendor, 'id'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setProblem('');
    const body = { ...editing };
    for (const k of ['due_diligence_date', 'next_review_date'] as const) if (!body[k]) body[k] = null;
    try {
      if ('id' in editing) {
        const row = await api.updateVendor(editing.id, body);
        setData((d) => (d ?? []).map((x) => (x.id === row.id ? row : x)));
      } else {
        const row = await api.createVendor(body);
        setData((d) => [...(d ?? []), row]);
      }
      setEditing(null);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (v: Vendor) => {
    if (!confirm(`Remove ${v.name} from the register? The removal is recorded in the evidence chain.`)) return;
    try {
      await api.deleteVendor(v.id);
      setData((d) => (d ?? []).filter((x) => x.id !== v.id));
      setEditing(null);
    } catch (err) {
      setProblem((err as ApiError).detail);
    }
  };

  const set = <K extends keyof Vendor>(k: K, val: Vendor[K]) => setEditing((e) => (e ? { ...e, [k]: val } : e));
  const sorted = [...(data ?? [])].sort((a, b) => (a.next_review_date ?? '9999').localeCompare(b.next_review_date ?? '9999'));

  return (
    <>
      <PageHead
        eyebrow="Register · Regulation S-P"
        title="Vendors"
        lede="Service providers that touch customer information: due diligence, the 72-hour breach notice clause, and when each is next reviewed."
      >
        {canWrite && !editing && (
          <button className="button small" onClick={() => setEditing({ ...blankVendor })}>
            Add vendor
          </button>
        )}
      </PageHead>

      {editing && (
        <Drawer title={'id' in editing ? `Edit ${editing.name}` : 'New vendor'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <div className="form-grid">
              <label className="field">
                <span>Vendor</span>
                <input value={editing.name} onChange={(e) => set('name', e.target.value)} required placeholder="Company name" />
              </label>
              <label className="field">
                <span>Service</span>
                <input value={editing.service} onChange={(e) => set('service', e.target.value)} required placeholder="CRM, custodian, email archiving" />
              </label>
            </div>
            <div className="checks-row">
              <label className="check">
                <input type="checkbox" checked={editing.touches_customer_info} onChange={(e) => set('touches_customer_info', e.target.checked)} />
                <span>Touches customer information</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={editing.breach_notice_72h} onChange={(e) => set('breach_notice_72h', e.target.checked)} />
                <span>
                  Contract requires breach notice within 72 hours
                  <small>Reg S-P service provider oversight, as amended 2024</small>
                </span>
              </label>
            </div>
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
                {busy ? 'Saving' : 'Save vendor'}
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

      {loading && !data && <Loading />}
      <ErrorLine>{!editing && (error || problem)}</ErrorLine>
      {data && data.length === 0 && (
        <Empty title="No vendors recorded.">
          <p>Start with your custodian, CRM, email and archiving providers.</p>
        </Empty>
      )}
      {sorted.length > 0 && (
        <table className="data">
          <thead>
            <tr>
              <th>Vendor</th>
              <th>Customer info</th>
              <th>Due diligence</th>
              <th>72-hour clause</th>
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
                  <td data-label="72-hour clause">
                    {v.breach_notice_72h ? <span className="tag ok">In contract</span> : <span className="sev medium">missing</span>}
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
                      <button className="button link" onClick={() => setEditing({ ...v })}>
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
