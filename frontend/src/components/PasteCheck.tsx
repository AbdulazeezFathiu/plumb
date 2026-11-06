/* The free check on pasted copy: a LinkedIn or Instagram caption, a client shout-out you want to
   repost, or page text the website check could not read. Same deterministic rules as the website
   check (POST /api/scan/text), no AI, nothing stored. Results show inline, grouped by item. */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type TextChannel, type TextCheckResult } from '../api';
import { CallLink } from './CallCta';
import { ItemCard, SEV_ORDER } from './ScanItems';
import { track } from '../track';
import '../styles/check.css';

const CHANNELS: [TextChannel, string][] = [
  ['social', 'Social post (LinkedIn, Instagram, Facebook, X)'],
  ['website', 'Website page text'],
  ['newsletter', 'Newsletter or blog post'],
  ['email', 'Email to clients or prospects'],
  ['other', 'Something else'],
];

export function PasteCheck({ initialChannel = 'social', autoFocus = false }: { initialChannel?: TextChannel; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const [channel, setChannel] = useState<TextChannel>(initialChannel);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [res, setRes] = useState<TextCheckResult | null>(null);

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
  return (
    <div className="paste-check">
      <form onSubmit={submit}>
        <label className="sr-only" htmlFor="paste-text">
          Text to check
        </label>
        <textarea
          id="paste-text"
          placeholder={'Paste a caption, a post or page text. For example:\n"So grateful for clients like Jenna, who said working with us changed her retirement plans!"'}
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
              {SEV_ORDER.flatMap((s) => res.items.filter((it) => it.severity === s)).map((it, i) => (
                <ItemCard it={it} key={it.rule_ids.join('-') + i} withPlumb />
              ))}
            </>
          ) : (
            <>
              <h2>Nothing flagged by these checks.</h2>
              <p className="quiet">
                The rules looked for testimonials and client shout-outs without disclosures, ratings and awards without dates or
                providers, performance figures, projected returns and "as seen in" claims. That is not the same as approved:
                you still decide, and the record of that decision is what an examiner asks for.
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
