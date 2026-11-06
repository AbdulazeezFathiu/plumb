/* The compliance program: written policies and procedures, the annual review, the Form CRS
   delivery log and team seats. Everything here lands in the exam binder. */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  api,
  ApiError,
  fmtDate,
  fmtDateTime,
  type AnnualItem,
  type AnnualReview as AnnualReviewT,
  type CrsDelivery,
  type MarketingChannel,
  type PolicyAnswers,
  type PolicyVersion,
  type ReviewAnswer,
  type Service,
  type TeamInvite,
  type ConsultantActivity,
  EXPORT_LABEL,
} from '../../api';
import { Empty, ErrorLine, Hash, LoadError, PageHead, saveDownload, Skeleton, toast, useLoad, useSession } from './ui';

const today = () => new Date().toISOString().slice(0, 10);

/* ============================================================ manual view */

/** Plumb's markdown-lite: '# ' title, '## ' section, '### ' sub, '- ' bullet, '> ' note. */
type Block = { t: 'h1' | 'h2' | 'h3' | 'p' | 'note'; text: string; id?: string } | { t: 'ul'; items: string[] };

export function parseManual(text: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  let list: string[] = [];
  let n = 0;
  const flush = () => {
    if (para.length) out.push({ t: 'p', text: para.join(' ') });
    if (list.length) out.push({ t: 'ul', items: list });
    para = [];
    list = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    if (line.startsWith('# ')) {
      flush();
      out.push({ t: 'h1', text: line.slice(2) });
    } else if (line.startsWith('## ')) {
      flush();
      out.push({ t: 'h2', text: line.slice(3), id: `sec-${++n}` });
    } else if (line.startsWith('### ')) {
      flush();
      out.push({ t: 'h3', text: line.slice(4) });
    } else if (line.startsWith('- ')) {
      if (para.length) {
        out.push({ t: 'p', text: para.join(' ') });
        para = [];
      }
      list.push(line.slice(2));
    } else if (line.startsWith('> ')) {
      flush();
      out.push({ t: 'note', text: line.slice(2) });
    } else {
      if (list.length) flush();
      para.push(line.trim());
    }
  }
  flush();
  return out;
}

