import { useEffect, useState } from 'react';
import type { ScanItem, ScanOccurrence, Severity } from '../api';
import { plumbFor } from '../plumbFor';
import '../styles/check.css';

export const SEV_ORDER: Severity[] = ['high', 'medium', 'low'];

export function countItems(items: ScanItem[]): Record<Severity, number> {
  const c = { high: 0, medium: 0, low: 0 } as Record<Severity, number>;
  items.forEach((it) => (c[it.severity] = (c[it.severity] ?? 0) + 1));
  return c;
}

/** True on phone-width screens (<= 640px). False during server render and the first paint. */
export function useNarrow(maxWidth = 640): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [maxWidth]);
  return narrow;
}

const short = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '') || u;

/* The places one item was found: each snippet, with the pages it appeared on. Shown when the same
   checks fired in more than one place (a footer badge on every page, three similar testimonials). */
function Occurrences({ occ }: { occ: ScanOccurrence[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? occ : occ.slice(0, 4);
  return (
    <div className="occurrences">
      <p className="label">Found in {occ.length} places</p>
      <ol>
        {shown.map((o, i) => (
          <li key={i}>
            {o.excerpt && <blockquote>{o.excerpt}</blockquote>}
            {o.locations.length > 0 && (
              <span className="occ-locs">
                {o.locations.map(short).join(' · ')}
              </span>
            )}
          </li>
        ))}
      </ol>
      {occ.length > shown.length && (
        <button type="button" className="button link" onClick={() => setAll(true)}>
          Show all {occ.length}
        </button>
      )}
    </div>
  );
}

/* One item on the page (an award, a testimonial, a sentence) and every rule note about it.
   The ids (TE-1, TR-2 ...) are Plumb's own check numbers, not the SEC's: labeled as such. */
export function ItemCard({ it, withPlumb = false }: { it: ScanItem; withPlumb?: boolean }) {
  const keeps = withPlumb ? plumbFor(it.rule_ids[0] ?? '') : null;
  const many = it.findings.length > 1;
  const occ = it.occurrences ?? [];
  const places = occ.length > 1;
  const pages = it.locations ?? (it.location ? [it.location] : []);
  return (
    <article className={`finding ${it.severity} scan-item`}>
      <header>
        <span className={`sev ${it.severity}`}>{it.severity}</span>
        <span className="rule" title="Plumb's own check numbers, not SEC numbering">
          Plumb check{many ? 's' : ''} {it.rule_ids.join(' · ')}
        </span>
        {it.source === 'llm' && (
          <span className="tag" title="Raised by the language-model pass, not by a deterministic rule">
            model-assisted
          </span>
        )}
      </header>
      <h3>{it.title}</h3>
      {places ? <Occurrences occ={occ} /> : it.excerpt && <blockquote>{it.excerpt}</blockquote>}
      {many ? (
        <ol className="item-notes">
          {it.findings.map((f, i) => (
            <li key={f.rule_id + i}>
              <p className="note-title">
                <b>{f.title}</b> <span className="rule">{f.rule_id}</span>
              </p>
              <p className="fix">
                <span className="label">What the rule asks</span>
                {f.detail}
              </p>
              {f.fix && (
                <p className="fix">
                  <span className="label">How to fix</span>
                  {f.fix}
                </p>
              )}
              <p className="cite-line">{f.citation}</p>
            </li>
          ))}
        </ol>
      ) : (
        <>
          <p className="fix">
            <span className="label">{it.findings[0]?.fix ? 'What the rule asks' : 'How to fix'}</span>
            {it.findings[0]?.detail}
          </p>
          {it.findings[0]?.fix && (
            <p className="fix">
              <span className="label">How to fix</span>
              {it.findings[0].fix}
            </p>
          )}
        </>
      )}
      {keeps && (
        <p className="fix keeps">
          <span className="label">What Plumb keeps about it</span>
          {keeps}
        </p>
      )}
      {it.findings.some((f) => f.llm_disputed) && (
        <span className="disputed">Model check: possibly a false positive. Kept so you can judge it.</span>
      )}
      <footer>
        {!many && <span>{it.findings[0]?.citation}</span>}
        {!places && pages.length > 0 && <span className="loc">{pages.map(short).join(' · ')}</span>}
      </footer>
    </article>
  );
}

/* Phone view: severity color, the problem in one line, the fix in one line; everything else
   (the excerpt, what the rule asks, the citation) one tap away. */
export function CompactItem({ it, withPlumb = false }: { it: ScanItem; withPlumb?: boolean }) {
  const fixes = [...new Set(it.findings.map((f) => f.short_fix || (f.fix ?? '').split(/(?<=\.)\s/)[0]).filter(Boolean))];
  const n = it.occurrences?.length ?? 1;
  return (
    <details className={`compact-item ${it.severity}`}>
      <summary>
        <span className="sr-only">{it.severity} severity: </span>
        <span className="ci-problem">
          {it.title}
          {n > 1 ? ` (${n} places)` : ''}
        </span>
        <span className="ci-fix">
          {fixes[0]}
          {fixes.length > 1 ? ` +${fixes.length - 1} more` : ''}
        </span>
        <span className="ci-more" aria-hidden="true">
          Details
        </span>
      </summary>
      <ItemCard it={it} withPlumb={withPlumb} />
    </details>
  );
}
