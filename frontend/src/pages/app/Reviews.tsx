import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, ApiError, CHANNELS, DECISION_LABEL, fmtDate, fmtDateTime, type Channel, type Decision, type Review, type Severity } from '../../api';
import { FindingCard } from '../Report';
import { Empty, ErrorLine, Hash, LoadError, PageHead, Skeleton, toast, useLoad, useSession } from './ui';

const channelLabel = (c: Channel) => CHANNELS.find((x) => x.value === c)?.label ?? c;

function StatusTag({ r }: { r: Review }) {
  if (r.status === 'pending') return <span className="tag">Awaiting decision</span>;
  if (r.status === 'rejected') return <span className="tag warn">Rejected</span>;
  return <span className="tag solid">{DECISION_LABEL[r.status]}</span>;
}

function SevCounts({ r }: { r: Review }) {
  const c: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  r.findings.forEach((f) => c[f.severity]++);
  if (!r.findings.length) return <span className="muted">none</span>;
  return (
    <span className="sev-counts">
      {c.high > 0 && <span className="sev high">{c.high} high</span>}
      {c.medium > 0 && <span className="sev medium">{c.medium} med</span>}
      {c.low > 0 && <span className="sev low">{c.low} low</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ list */

export function ReviewList() {
  const { canWrite } = useSession();
  const { data, error, status, loading, reload } = useLoad(() => api.reviews());
  const [filter, setFilter] = useState<'all' | 'pending' | 'decided'>('all');
  const rows = (data ?? []).filter((r) => (filter === 'all' ? true : filter === 'pending' ? r.status === 'pending' : r.status !== 'pending'));

  return (
    <>
      <PageHead
        eyebrow="Record · Rule 206(4)-1"
        title="Marketing reviews"
        lede="Every advertisement, reviewed before it goes out, with the decision and the exact content it was made about."
      >
        {canWrite && (
          <Link className="button small" to="/app/reviews/new">
            New review
          </Link>
        )}
      </PageHead>

      <div className="seg" role="tablist" aria-label="Filter reviews">
        {(['all', 'pending', 'decided'] as const).map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'pending' ? 'Awaiting decision' : 'Decided'}
            <span className="count">
              {(data ?? []).filter((r) => (f === 'all' ? true : f === 'pending' ? r.status === 'pending' : r.status !== 'pending')).length}
            </span>
          </button>
        ))}
      </div>

      {loading && !data && <Skeleton rows={4} tall />}
      <LoadError error={error} status={status} onRetry={reload} what="your reviews" />
      {data && rows.length === 0 && (
        <Empty title={filter === 'all' ? 'No reviews yet.' : filter === 'pending' ? 'Nothing is waiting for a decision.' : 'No decisions recorded yet.'}>
          {filter === 'all' && (
            <>
              <p>
                Start with your website home page: it is the first thing an examiner reads. Paste its address and Plumb reads the page,
                runs the checklist and keeps exactly what it read.
              </p>
              {canWrite && (
                <p style={{ marginTop: 16 }}>
                  <Link className="button small" to="/app/reviews/new?source=url">
                    Review your home page
                  </Link>
                </p>
              )}
            </>
          )}
        </Empty>
      )}
      {rows.length > 0 && (
        <table className="data">
          <thead>
            <tr>
              <th>Item</th>
              <th>Channel</th>
              <th>Findings</th>
              <th>Status</th>
              <th>Opened</th>
              <th>Decided</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td data-label="Item" className="primary">
                  <Link to={`/app/reviews/${r.id}`}>{r.title}</Link>
                  {r.supersedes_id && <small>revision of #{r.supersedes_id}</small>}
                </td>
                <td data-label="Channel">{channelLabel(r.channel)}</td>
                <td data-label="Findings">
                  <SevCounts r={r} />
                </td>
                <td data-label="Status">
                  <StatusTag r={r} />
                </td>
                <td data-label="Opened" className="mono-cell">{fmtDate(r.created_at)}</td>
                <td data-label="Decided" className="mono-cell">{r.decided_at ? fmtDate(r.decided_at) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ------------------------------------------------------------------- new */

type Source = 'text' | 'url' | 'file';
// The hosting platform caps request bodies at about 4.5 MB; refuse bigger files before uploading.
const MAX_UPLOAD = 4 * 1024 * 1024;
const FILE_OK = /\.(pdf|docx|png|jpe?g|txt)$/i;

/** "yourfirm.com/about" -> "https://yourfirm.com/about"; null if it cannot be a web address. */
function normaliseUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    return u.hostname.includes('.') ? u.toString() : null;
  } catch {
    return null;
  }
}

export function NewReview() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { canWrite, me } = useSession();
  // Screenshots are read by Anthropic, so they need the firm's AI processing switch on.
  const aiOn = !!me.firm.ai_prereview;
  const supersedes = params.get('supersedes');
  const [title, setTitle] = useState('');
  const [channel, setChannel] = useState<Channel>('website');
  const [source, setSource] = useState<Source>(params.get('source') === 'url' ? 'url' : 'text');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [errs, setErrs] = useState<{ title?: string; content?: string }>({});
  const [original, setOriginal] = useState<Review | null>(null);

  useEffect(() => {
    if (!supersedes) return;
    api
      .review(supersedes)
      .then((r) => {
        setOriginal(r);
        setTitle(r.title.replace(/(, revised( \d+)?)?$/, '') + ', revised');
        setChannel(r.channel);
        if (r.url && !r.content_text) {
          setSource('url');
          setUrl(r.url);
        } else {
          setText(r.content_text ?? '');
        }
      })
      .catch(() => {});
  }, [supersedes]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setProblem('');
    const next: typeof errs = {};
    if (!title.trim()) next.title = 'Give the review a title, for example "Website home page, Nov 2026".';
    let address = '';
    if (source === 'text' && !text.trim()) next.content = 'Paste the text you want reviewed.';
    if (source === 'url') {
      const u = normaliseUrl(url);
      if (!u) next.content = url.trim() ? 'That does not look like a web address. Try something like yourfirm.com/about.' : 'Type the address of the page to review.';
      else address = u;
    }
    if (source === 'file') {
      if (!file) next.content = 'Choose a file to upload.';
      else if (!FILE_OK.test(file.name)) next.content = 'Plumb can read PDF, Word (.docx), PNG, JPEG or plain text files.';
      else if (!aiOn && /\.(png|jpe?g)$/i.test(file.name))
        next.content = "Screenshots are read by Anthropic's AI, which is off for your firm. Turn on AI processing in Firm profile, upload a PDF or Word file, or paste the text.";
      else if (file.size > MAX_UPLOAD) next.content = 'That file is over 4 MB. Export a smaller PDF, or paste the text instead.';
    }
    setErrs(next);
    if (next.title || next.content) return;
    setBusy(true);
    try {
      const base = { title: title.trim(), channel, ...(supersedes ? { supersedes_id: supersedes } : {}) };
      let r: Review;
      if (source === 'text') r = await api.createReview({ ...base, content_text: text });
      else if (source === 'url') r = await api.createReview({ ...base, url: address });
      else r = await api.createReviewFromFile(base, file!);
      toast(r.findings.length ? `Review opened with ${r.findings.length} item${r.findings.length === 1 ? '' : 's'} to look at.` : 'Review opened. No issues found by the checks.');
      nav(`/app/reviews/${r.id}`, { replace: true });
    } catch (err) {
      setProblem((err as ApiError).detail);
      setBusy(false);
    }
  };
  const busyText = source === 'url' ? 'Reading the page and running the checklist' : source === 'file' ? 'Reading the file and running the checklist' : 'Running the checklist';

  return (
    <>
      <PageHead
        eyebrow={supersedes ? `Revision of review #${supersedes}` : 'New review'}
        title={supersedes ? 'Create revised version' : 'New marketing review'}
        lede="Plumb runs the Marketing Rule checklist first. You make the decision on the next screen."
      />
      {original && (
        <div className="notice">
          This will be a new review linked to <Link to={`/app/reviews/${original.id}`}>{original.title}</Link>, decided{' '}
          {fmtDate(original.decided_at)}. The original stays as it was.
        </div>
      )}
      <form className="form-sheet" onSubmit={submit} noValidate aria-busy={busy}>
        <div className="form-grid">
          <div>
          <label className={'field' + (errs.title ? ' invalid' : '')}>
            <span>Title</span>
            <input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errs.title) setErrs((x) => ({ ...x, title: undefined }));
              }}
              required
              aria-invalid={!!errs.title}
              aria-describedby={errs.title ? 'title-err' : undefined}
              placeholder="Website home page, Nov 2026"
            />
          </label>
          {errs.title && <span className="field-error" id="title-err">{errs.title}</span>}
          </div>
          <label className="field">
            <span>Channel</span>
            <select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
              {CHANNELS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <span className="label">Content</span>
        <div className="seg" role="tablist" aria-label="Content source">
          {(
            [
              ['text', 'Paste text'],
              ['url', 'Web page'],
              ['file', 'Upload file'],
            ] as [Source, string][]
          ).map(([v, l]) => (
            <button
              type="button"
              key={v}
              role="tab"
              aria-selected={source === v}
              className={source === v ? 'on' : ''}
              onClick={() => {
                setSource(v);
                setErrs((x) => ({ ...x, content: undefined }));
              }}
            >
              {l}
            </button>
          ))}
        </div>

        {source === 'text' && (
          <>
          <label className={'field' + (errs.content ? ' invalid' : '')}>
            <span className="sr-only">Text to review</span>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (errs.content) setErrs((x) => ({ ...x, content: undefined }));
              }}
              rows={12}
              aria-invalid={!!errs.content}
              aria-describedby={errs.content ? 'content-err' : undefined}
              placeholder="Paste the post, the newsletter or the page copy exactly as it will appear."
            />
          </label>
          {errs.content && <span className="field-error" id="content-err">{errs.content}</span>}
          </>
        )}
        {source === 'url' && (
          <>
          <label className={'field' + (errs.content ? ' invalid' : '')}>
            <span className="sr-only">Web address of the page</span>
            <input
              type="url"
              inputMode="url"
              autoComplete="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (errs.content) setErrs((x) => ({ ...x, content: undefined }));
              }}
              aria-invalid={!!errs.content}
              aria-describedby={errs.content ? 'content-err' : 'url-hint'}
              placeholder="yourfirm.com/about"
            />
            <span className="hint" id="url-hint">
              Plumb reads this one page and stores the text it read, so the record shows exactly what was reviewed. It takes up to half
              a minute.
            </span>
          </label>
          {errs.content && <span className="field-error" id="content-err">{errs.content}</span>}
          </>
        )}
        {source === 'file' && (
          <>
          <label className={'field drop' + (errs.content ? ' invalid' : '')}>
            <span className="sr-only">File to review</span>
            <input
              type="file"
              accept={aiOn ? '.pdf,.docx,.png,.jpg,.jpeg,.txt' : '.pdf,.docx,.txt'}
              aria-invalid={!!errs.content}
              aria-describedby={errs.content ? 'content-err' : undefined}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                if (errs.content) setErrs((x) => ({ ...x, content: undefined }));
              }}
            />
            <span className="drop-face">
              {file ? (
                <>
                  <b>{file.name}</b> · {(file.size / 1024).toFixed(0)} KB · choose a different file
                </>
              ) : (
                <>
                  {aiOn
                    ? "Choose a PDF, Word document or screenshot (up to 4 MB). Plumb reads the text and reviews it; screenshots are read by Anthropic's AI."
                    : 'Choose a PDF or Word document (up to 4 MB). Plumb reads the text and reviews it. Screenshots need AI processing on in Firm profile.'}
                </>
              )}
            </span>
          </label>
          {errs.content && <span className="field-error" id="content-err">{errs.content}</span>}
          </>
        )}

        <div className="form-actions">
          <button className="button" type="submit" disabled={busy || !canWrite}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" /> {busyText}
              </>
            ) : (
              'Run checklist and open review'
            )}
          </button>
          <Link className="button outline" to={supersedes ? `/app/reviews/${supersedes}` : '/app/reviews'}>
            Cancel
          </Link>
        </div>
        {!canWrite && <p className="problem">Choose a plan to start recording reviews.</p>}
        <ErrorLine>{problem}</ErrorLine>
      </form>
    </>
  );
}

