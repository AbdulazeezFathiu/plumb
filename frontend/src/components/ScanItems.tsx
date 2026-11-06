import type { ScanItem, Severity } from '../api';
import { plumbFor } from '../plumbFor';
import '../styles/check.css';

export const SEV_ORDER: Severity[] = ['high', 'medium', 'low'];

export function countItems(items: ScanItem[]): Record<Severity, number> {
  const c = { high: 0, medium: 0, low: 0 } as Record<Severity, number>;
  items.forEach((it) => (c[it.severity] = (c[it.severity] ?? 0) + 1));
  return c;
}

/* One item on the page (an award, a testimonial, a sentence) and every rule note about it.
   The ids (TE-1, TR-2 ...) are Plumb's own check numbers, not the SEC's: labeled as such. */
export function ItemCard({ it, withPlumb = false }: { it: ScanItem; withPlumb?: boolean }) {
  const keeps = withPlumb ? plumbFor(it.rule_ids[0] ?? '') : null;
  const many = it.findings.length > 1;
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
      {it.excerpt && <blockquote>{it.excerpt}</blockquote>}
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
        {it.location && <span className="loc">{it.location.replace(/^https?:\/\//, '')}</span>}
      </footer>
    </article>
  );
}