function ManualView({ m }: { m: PolicyVersion }) {
  const blocks = useMemo(() => parseManual(m.content ?? ''), [m.content]);
  const sections = blocks.filter((b): b is { t: 'h2'; text: string; id?: string } => b.t === 'h2');
  return (
    <div className="manual-wrap">
      <nav className="manual-toc" aria-label="Sections">
        <span className="label">Sections</span>
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`}>
            {s.text}
          </a>
        ))}
      </nav>
      <article className="manual">
        {blocks.map((b, i) => {
          if (b.t === 'h1') return <h2 className="manual-title" key={i}>{b.text}</h2>;
          if (b.t === 'h2') return <h3 key={i} id={b.id}>{b.text}</h3>;
          if (b.t === 'h3') return <h4 key={i}>{b.text}</h4>;
          if (b.t === 'note') {
            if (m.status === 'adopted' && b.text.startsWith('DRAFT for the Chief Compliance Officer'))
              return (
                <p className="manual-note adopted" key={i}>
                  Adopted version {m.version}, effective {fmtDate(m.effective_date)}, signed by {m.signed_name}. Plumb is a record-keeping tool, not legal advice.
                </p>
              );
            return <p className={'manual-note' + (b.text.startsWith('DRAFT') ? ' draft' : '')} key={i}>{b.text}</p>;
          }
          if (b.t === 'ul')
            return (
              <ul key={i}>
                {b.items.map((it, j) => (
                  <li key={j}>{it}</li>
                ))}
              </ul>
            );
          return <p key={i}>{b.text}</p>;
        })}
      </article>
    </div>
  );
}

/* ========================================================= questionnaire */

const SERVICE_LABEL: Record<Service, string> = {
  portfolio_management: 'Portfolio management',
  financial_planning: 'Financial planning',
  pension_consulting: 'Pension or retirement plan consulting',
  adviser_selection: 'Selecting other advisers',
  wrap_fee: 'Wrap fee program',
};
const CHANNEL_LABEL: Record<MarketingChannel, string> = {
  website: 'Website',
  social: 'Social media',
  newsletter: 'Newsletter or blog',
  email: 'Email to many people',
  seminars: 'Seminars or webinars',
  video: 'Video or podcast',
  print: 'Print or slides',
};

function toggle<T>(list: T[], v: T, on: boolean): T[] {
  return on ? (list.includes(v) ? list : [...list, v]) : list.filter((x) => x !== v);
}

function YesNo({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="qa-row">
      <div className="qa-q">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="seg" role="radiogroup" aria-label={label}>
        <button type="button" role="radio" aria-checked={value} className={value ? 'on' : ''} onClick={() => onChange(true)}>
          Yes
        </button>
        <button type="button" role="radio" aria-checked={!value} className={!value ? 'on' : ''} onClick={() => onChange(false)}>
          No
        </button>
      </div>
    </div>
  );
}

function Questionnaire({
  initial,
  busy,
  replacing,
  onSubmit,
  onCancel,
}: {
  initial: PolicyAnswers;
  busy: boolean;
  replacing: boolean;
  onSubmit: (a: PolicyAnswers) => void;
  onCancel?: () => void;
}) {
  const [a, setA] = useState<PolicyAnswers>(initial);
  const [vendorText, setVendorText] = useState((initial.vendors ?? []).join('\n'));
  const [problem, setProblem] = useState('');
  const set = <K extends keyof PolicyAnswers>(k: K, v: PolicyAnswers[K]) => setA((x) => ({ ...x, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!a.cco_name.trim()) return setProblem('Name the Chief Compliance Officer. The manual designates them.');
    if (!a.services.length) return setProblem('Pick at least one service the firm provides.');
    if (replacing && !confirm('Rewrite the open draft from these answers? Edits you made to the draft text will be replaced.')) return;
    setProblem('');
    onSubmit({ ...a, vendors: vendorText.split('\n').map((v) => v.trim()).filter(Boolean) });
  };

  return (
    <form className="form-sheet qa" onSubmit={submit} noValidate aria-busy={busy}>
      <h2 className="form-section">The firm</h2>
      <div className="form-grid">
        <label className="field">
          <span>Chief Compliance Officer</span>
          <input value={a.cco_name} onChange={(e) => set('cco_name', e.target.value)} placeholder="Full name" autoComplete="name" />
        </label>
        <label className="field">
          <span>Their title</span>
          <input value={a.cco_title} onChange={(e) => set('cco_title', e.target.value)} />
        </label>
        <label className="field">
          <span>People at the firm</span>
          <input type="number" min={1} max={500} value={a.staff_count} onChange={(e) => set('staff_count', Math.max(1, Number(e.target.value) || 1))} />
          <span className="hint">Including you.</span>
        </label>
        <label className="field">
          <span>Registered with</span>
          <select value={a.registration} onChange={(e) => set('registration', e.target.value as PolicyAnswers['registration'])}>
            <option value="sec">SEC</option>
            <option value="state">A state securities regulator</option>
          </select>
        </label>
        {a.registration === 'state' && (
          <label className="field">
            <span>Which state</span>
            <input value={a.state_name} onChange={(e) => set('state_name', e.target.value)} placeholder="e.g. Ohio" />
          </label>
        )}
      </div>

      <h2 className="form-section">Services</h2>
      <div className="checks-grid">
        {(Object.keys(SERVICE_LABEL) as Service[]).map((s) => (
          <label className="check" key={s}>
            <input type="checkbox" checked={a.services.includes(s)} onChange={(e) => set('services', toggle(a.services, s, e.target.checked))} />
            <span>{SERVICE_LABEL[s]}</span>
          </label>
        ))}
      </div>
      <YesNo label="Discretionary authority over client accounts" hint="You place trades without asking first." value={a.discretionary} onChange={(v) => set('discretionary', v)} />
      <YesNo label="Retail clients" hint="Individuals investing for themselves." value={a.retail_clients} onChange={(v) => set('retail_clients', v)} />
      <YesNo label="Votes proxies for clients" value={a.proxy_voting} onChange={(v) => set('proxy_voting', v)} />
      <YesNo label="Advises private funds" value={a.private_funds} onChange={(v) => set('private_funds', v)} />
      <YesNo label="Government entity clients" hint="Brings in the pay to play rule." value={a.government_clients} onChange={(v) => set('government_clients', v)} />

      <h2 className="form-section">Custody</h2>
      <div className="decision-options">
        {(
          [
            ['none', 'No custody', 'You never hold client money or securities and do not deduct fees.'],
            ['fee_deduction', 'Fee deduction only', 'The custodian pays your fees from client accounts.'],
            ['full', 'Other custody', 'Standing letters, trustee roles, or a fund you run.'],
          ] as const
        ).map(([v, l, h]) => (
          <label key={v} className={'opt' + (a.custody === v ? ' on' : '')}>
            <input type="radio" name="custody" checked={a.custody === v} onChange={() => set('custody', v)} />
            <span>
              {l}
              <small className="opt-hint">{h}</small>
            </span>
          </label>
        ))}
      </div>

      <h2 className="form-section">Marketing</h2>
      <div className="checks-grid">
        {(Object.keys(CHANNEL_LABEL) as MarketingChannel[]).map((c) => (
          <label className="check" key={c}>
            <input type="checkbox" checked={a.channels.includes(c)} onChange={(e) => set('channels', toggle(a.channels, c, e.target.checked))} />
            <span>{CHANNEL_LABEL[c]}</span>
          </label>
        ))}
      </div>
      <YesNo label="Uses testimonials, endorsements or paid promoters" value={a.testimonials} onChange={(v) => set('testimonials', v)} />
      <YesNo label="Advertises third-party ratings or awards" value={a.ratings} onChange={(v) => set('ratings', v)} />
      <YesNo label="Shows investment performance" value={a.performance} onChange={(v) => set('performance', v)} />

      <h2 className="form-section">People and trading</h2>
      <YesNo
        label="The owner is the only access person"
        hint="No reports to yourself; you keep records of your own trades (Rule 204A-1(d))."
        value={a.sole_access_person}
        onChange={(v) => set('sole_access_person', v)}
      />
      {!a.sole_access_person && (
        <YesNo label="Staff hold or trade reportable securities" value={a.personal_trading} onChange={(v) => set('personal_trading', v)} />
      )}
      <YesNo label="Anyone has outside business activities" hint="Insurance sales, board seats, another business." value={a.outside_activities} onChange={(v) => set('outside_activities', v)} />

      <h2 className="form-section">Vendors and records</h2>
      <div className="form-grid">
        <label className="field">
          <span>Service providers with client information</span>
          <textarea rows={5} value={vendorText} onChange={(e) => setVendorText(e.target.value)} placeholder={'One per line, e.g.\nSchwab Advisor Services\nWealthbox'} />
          <span className="hint">Filled from your vendor register. Listed in the Reg S-P section.</span>
        </label>
        <label className="field">
          <span>Email archiving provider</span>
          <input value={a.archiving_vendor} onChange={(e) => set('archiving_vendor', e.target.value)} placeholder="e.g. Smarsh, Global Relay" />
          <span className="hint">Optional.</span>
        </label>
      </div>

      <p className="notice" style={{ marginTop: 18 }}>
        Plumb writes the draft from templates with rule citations. Nothing is sent to an AI model. It is a starting point for you to edit and adopt, not legal advice.
      </p>
      <div className="form-actions" style={{ marginTop: 16 }}>
        <button className="button" type="submit" disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" /> Writing the draft
            </>
          ) : replacing ? (
            'Rewrite the draft'
          ) : (
            'Write my draft'
          )}
        </button>
        {onCancel && (
          <button className="button link" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      <ErrorLine>{problem}</ErrorLine>
    </form>
  );
}

/* ============================================================== policies */

export function Policies() {
  const { canWrite, me } = useSession();
  const [params, setParams] = useSearchParams();
  const idx = useLoad(() => api.policies());
  const shownId = Number(params.get('v')) || idx.data?.draft_id || idx.data?.current_id || null;
  const [doc, setDoc] = useState<PolicyVersion | null>(null);
  const [mode, setMode] = useState<'view' | 'edit' | 'adopt' | 'questions'>('view');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sign, setSign] = useState({ signed_name: '', signed_title: 'Chief Compliance Officer', effective_date: today(), confirm: false });

  useEffect(() => {
    if (!shownId) return setDoc(null);
    let live = true;
    api.policy(shownId).then(
      (d) => live && setDoc(d),
      (e) => live && setProblem((e as ApiError).detail),
    );
    return () => {
      live = false;
    };
  }, [shownId]);

  useEffect(() => {
    if (idx.data && !idx.data.versions.length) setMode('questions');
  }, [idx.data]);

  const after = async (d: PolicyVersion, msg: string) => {
    setDoc(d);
    await idx.reload();
    setParams({ v: String(d.id) }, { replace: true });
    setMode('view');
    toast(msg);
  };

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await fn();
    } catch (e) {
      setProblem((e as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const generate = (a: PolicyAnswers) =>
    run(async () => {
      const d = await api.generatePolicy(a);
      await after(d, `Draft version ${d.version} written. Read it, edit anything that does not match how you work, then adopt it.`);
    });
  const saveText = () =>
    run(async () => {
      const d = await api.editPolicy(doc!.id, text);
      await after(d, 'Draft saved. The edit is in the evidence chain.');
    });
  const revise = () =>
    run(async () => {
      const d = await api.revisePolicy(doc!.id);
      await after(d, `Revision started as draft version ${d.version}.`);
    });
  const adopt = (e: FormEvent) => {
    e.preventDefault();
    if (!sign.signed_name.trim()) return setProblem('Type your full name to sign.');
    if (!sign.confirm) return setProblem('Tick the box to confirm you adopt this version.');
    run(async () => {
      const d = await api.adoptPolicy(doc!.id, sign);
      await after(d, `Version ${d.version} adopted. It is now the firm's written policies and procedures.`);
    });
  };
  const pdf = () =>
    run(async () => {
      const r = await saveDownload(await api.policyPdf(doc!.id), `policies-v${doc!.version}.pdf`);
      toast(`Downloaded ${r.name}.`);
    });

  if (idx.error) return <LoadError error={idx.error} status={idx.status} onRetry={idx.reload} what="your policies" />;
  if (!idx.data) return <Skeleton rows={6} />;
  const { versions, current_id, draft_id, defaults } = idx.data;
  const current = versions.find((v) => v.id === current_id);
  const isDraft = doc?.status === 'draft';
  const answersSeed: PolicyAnswers = { ...defaults, cco_name: defaults.cco_name || '' };

  return (
    <>
      <PageHead
        eyebrow="Program · Rule 206(4)-7"
        title="Policies & procedures"
        lede="Your written compliance manual. Answer a short questionnaire, get a plain-language draft built for your firm, edit it to match how you work, then adopt it with your signature. Every version is kept."
      >
        {doc && mode === 'view' && (
          <button className="button small outline" onClick={pdf} disabled={busy}>
            Download PDF
          </button>
        )}
      </PageHead>

      {!versions.length && mode === 'questions' && (
        <div className="intro-strip">
          <div>
            <b>No written policies yet.</b> An examiner asks for them first. This takes about five minutes.
          </div>
        </div>
      )}

      {mode === 'questions' && canWrite && (
        <Questionnaire
          initial={answersSeed}
          busy={busy}
          replacing={!!draft_id}
          onSubmit={generate}
          onCancel={versions.length ? () => setMode('view') : undefined}
        />
      )}
      {mode === 'questions' && !canWrite && (
        <Empty title="No written policies yet.">
          <p>{me.user.role === 'viewer' ? 'You have read-only access, so you cannot draft them.' : 'Choose a plan to draft and adopt your policies.'}</p>
        </Empty>
      )}

      {doc && mode !== 'questions' && (
        <>
          <div className={'policy-status ' + (isDraft ? 'draft' : 'adopted')}>
            <div>
              <span className="label">{isDraft ? `Draft · version ${doc.version}` : `In force · version ${doc.version}`}</span>
              {isDraft ? (
                <b>Not adopted yet. Until you sign it, this is not the firm's policy.</b>
              ) : (
                <b>
                  Effective {fmtDate(doc.effective_date)}, signed by {doc.signed_name}
                  {doc.id !== current_id ? ' (superseded)' : ''}
                </b>
              )}
              <span className="meta-line">
                SHA-256 <Hash h={doc.content_sha256} n={16} /> · {isDraft ? `last edited ${fmtDateTime(doc.updated_at)}` : `signed ${fmtDateTime(doc.adopted_at)}`}
              </span>
            </div>
            {canWrite && mode === 'view' && (
              <div className="page-actions">
                {isDraft ? (
                  <>
                    <button className="button small outline" onClick={() => { setText(doc.content ?? ''); setMode('edit'); }}>
                      Edit text
                    </button>
                    <button className="button small outline" onClick={() => setMode('questions')}>
                      Change answers
                    </button>
                    <button
                      className="button small"
                      onClick={() => {
                        setSign((s) => ({ ...s, signed_name: s.signed_name || (doc.answers?.cco_name ?? '') }));
                        setMode('adopt');
                      }}
                    >
                      Adopt and sign
                    </button>
                  </>
                ) : (
                  doc.id === current_id &&
                  !draft_id && (
                    <button className="button small outline" onClick={revise} disabled={busy}>
                      Start a revision
                    </button>
                  )
                )}
              </div>
            )}
          </div>

          {mode === 'adopt' && (
            <form className="drawer adopt" onSubmit={adopt} noValidate aria-busy={busy}>
              <div className="panel-head">
                <h2>Adopt version {doc.version}</h2>
                <button className="button link" type="button" onClick={() => setMode('view')}>
                  Not yet
                </button>
              </div>
              <p className="muted">
                Adopting freezes this exact text. Plumb records your name, title, the effective date and the text's SHA-256 hash in the evidence chain. To change it later, start a revision.
              </p>
              <div className="form-grid three-up">
                <label className="field">
                  <span>Your full name</span>
                  <input value={sign.signed_name} onChange={(e) => setSign({ ...sign, signed_name: e.target.value })} autoComplete="name" />
                </label>
                <label className="field">
                  <span>Title</span>
                  <input value={sign.signed_title} onChange={(e) => setSign({ ...sign, signed_title: e.target.value })} />
                </label>
                <label className="field">
                  <span>Effective from</span>
                  <input type="date" value={sign.effective_date} onChange={(e) => setSign({ ...sign, effective_date: e.target.value })} />
                </label>
              </div>
              <label className="check">
                <input type="checkbox" checked={sign.confirm} onChange={(e) => setSign({ ...sign, confirm: e.target.checked })} />
                <span>
                  I have read this version, it describes how the firm works, and I adopt it as the firm's written policies and procedures.
                </span>
              </label>
              <div className="form-actions" style={{ marginTop: 14 }}>
                <button className="button" type="submit" disabled={busy}>
                  {busy ? 'Signing…' : 'Sign and adopt'}
                </button>
              </div>
              <ErrorLine>{problem}</ErrorLine>
            </form>
          )}

          {mode === 'edit' ? (
            <div className="manual-edit">
              <p className="muted small">
                Plain text. Lines starting <code>## </code> are sections, <code>### </code> sub-headings, <code>- </code> bullets. Saving records the new text's hash.
              </p>
              <label className="sr-only" htmlFor="manual-text">
                Manual text
              </label>
              <textarea id="manual-text" className="input mono-area" value={text} onChange={(e) => setText(e.target.value)} rows={28} />
              <div className="form-actions" style={{ marginTop: 12 }}>
                <button className="button" onClick={saveText} disabled={busy || !text.trim()}>
                  {busy ? 'Saving…' : 'Save draft'}
                </button>
                <button className="button link" type="button" onClick={() => setMode('view')}>
                  Discard changes
                </button>
              </div>
            </div>
          ) : (
            <ManualView m={doc} />
          )}
        </>
      )}
      {mode !== 'adopt' && <ErrorLine>{problem}</ErrorLine>}

      {versions.length > 0 && (
        <section className="panel" style={{ marginTop: 32 }}>
          <div className="panel-head">
            <h2>Versions</h2>
            <span className="muted small">Kept for five years (Rule 204-2(a)(17)(i)).</span>
          </div>
          <table className="data">
            <thead>
              <tr>
                <th>Version</th>
                <th>Status</th>
                <th>Effective</th>
                <th>Signed by</th>
                <th>SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id}>
                  <td data-label="Version" className="primary">
                    <Link to={`/app/policies?v=${v.id}`} onClick={() => setMode('view')}>
                      v{v.version}
                    </Link>
                    {v.id === shownId && <small>shown</small>}
                  </td>
                  <td data-label="Status">
                    <span className={'tag' + (v.status === 'draft' ? '' : ' ok')}>
                      {v.status === 'draft' ? 'draft' : v.id === current?.id ? 'in force' : 'superseded'}
                    </span>
                  </td>
                  <td data-label="Effective" className="mono-cell">{v.effective_date ? fmtDate(v.effective_date) : '·'}</td>
                  <td data-label="Signed by">{v.signed_name ?? ''}</td>
                  <td data-label="SHA-256">
                    <Hash h={v.content_sha256} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

/* ========================================================= annual review */

export function AnnualReviews() {
  const { canWrite } = useSession();
  const nav = useNavigate();
  const { data, error, status, reload } = useLoad(() => api.annualReviews());
  const [period, setPeriod] = useState<{ start: string; end: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (data && !period) setPeriod(data.suggested_period);
  }, [data, period]);

  const start = async (e: FormEvent) => {
    e.preventDefault();
    if (!period || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const r = await api.startAnnualReview({ period_start: period.start, period_end: period.end });
      nav(`/app/annual-review/${r.id}`);
    } catch (err) {
      setProblem((err as ApiError).detail);
      setBusy(false);
    }
  };

  if (error) return <LoadError error={error} status={status} onRetry={reload} what="annual reviews" />;
  if (!data) return <Skeleton rows={5} />;
  const draft = data.reviews.find((r) => r.status === 'draft');

  return (
    <>
      <PageHead
        eyebrow="Program · Rule 206(4)-7(b)"
        title="Annual review"
        lede="At least once a year you review whether your policies worked. Plumb walks you through each area with the facts from your own records, then produces a dated, signed report for the binder."
      />
      {draft ? (
        <div className="policy-status draft">
          <div>
            <span className="label">In progress</span>
            <b>
              Review of {fmtDate(draft.period_start)} to {fmtDate(draft.period_end)}
            </b>
          </div>
          <Link className="button small" to={`/app/annual-review/${draft.id}`}>
            Continue the review
          </Link>
        </div>
      ) : (
        canWrite &&
        period && (
          <form className="frame start-review" onSubmit={start} noValidate aria-busy={busy}>
            <div className="sheet">
              <h2 className="form-section" style={{ borderTop: 0, paddingTop: 0 }}>
                Start {data.reviews.length ? 'the next' : 'your first'} annual review
              </h2>
              <p className="muted">{data.items.length} areas, each with what Plumb already knows. Most firms finish in under an hour.</p>
              <div className="form-grid">
                <label className="field">
                  <span>Period from</span>
                  <input type="date" value={period.start} onChange={(e) => setPeriod({ ...period, start: e.target.value })} />
                </label>
                <label className="field">
                  <span>to</span>
                  <input type="date" value={period.end} max={today()} onChange={(e) => setPeriod({ ...period, end: e.target.value })} />
                </label>
              </div>
              <div className="form-actions">
                <button className="button" type="submit" disabled={busy}>
                  {busy ? 'Starting…' : 'Start the review'}
                </button>
              </div>
              <ErrorLine>{problem}</ErrorLine>
            </div>
          </form>
        )
      )}

      <section className="panel" style={{ marginTop: 28 }}>
        <div className="panel-head">
          <h2>Reports</h2>
        </div>
        {data.reviews.length === 0 ? (
          <p className="muted pad">No annual reviews yet. The first one is due within a year of registering, and examiners ask for it.</p>
        ) : (
          <table className="data">
            <thead>
              <tr>
                <th>Period</th>
                <th>Status</th>
                <th>Signed by</th>
                <th>Report hash</th>
              </tr>
            </thead>
            <tbody>
              {data.reviews.map((r) => (
                <tr key={r.id}>
                  <td data-label="Period" className="primary">
                    <Link to={`/app/annual-review/${r.id}`}>
                      {fmtDate(r.period_start)} to {fmtDate(r.period_end)}
                    </Link>
                  </td>
                  <td data-label="Status">
                    <span className={'tag' + (r.status === 'completed' ? ' ok' : '')}>{r.status === 'completed' ? 'signed' : 'in progress'}</span>
                  </td>
                  <td data-label="Signed by">{r.signed_name ?? ''}</td>
                  <td data-label="Report hash">
                    <Hash h={r.report_sha256} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

const ANSWER_LABEL: Record<ReviewAnswer, string> = { ok: 'No issue', issue: 'Issue found', na: 'Not applicable' };
/* Facts that are exceptions (backend annual_review.EXCEPTION_PREFIX). */
const EXCEPTION_PREFIX = 'Exception: ';

/* Summary wording that claims a clean result (mirrors annual_review.CLEAN_CLAIMS on the server). */
const CLEAN_CLAIMS =
  /\bworks?\s+as\s+designed\b|\bworking\s+as\s+designed\b|\bno\s+(?:exceptions?|issues?|deficienc\w+|findings?)\b|\b(?:0|zero)\s+(?:areas?\s+)?(?:with\s+(?:an?\s+)?)?(?:exceptions?|issues?)\b|\bwithout\s+exceptions?\b|\bfully\s+(?:effective|compliant)\b/i;

function ChecklistItem({
  item,
  facts,
  flagged,
  value,
  locked,
  onChange,
}: {
  item: AnnualItem;
  facts: string[];
  flagged: boolean;
  value: { answer: ReviewAnswer | null; note: string };
  locked: boolean;
  onChange: (v: { answer: ReviewAnswer | null; note: string }) => void;
}) {
  const flaggedOk = flagged && (value.answer === 'ok' || value.answer === 'na');
  return (
    <li className={'check-item' + (value.answer === 'issue' || flagged ? ' issue' : value.answer ? ' answered' : '')}>
      <div className="check-head">
        <div>
          <h3>{item.area}</h3>
          <p>{item.prompt}</p>
          <span className="cite">{item.citation}</span>
        </div>
        {locked ? (
          <span className={'tag' + (value.answer === 'issue' || flagged ? ' warn' : value.answer === 'ok' ? ' ok' : '')}>
            {flaggedOk ? 'Flagged in the records · CCO judged no issue' : value.answer ? ANSWER_LABEL[value.answer] : 'Not answered'}
          </span>
        ) : (
          <div className="seg" role="radiogroup" aria-label={item.area}>
            {(['ok', 'issue', 'na'] as ReviewAnswer[]).map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={value.answer === a}
                className={value.answer === a ? 'on' + (a === 'issue' ? ' alarm' : '') : ''}
                onClick={() => onChange({ ...value, answer: a })}
              >
                {ANSWER_LABEL[a]}
              </button>
            ))}
          </div>
        )}
      </div>
      {facts.length > 0 && (
        <ul className="facts" aria-label="From your Plumb records">
          {facts.map((f, i) =>
            f.startsWith(EXCEPTION_PREFIX) ? (
              <li key={i}>
                <span className="sev high" style={{ marginRight: 6 }}>exception</span>
                {f.slice(EXCEPTION_PREFIX.length)}
              </li>
            ) : (
              <li key={i}>{f}</li>
            ),
          )}
        </ul>
      )}
      {locked ? (
        value.note && <p className="check-note">{value.note}</p>
      ) : (
        (value.answer === 'issue' || value.answer === 'na' || flaggedOk || value.note) && (
          <label className="field" style={{ marginTop: 10, marginBottom: 0 }}>
            <span className="sr-only">Note for {item.area}</span>
            <textarea
              rows={2}
              value={value.note}
              placeholder={
                value.answer === 'issue'
                  ? 'What did you find, and what are you doing about it? (required)'
                  : flaggedOk
                    ? "Plumb's records show an exception here. Say why it is not an issue (required)."
                    : 'Note (optional)'
              }
              onChange={(e) => onChange({ ...value, note: e.target.value })}
            />
          </label>
        )
      )}
    </li>
  );
}

export function AnnualReviewDetail() {
  const { canWrite } = useSession();
  const { id } = useParams();
  const { data, setData, error, status, reload } = useLoad(() => api.annualReview(Number(id)), [id]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState<'' | 'saving' | 'saved'>('');
  const [problem, setProblem] = useState('');
  const [sign, setSign] = useState({ signed_name: '', signed_title: 'Chief Compliance Officer', confirm: false });
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<AnnualReviewT | null>(null);
  latest.current = data;

  const persist = useCallback(async () => {
    const r = latest.current;
    if (!r) return;
    setSaving('saving');
    try {
      const saved = await api.saveAnnualReview(r.id, { answers: r.answers, summary: r.summary ?? '', actions: r.actions ?? '' });
      setData((cur) => (cur ? { ...cur, facts: saved.facts, exceptions: saved.exceptions, issue_counts: saved.issue_counts } : saved));
      setDirty(false);
      setSaving('saved');
    } catch (e) {
      setSaving('');
      setProblem((e as ApiError).detail);
    }
  }, [setData]);

  const change = (patch: Partial<AnnualReviewT> | ((r: AnnualReviewT) => Partial<AnnualReviewT>)) => {
    setData((r) => (r ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r));
    setDirty(true);
    setSaving('');
    clearTimeout(timer.current);
    timer.current = setTimeout(persist, 900);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  if (error) return <LoadError error={error} status={status} onRetry={reload} what="this annual review" />;
  if (!data) return <Skeleton rows={8} />;
  const items = data.items ?? [];
  const locked = data.status === 'completed' || !canWrite;
  const answered = items.filter((i) => data.answers[i.key]?.answer).length;
  const issues = items.filter((i) => data.answers[i.key]?.answer === 'issue');
  // An area whose records show an exception counts as an issue whatever the answer.
  const exceptions = data.exceptions ?? {};
  const flagged = items.filter((i) => exceptions[i.key]?.length && data.answers[i.key]?.answer !== 'issue');
  const withIssue = issues.length + flagged.length;

  const complete = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (answered < items.length) return setProblem(`Answer every area first: ${items.length - answered} left.`);
    const missingNote = issues.find((i) => !data.answers[i.key]?.note?.trim());
    if (missingNote) return setProblem(`Say what the issue is under "${missingNote.area}".`);
    const unexplained = flagged.find((i) => !data.answers[i.key]?.note?.trim());
    if (unexplained)
      return setProblem(
        `Plumb's records show an exception under "${unexplained.area}". Mark it as an issue, or add a note saying why it is not one.`,
      );
    if (withIssue && CLEAN_CLAIMS.test(data.summary ?? ''))
      return setProblem(
        `The summary says the program is clean, but ${withIssue} area${withIssue === 1 ? ' has' : 's have'} an issue or an exception. Say what was found and what is being done.`,
      );
    if (!(data.summary ?? '').trim()) return setProblem('Write a short summary of the review.');
    if (!sign.signed_name.trim()) return setProblem('Type your full name to sign.');
    if (!sign.confirm) return setProblem('Tick the box to confirm the review.');
    setBusy(true);
    setProblem('');
    try {
      clearTimeout(timer.current);
      if (dirty) await persist();
      const done = await api.completeAnnualReview(data.id, sign);
      setData(done);
      toast('Annual review signed. The report is in the evidence chain and the exam binder.');
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const pdf = async () => {
    try {
      const r = await saveDownload(await api.annualReviewPdf(data.id), 'annual-review.pdf');
      toast(`Downloaded ${r.name}.`);
    } catch (e) {
      toast((e as ApiError).detail, 'error');
    }
  };

  return (
    <>
      <div className="crumbs">
        <Link to="/app/annual-review">Annual review</Link> / {fmtDate(data.period_start)} to {fmtDate(data.period_end)}
      </div>
      <PageHead
        eyebrow={data.status === 'completed' ? 'Signed report' : 'Annual review · in progress'}
        title={`Review of ${fmtDate(data.period_start, { month: 'short', year: 'numeric' })} to ${fmtDate(data.period_end, { month: 'short', year: 'numeric' })}`}
        lede={
          data.status === 'completed'
            ? `Signed by ${data.signed_name} on ${fmtDateTime(data.completed_at)}. The answers and the facts below are frozen as they were at signing.`
            : 'Answer each area. The facts under each one come from your Plumb records for this period. Your work saves as you go.'
        }
      >
        <button className="button small outline" onClick={pdf}>
          {data.status === 'completed' ? 'Download report PDF' : 'Preview PDF'}
        </button>
      </PageHead>

      <div className="progress-line" role="status">
        <span>
          {answered} of {items.length} areas answered
          {withIssue ? ` · ${withIssue} with an issue` : ''}
          {flagged.length ? ` (${flagged.length} flagged from your records)` : ''}
        </span>
        {!locked && <span className="muted small">{saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'Saved' : dirty ? 'Unsaved' : ''}</span>}
        <span className="bar" aria-hidden="true">
          <span style={{ width: `${items.length ? (answered / items.length) * 100 : 0}%` }} />
        </span>
      </div>

      <ol className="checklist">
        {items.map((it) => (
          <ChecklistItem
            key={it.key}
            item={it}
            facts={data.facts?.[it.key] ?? []}
            flagged={!!exceptions[it.key]?.length}
            value={data.answers[it.key] ?? { answer: null, note: '' }}
            locked={locked}
            onChange={(v) => change((r) => ({ answers: { ...r.answers, [it.key]: v } }))}
          />
        ))}
      </ol>

      <div className="form-sheet" style={{ marginTop: 28 }}>
        <h2 className="form-section">Summary and actions</h2>
        {locked ? (
          <>
            <h3 className="small-head">Summary</h3>
            <p>{data.summary || 'None recorded.'}</p>
            <h3 className="small-head">Actions and recommendations</h3>
            <p>{data.actions || 'None recorded.'}</p>
            {data.report_sha256 && (
              <p className="meta-line">
                Report SHA-256 <Hash h={data.report_sha256} n={64} />
              </p>
            )}
          </>
        ) : (
          <>
            <label className="field">
              <span>Summary of the review</span>
              <textarea rows={4} value={data.summary ?? ''} onChange={(e) => change({ summary: e.target.value })} placeholder="What you reviewed, how, and your overall conclusion." />
            </label>
            <label className="field">
              <span>Actions and recommendations</span>
              <textarea rows={3} value={data.actions ?? ''} onChange={(e) => change({ actions: e.target.value })} placeholder="What will change, by when, and who does it." />
            </label>
          </>
        )}
      </div>

      {!locked && (
        <form className="drawer adopt" onSubmit={complete} noValidate aria-busy={busy} style={{ marginTop: 24 }}>
          <div className="panel-head">
            <h2>Sign the review</h2>
          </div>
          <p className="muted">
            Signing freezes the answers, the summary and the facts as they are now into a dated report. Its hash goes into the evidence chain, and the calendar's annual review item is ticked off.
          </p>
          <div className="form-grid">
            <label className="field">
              <span>Your full name</span>
              <input value={sign.signed_name} onChange={(e) => setSign({ ...sign, signed_name: e.target.value })} autoComplete="name" />
            </label>
            <label className="field">
              <span>Title</span>
              <input value={sign.signed_title} onChange={(e) => setSign({ ...sign, signed_title: e.target.value })} />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={sign.confirm} onChange={(e) => setSign({ ...sign, confirm: e.target.checked })} />
            <span>I carried out this review and the answers are accurate.</span>
          </label>
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button" type="submit" disabled={busy}>
              {busy ? 'Signing…' : 'Sign and complete'}
            </button>
          </div>
        </form>
      )}
      <ErrorLine>{problem}</ErrorLine>
    </>
  );
}

/* ========================================================== Form CRS log */

const blankCrs = { delivered_on: today(), occasion: 'new_client', method: 'email', crs_version_date: '', recipients: 1, reference: '', notes: '' };

export function CrsLog() {
  const { canWrite, me } = useSession();
  const { data, setData, error, status, reload } = useLoad(() => api.crsDeliveries());
  const [form, setForm] = useState(blankCrs);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const applies = me.firm.registration === 'sec' && me.firm.has_retail_clients;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      const row = await api.addCrsDelivery({
        ...form,
        recipients: Math.max(1, Number(form.recipients) || 1),
        crs_version_date: form.crs_version_date || null,
        reference: form.reference || null,
        notes: form.notes || null,
      });
      setData((d) => (d ? { ...d, items: [row, ...d.items] } : d));
      setForm({ ...blankCrs });
      setOpen(false);
      toast('Delivery logged in the record.');
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <LoadError error={error} status={status} onRetry={reload} what="the Form CRS log" />;
  if (!data) return <Skeleton rows={4} />;
  return (
    <>
      <PageHead
        eyebrow="Register · Rule 204-5"
        title="Form CRS deliveries"
        lede="The date each relationship summary went to a retail investor, kept as Rule 204-2(a)(14) requires. Dates and counts only: no client names."
      >
        {canWrite && !open && (
          <button className="button small" onClick={() => setOpen(true)}>
            Log a delivery
          </button>
        )}
      </PageHead>
      {!applies && (
        <p className="notice">
          {me.firm.registration === 'state'
            ? 'Form CRS is for SEC-registered advisers. Your profile says state-registered, so this log is optional.'
            : 'Your profile says the firm has no retail clients, so Form CRS may not apply. The log is here if you need it.'}
        </p>
      )}
      {open && (
        <form className="drawer" onSubmit={save} noValidate aria-busy={busy}>
          <div className="panel-head">
            <h2>Log a delivery</h2>
            <button className="button link" type="button" onClick={() => setOpen(false)}>
              Close without saving
            </button>
          </div>
          <div className="form-grid">
            <label className="field">
              <span>Delivered on</span>
              <input type="date" value={form.delivered_on} max={today()} onChange={(e) => setForm({ ...form, delivered_on: e.target.value })} />
            </label>
            <label className="field">
              <span>When</span>
              <select value={form.occasion} onChange={(e) => setForm({ ...form, occasion: e.target.value })}>
                {Object.entries(data.occasions).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>How</span>
              <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                {Object.entries(data.methods).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Form CRS version dated</span>
              <input type="date" value={form.crs_version_date} onChange={(e) => setForm({ ...form, crs_version_date: e.target.value })} />
            </label>
            <label className="field">
              <span>Recipients</span>
              <input type="number" min={1} value={form.recipients} onChange={(e) => setForm({ ...form, recipients: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Your reference</span>
              <input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="e.g. household or account number" />
              <span className="hint">Optional. Avoid client names.</span>
            </label>
          </div>
          <div className="form-actions">
            <button className="button" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Log delivery'}
            </button>
          </div>
          <ErrorLine>{problem}</ErrorLine>
        </form>
      )}
      {data.items.length === 0 ? (
        <Empty title="No deliveries logged yet.">
          <p>Log each Form CRS you give: to new retail clients, with new accounts or rollovers, after a material change, or on request.</p>
        </Empty>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>Delivered</th>
              <th>When</th>
              <th>How</th>
              <th>Version</th>
              <th>Recipients</th>
              <th>Reference</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((c: CrsDelivery) => (
              <tr key={c.id}>
                <td data-label="Delivered" className="mono-cell">{fmtDate(c.delivered_on)}</td>
                <td data-label="When" className="primary">{data.occasions[c.occasion] ?? c.occasion}</td>
                <td data-label="How">{data.methods[c.method] ?? c.method}</td>
                <td data-label="Version" className="mono-cell">{c.crs_version_date ? fmtDate(c.crs_version_date) : '·'}</td>
                <td data-label="Recipients">{c.recipients}</td>
                <td data-label="Reference">{c.reference ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ================================================================== team */

const ROLE_LABEL = { owner: 'Owner', member: 'Can record', viewer: 'Read only' } as const;

function activityLabel(a: ConsultantActivity): string {
  if (a.kind === 'consultant.signed_in') return 'Signed in';
  if (a.kind === 'consultant.exported') return `Downloaded ${EXPORT_LABEL[a.what ?? ''] ?? 'a file'}`;
  if (a.kind === 'consultant.access_revoked') return `Access removed by ${a.actor ?? 'the owner'}`;
  if (a.kind === 'team.joined') return 'Accepted the invitation and joined (read only)';
  if (a.kind === 'team.removed') return `Access removed by ${a.actor ?? 'the owner'}`;
  return a.kind;
}

export function TeamPage() {
  const { canWrite } = useSession();
  const { data, error, status, reload } = useLoad(() => api.team());
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'viewer'>('viewer');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [fresh, setFresh] = useState<TeamInvite | null>(null);

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setProblem('Enter their email address.');
    setBusy(true);
    setProblem('');
    try {
      const inv = await api.invite(email.trim(), role);
      setFresh(inv);
      setEmail('');
      await reload();
      toast(inv.emailed ? `Invitation emailed to ${inv.email}.` : `Invitation created for ${inv.email}. Send them the link below.`);
    } catch (err) {
      setProblem((err as ApiError).detail);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (i: TeamInvite) => {
    if (!confirm(`Revoke the invitation to ${i.email}? The link stops working.`)) return;
    try {
      await api.revokeInvite(i.id);
      await reload();
      toast('Invitation revoked.');
    } catch (err) {
      toast((err as ApiError).detail, 'error');
    }
  };
  const remove = async (userId: number, who: string) => {
    if (!confirm(`Remove ${who}'s access? They are signed out at once. Everything they recorded stays in the record.`)) return;
    try {
      await api.removeMember(userId);
      await reload();
      toast(`${who} no longer has access.`);
    } catch (err) {
      toast((err as ApiError).detail, 'error');
    }
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Link copied.');
    } catch {
      toast('Could not copy. Select the link and copy it by hand.', 'error');
    }
  };

  if (error) return <LoadError error={error} status={status} onRetry={reload} what="your team" />;
  if (!data) return <Skeleton rows={4} />;
  const owner = data.you_are_owner && canWrite;
  // Taking access away never needs an active plan.
  const canRevoke = data.you_are_owner;
  const readOnlySeats = data.read_only_seats ?? data.seats;
  const recordingFull = data.seats_used >= data.seats;
  const readOnlyFull = (data.read_only_seats_used ?? 0) >= readOnlySeats;
  const full = role === 'viewer' ? readOnlyFull : recordingFull;
  const activity = data.consultant_activity ?? [];

  return (
    <>
      <PageHead
        eyebrow="Firm · seats"
        title="Team"
        lede={`Give a colleague, or your outside compliance consultant, access to the record. ${data.seats} seats that can record per firm, owner included (${data.seats_used} in use). Read-only seats for a consultant or auditor are free and do not count toward them (up to ${readOnlySeats}). Every change of access, and every consultant sign-in and download, is in the evidence chain.`}
      />
      <table className="data">
        <thead>
          <tr>
            <th>Person</th>
            <th>Access</th>
            <th>Since</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.members.map((m) => (
            <tr key={m.user_id}>
              <td data-label="Person" className="primary">
                {m.email}
                {m.you && <small>you</small>}
              </td>
              <td data-label="Access">{ROLE_LABEL[m.role]}</td>
              <td data-label="Since" className="mono-cell">{fmtDate(m.joined_at)}</td>
              <td className="actions-cell">
                {canRevoke && m.role !== 'owner' && (
                  <button className="button link" onClick={() => remove(m.user_id, m.email)}>
                    Remove
                  </button>
                )}
              </td>
            </tr>
          ))}
          {data.invites.map((i) => (
            <tr key={`i${i.id}`}>
              <td data-label="Person" className="primary">
                {i.email}
                <small>{i.state === 'expired' ? 'invitation expired' : `invited, until ${fmtDate(i.expires_at)}`}</small>
              </td>
              <td data-label="Access">{ROLE_LABEL[i.role]}</td>
              <td data-label="Since" className="mono-cell">·</td>
              <td className="actions-cell">
                {canRevoke && (
                  <button className="button link" onClick={() => revoke(i)}>
                    Revoke
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {fresh?.link && (
        <div className="notice ok" style={{ marginTop: 18 }}>
          <p style={{ margin: '0 0 8px' }}>
            {fresh.emailed ? 'Emailed. You can also send this link yourself' : 'Send this link to'} {fresh.email}. It works once, for 14 days.
          </p>
          <div className="copy-row">
            <code className="hash">{fresh.link}</code>
            <button className="button small outline" type="button" onClick={() => copy(fresh.link!)}>
              Copy link
            </button>
          </div>
        </div>
      )}

      {owner ? (
        <form className="form-sheet" onSubmit={invite} noValidate aria-busy={busy} style={{ marginTop: 28 }}>
          <h2 className="form-section">Invite someone</h2>
          <>
              <div className="form-grid">
                <label className="field">
                  <span>Email</span>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" placeholder="name@firm.com" />
                </label>
                <label className="field">
                  <span>Access</span>
                  <select value={role} onChange={(e) => setRole(e.target.value as 'member' | 'viewer')}>
                    <option value="viewer">Read only, free (consultant, auditor)</option>
                    <option value="member">Can record</option>
                  </select>
                  <span className="hint">
                    {role === 'viewer'
                      ? 'Sees and exports everything; changes nothing. Free, and does not use one of your seats. Their sign-ins and downloads are logged for you.'
                      : 'Adds reviews, registers, calendar items, policies and annual reviews.'}
                  </span>
                </label>
              </div>
              {full && (
                <p className="muted">
                  {role === 'viewer'
                    ? `All ${readOnlySeats} read-only seats are in use. Revoke an invitation or remove someone first.`
                    : `All ${data.seats} seats that can record are in use. Revoke an invitation or remove someone first; read-only consultant seats are separate and free.`}
                </p>
              )}
              <div className="form-actions">
                <button className="button" type="submit" disabled={busy || full}>
                  {busy ? 'Inviting…' : 'Send invitation'}
                </button>
              </div>
          </>
          <ErrorLine>{problem}</ErrorLine>
        </form>
      ) : (
        <p className="muted" style={{ marginTop: 24 }}>
          {data.you_are_owner
            ? 'Choose a plan to invite people. You can still remove anyone’s access.'
            : 'Only the firm’s owner can invite or remove people.'}
        </p>
      )}

      {data.you_are_owner && (
        <section style={{ marginTop: 36 }}>
          <h2 className="form-section">Consultant access log</h2>
          <p className="muted">
            Every time a read-only consultant joins, signs in, downloads the binder or an export, or has access removed. The
            same entries are in the <Link to="/app/evidence">evidence chain</Link> and travel with your exports.
          </p>
          {activity.length === 0 ? (
            <p className="muted">No consultant activity yet.</p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>What</th>
                </tr>
              </thead>
              <tbody>
                {activity.map((a) => (
                  <tr key={a.seq}>
                    <td data-label="When" className="mono-cell">{fmtDateTime(a.at)}</td>
                    <td data-label="Who" className="primary">{a.kind === 'consultant.access_revoked' ? a.user_email : a.actor}</td>
                    <td data-label="What">{activityLabel(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  );
}

/* ====================================================== readiness panel */

export function ReadinessList({ compact = false }: { compact?: boolean }): ReactNode {
  const { data, error } = useLoad(() => api.readiness());
  if (error) return null;
  if (!data) return <Skeleton rows={compact ? 3 : 6} />;
  const fix: Record<string, string> = {
    'Written compliance policies and procedures': '/app/policies',
    'Annual compliance review': '/app/annual-review',
    'Advertising and marketing': '/app/reviews/new',
    'Form CRS delivery records': '/app/crs',
    'Privacy, Regulation S-P and service providers': '/app/vendors',
  };
  const items = compact
    ? [...data.items.filter((i) => i.status === 'gap'), ...data.items.filter((i) => i.status === 'partial')].slice(0, 5)
    : data.items;
  if (!items.length)
    return <p className="muted pad">Every category Plumb can hold is in your binder. The index lists what to gather from elsewhere.</p>;
  return (
    <ul className={'readiness' + (compact ? ' compact' : '')}>
      {items.map((i) => (
        <li key={i.n} className={i.status}>
          <span className="r-mark" aria-hidden="true">
            {i.status === 'held' ? '✓' : i.status === 'gap' ? '!' : i.status === 'partial' ? '½' : '·'}
          </span>
          <div className="grow">
            <b>{i.title}</b>
            <small>{i.where}</small>
          </div>
          <span className="r-status">{i.status_label}</span>
          {fix[i.title] && i.status !== 'held' && (
            <Link className="button small outline" to={fix[i.title]}>
              Fix
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