/* ---------------------------------------------------------------- detail */

export function ReviewDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { canWrite } = useSession();
  const { data: r, setData, error, status, loading, reload } = useLoad(() => api.review(id), [id]);
  const [decision, setDecision] = useState<Decision | ''>('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [confirming, setConfirming] = useState(false);

  const grouped = useMemo(() => {
    const order: Severity[] = ['high', 'medium', 'low'];
    return [...(r?.findings ?? [])].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
  }, [r]);
  useEffect(() => {
    if (r?.title) document.title = `${r.title} · Plumb`;
  }, [r?.title]);

  if (loading && !r) return <Skeleton rows={6} />;
  if (!r)
    return status === 404 || !error ? (
      <Empty title="No such review.">
        <p>
          It may have been opened under another firm, or the link is wrong. <Link to="/app/reviews">Back to marketing reviews</Link>
        </p>
      </Empty>
    ) : (
      <LoadError error={error} status={status} onRetry={reload} what="this review" />
    );

  const decide = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!decision) return setProblem('Choose a decision: approve, approve with changes, or reject.');
    if (decision !== 'approved' && !notes.trim()) return setProblem('Say what has to change, or why it is rejected. The note is part of the record.');
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setBusy(true);
    setProblem('');
    try {
      setData(await api.decide(r.id, { decision, notes }));
      setConfirming(false);
      toast('Decision recorded and locked. It is now in the evidence chain.');
    } catch (err) {
      const e2 = err as ApiError;
      if (e2.status === 409) {
        setConfirming(false);
        reload();
        toast('This review was already decided, so the recorded decision is shown.', 'error');
      } else setProblem(e2.detail);
    } finally {
      setBusy(false);
    }
  };

  const decided = r.status !== 'pending';

  return (
    <>
      <div className="crumbs">
        <Link to="/app/reviews">Marketing reviews</Link> / #{r.id}
      </div>
      <PageHead eyebrow={`${channelLabel(r.channel)} · opened ${fmtDate(r.created_at)}`} title={r.title}>
        <StatusTag r={r} />
      </PageHead>

      {(r.supersedes_id || r.superseded_by_id) && (
        <div className="notice">
          {r.supersedes_id && (
            <>
              Revision of <Link to={`/app/reviews/${r.supersedes_id}`}>review #{r.supersedes_id}</Link>.{' '}
            </>
          )}
          {r.superseded_by_id && (
            <>
              Superseded by <Link to={`/app/reviews/${r.superseded_by_id}`}>review #{r.superseded_by_id}</Link>.
            </>
          )}
        </div>
      )}

      <div className="review-grid">
        <section className="review-content">
          <div className="panel-head">
            <h2>Content reviewed</h2>
            {r.url && (
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="small">
                {r.url.replace(/^https?:\/\//, '')}
              </a>
            )}
          </div>
          <pre className="content-text">{r.content_text || 'No text was extracted.'}</pre>
          <p className="meta-line">
            sha256 <Hash h={r.content_sha256} n={64} />
          </p>
        </section>

        <section className="review-side">
          <div className="panel-head">
            <h2>Pre-review findings</h2>
            <span className="muted small">{r.findings.length} found</span>
          </div>
          {r.findings.length === 0 ? (
            <p className="muted">No issues found by these checks. That is not the same as compliant; read it as an examiner would.</p>
          ) : (
            <div className="findings-compact">
              {grouped.map((f, i) => (
                <FindingCard f={f} key={f.rule_id + i} />
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="decision">
        {decided ? (
          <div className="locked">
            <div className="locked-head">
              <span className="lock" aria-hidden="true">
                <svg viewBox="0 0 24 30" width="14" height="18" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M6.6 12V7.8a5.4 5.4 0 0 1 10.8 0V12" />
                  <rect x="2.4" y="12" width="19.2" height="15.6" rx="2" />
                </svg>
              </span>
              <span className="eyebrow" style={{ margin: 0 }}>
                Decision recorded · locked
              </span>
            </div>
            <h2>{DECISION_LABEL[r.decision ?? (r.status as Decision)]}</h2>
            {r.notes && <p className="locked-notes">{r.notes}</p>}
            <ul className="ledger">
              <li>
                Decided by <b>{r.decided_by ?? 'CCO'}</b>
              </li>
              <li>
                Timestamp <b>{fmtDateTime(r.decided_at)}</b>
              </li>
              <li>
                Content sha256 <b><Hash h={r.content_sha256} n={16} /></b>
              </li>
              <li>
                Evidence chain event <b><Hash h={r.event_hash} n={16} /></b>
              </li>
            </ul>
            <div className="form-actions">
              {canWrite && !r.superseded_by_id && (
                <button className="button" onClick={() => nav(`/app/reviews/new?supersedes=${r.id}`)}>
                  Create revised version
                </button>
              )}
              <Link className="button outline" to="/app/evidence">
                See it in the chain
              </Link>
            </div>
            <p className="muted small" style={{ marginTop: 14 }}>
              A decided review cannot be edited. A change is a new review that points back to this one, so both stay in the record.
            </p>
          </div>
        ) : (
          <form onSubmit={decide}>
            <div className="panel-head">
              <h2>Your decision</h2>
              <span className="muted small">Recorded with your name and the time, then locked</span>
            </div>
            <div className="decision-options" role="radiogroup">
              {(Object.keys(DECISION_LABEL) as Decision[]).map((d) => (
                <label key={d} className={'opt' + (decision === d ? ' on' : '') + (d === 'rejected' ? ' rej' : '')}>
                  <input
                    type="radio"
                    name="decision"
                    value={d}
                    checked={decision === d}
                    onChange={() => {
                      setDecision(d);
                      setConfirming(false);
                    }}
                    disabled={!canWrite}
                  />
                  <span>{DECISION_LABEL[d]}</span>
                </label>
              ))}
            </div>
            <label className="field">
              <span>Notes {decision && decision !== 'approved' ? '(required)' : ''}</span>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setConfirming(false);
                }}
                placeholder="What must change before it goes out, what you checked, or why it is rejected."
                disabled={!canWrite}
                style={{ minHeight: 100 }}
              />
            </label>
            {confirming && (
              <div className="notice">
                This decision will be locked and added to the evidence chain. It cannot be edited afterwards. Press the button again to
                record it.
              </div>
            )}
            <div className="form-actions">
              <button className={'button' + (decision === 'rejected' ? ' danger' : '')} type="submit" disabled={busy || !canWrite}>
                {busy ? 'Recording' : confirming ? 'Record and lock' : 'Record decision'}
              </button>
            </div>
            {!canWrite && <p className="muted small">Choose a plan to record decisions.</p>}
            <ErrorLine>{problem}</ErrorLine>
          </form>
        )}
      </section>
    </>
  );
}
