/* The free check on pasted copy: a LinkedIn or Instagram caption, a client shout-out you want to
   repost, or page text the website check could not read. Same deterministic rules as the website
   check (POST /api/scan/text), no AI, nothing stored. Results show inline, grouped by item, with
   a suggested corrected version ("Fix my post") built from the findings. */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type SuggestedPost, type TextChannel, type TextCheckResult } from '../api';
import { CallLink } from './CallCta';
import { CompactItem, ItemCard, SEV_ORDER, useNarrow } from './ScanItems';
import { track } from '../track';
import '../styles/check.css';

const CHANNELS: [TextChannel, string][] = [
  ['social', 'Social post (LinkedIn, Instagram, Facebook, X)'],
  ['website', 'Website page text'],
  ['newsletter', 'Newsletter or blog post'],
  ['email', 'Email to clients or prospects'],
  ['other', 'Something else'],
];

/** Placeholders the adviser must fill, highlighted so none is missed. */
function withPlaceholders(text: string) {
  // one level of nesting: "[net of fees, year-to-date through [MM/DD/YYYY]]" is one placeholder
  return text.split(/(\[(?:[^[\]\n]|\[[^[\]\n]*\])*\])/g).map((part, i) =>
    part.startsWith('[') && part.endsWith(']') ? (
      <mark key={i}>{part}</mark>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

function FixMyPost({ s }: { s: SuggestedPost }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.text);
      setCopied('ok');
      track('report_cta', { cta: 'paste_fix_copy' });
    } catch {
      setCopied('fail');
    }
    setTimeout(() => setCopied('idle'), 2500);
  };
  return (
    <section className="fix-post" aria-labelledby="fix-post-h">
      <div className="fix-post-head">
        <h3 id="fix-post-h">Fix my post: a suggested version</h3>
        <button type="button" className="button" onClick={copy}>
          {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Select and copy' : 'Copy'}
        </button>
      </div>
      <p className="fix-post-note">
        <b>A starting point, not an approved post.</b> Built from the findings above by fixed rules, no AI. Fill in or delete
        every <mark>[bracketed]</mark> item, check each statement is true, and the CCO decides whether it goes out.
      </p>
      <pre className="fix-post-text" tabIndex={0}>
        {withPlaceholders(s.text)}
      </pre>
      {s.changes.length > 0 && (
        <ul className="fix-post-changes">
          {s.changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function PasteCheck({ initialChannel = 'social', autoFocus = false }: { initialChannel?: TextChannel; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const [channel, setChannel] = useState<TextChannel>(initialChannel);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [res, setRes] = useState<TextCheckResult | null>(null);
  const narrow = useNarrow(640);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (text.trim().length < 20) return setProblem('Paste at least a sentence or two of the post or page.');
    setBusy(true);
    setProblem('');
    try {
      const r = await api.checkText(text.trim(), channel);
      setRes(r);
      track('paste_check', { channel, findings: r.items.length });
    } catch (err) {
      const e2 = err as ApiError;
      setProblem(e2.status === 429 ? 'That is the hourly limit for pasted checks from one connection. Try again in a little while.' : e2.detail || 'The check could not run. Try again in a minute.');
    } finally {
      setBusy(false);
    }
  };

  const n = res?.items.length ?? 0;
  const ordered = res ? SEV_ORDER.flatMap((s) => res.items.filter((it) => it.severity === s)) : [];
  return (
    <div className="paste-check">
      <form onSubmit={submit}>
        <label className="sr-only" htmlFor="paste-text">
          Text to check
        </label>
        <textarea
          id="paste-text"
          placeholder={'Paste a caption, a post or page text. For example:\n"Thanks to my client Jordan for the 5-star review! Up 22% this year with our growth portfolio."'}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setRes(null);
          }}
          maxLength={20000}
          autoFocus={autoFocus}
        />
        <div className="row">
          <label className="sr-only" htmlFor="paste-channel">
            Where it will appear
          </label>
          <select id="paste-channel" value={channel} onChange={(e) => setChannel(e.target.value as TextChannel)}>
            {CHANNELS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <button className="button" type="submit" disabled={busy}>
            {busy ? 'Checking' : 'Check this text'}
          </button>
          <span className="note">No account. Not stored. Rule checks only, no AI.</span>
        </div>
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
      </form>

      {res && (
        <div className="paste-result" aria-live="polite">
          {n > 0 ? (
            <>
              <h2>
                {n} item{n === 1 ? '' : 's'} to look at before this goes out.
              </h2>
              {narrow ? (
                <div className="compact-list">
                  {ordered.map((it, i) => (
                    <CompactItem it={it} key={it.rule_ids.join('-') + i} withPlumb />
                  ))}
                </div>
              ) : (
                ordered.map((it, i) => <ItemCard it={it} key={it.rule_ids.join('-') + i} withPlumb />)
              )}
              {res.suggested && <FixMyPost s={res.suggested} />}
            </>
          ) : (
            <>
              <h2>Nothing flagged by these checks.</h2>
              <p className="quiet">
                The rules looked for testimonials and client shout-outs without disclosures, outcome claims, star ratings,
                awards without dates or providers, performance figures, projected returns and "as seen in" claims. That is not
                the same as approved: you still decide, and the record of that decision is what an examiner asks for.
              </p>
            </>
          )}
          <p className="quiet">
            In Plumb, this check is the first step of a review: you decide, and the post, your decision and the date go into the
            record. <Link to="/demo">See a sample record</Link> or <CallLink where="paste-check" className="inline-link">book a 15-minute call</CallLink>.
          </p>
        </div>
      )}
    </div>
  );
}
