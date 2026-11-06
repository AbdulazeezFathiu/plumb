/* /new-ria-checklist: "What examiners ask new RIAs for". The content is Markdown written for
   Plumb (sales/new-ria-exam-checklist.md, copied in by scripts/sync-content.mjs) and rendered at
   build time, so the prerendered page carries the full text. Printable; PDF when one exists. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CallLink } from '../components/CallCta';
import { Wordmark } from '../components/Mark';
import { DISCLAIMER, Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CHECKLIST_PDF } from '../content/checklistMeta';
import source from '../content/new-ria-checklist.md?raw';
import { markdown } from '../md';
import { track } from '../track';
import '../styles/convert.css';

export const CHECKLIST = markdown(source);
export const CHECKLIST_TITLE = CHECKLIST.title ?? 'What examiners ask new RIAs for';

export default function NewRiaChecklist() {
  useEffect(() => track('legal_view', { where: 'new-ria-checklist' }, true), []);
  return (
    <div className="site">
      <Scaffold />
      <div className="no-print">
        <SiteHeader />
      </div>
      <article className="marked guide checklist-page">
        <div className="wrap narrow">
          <div className="print-only print-head">
            <Wordmark />
            <span>plumb · new RIA exam checklist</span>
          </div>
          <nav className="crumbs no-print" aria-label="Breadcrumb">
            <Link to="/">Plumb</Link> / <Link to="/guides">Guides</Link>
          </nav>
          <span className="eyebrow">Checklist for new advisers</span>
          <h1>{CHECKLIST_TITLE}</h1>
          <p className="guide-dates">General information, not legal advice. Sources are linked in the text.</p>
          <div className="actions no-print" style={{ justifyContent: 'flex-start' }}>
            <button
              className="button outline"
              type="button"
              onClick={() => {
                track('report_cta', { cta: 'checklist_print' });
                window.print();
              }}
            >
              Print this checklist
            </button>
            {CHECKLIST_PDF && (
              <a className="button link" href={CHECKLIST_PDF} download onClick={() => track('report_cta', { cta: 'checklist_pdf' })}>
                Download PDF
              </a>
            )}
          </div>
          <div className="prose" dangerouslySetInnerHTML={{ __html: CHECKLIST.html }} />

          <div className="next-step no-print" style={{ marginTop: 48 }}>
            <span className="eyebrow">If you want help keeping it</span>
            <h2>Plumb keeps the record side of this list.</h2>
            <p className="quiet">
              The marketing review log, promoters and ratings register, Reg S-P vendor register, compliance calendar and an exam
              binder you can export at any time. Your CCO makes the decisions; Plumb keeps them dated, and any later edit shows.
            </p>
            <div className="actions" style={{ justifyContent: 'flex-start' }}>
              <CallLink where="new-ria-checklist" className="button" />
              <Link className="button outline" to="/pricing" onClick={() => track('report_cta', { cta: 'checklist_pricing' })}>
                Start with Plumb
              </Link>
            </div>
          </div>
          <p className="disclaimer guide-disclaimer">{DISCLAIMER} This page is general information, not legal advice.</p>
        </div>
      </article>
      <div className="no-print">
        <SiteFooter />
      </div>
    </div>
  );
}
