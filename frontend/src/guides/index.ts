/* Registry of guides. Every module in this folder except types/index is a
   guide (see types.ts). Order here is the order on /guides; guides not
   listed (including the hub's, see below) are appended, newest first. */
import type { Guide, GuideMeta } from './types';
import type { ComponentType } from 'react';
import { createElement } from 'react';
import { markdown } from '../md';

const ORDER = [
  'first-sec-exam-new-ria',
  'sec-exam-document-request-list',
  'new-ria-first-90-days',
  'marketing-rule-checklist',
  'ria-performance-advertising-rules',
  'testimonials-endorsements-risk-alert-2025',
  'five-star-wealth-manager-award-disclosure',
  'form-crs-website',
  'marketing-books-and-records',
  'reg-s-p-vendor-oversight',
  'new-ria-compliance-calendar',
  'form-adv-annual-amendment-deadline',
  'reg-s-p-amendments-compliance-date',
  'ria-annual-compliance-review-template',
  'ria-code-of-ethics-small-firm',
  'ria-books-and-records-retention',
  'plumb-vs-ria-in-a-box-vs-smartria',
];

const modules = import.meta.glob<{ meta: GuideMeta; default: ComponentType }>(['./*.tsx'], { eager: true });

const TSX_GUIDES: Guide[] = Object.values(modules)
  .filter((m) => m && m.meta && m.default)
  .map((m) => ({ meta: m.meta, Body: m.default }));

/* Guides the marketing agency published in its hub, copied into
   src/content/guides-hub/ (gitignored) by scripts/sync-guides.mjs at the start
   of every build. The folder may be empty or missing (offline, hub down). The
   body is Markdown rendered by md.ts (deterministic, so the prerendered HTML and
   the hydrated page match), or the hub's sanitised HTML when there is no Markdown.
   A TSX guide with the same slug wins. */
interface HubGuide {
  meta: GuideMeta;
  markdown?: string;
  html?: string;
}
const hubFiles = import.meta.glob<HubGuide>('../content/guides-hub/*.json', { eager: true, import: 'default' });
const tsxSlugs = new Set(TSX_GUIDES.map((g) => g.meta.slug));
const HUB_GUIDES: Guide[] = Object.values(hubFiles)
  .filter((h) => h && h.meta && h.meta.slug && !tsxSlugs.has(h.meta.slug) && (h.markdown || h.html))
  .map((h) => {
    const __html = h.markdown ? markdown(h.markdown).html : (h.html as string);
    const Body = () => createElement('div', { className: 'hub-body', dangerouslySetInnerHTML: { __html } });
    return { meta: { ...h.meta, sources: h.meta.sources ?? [] }, Body };
  });

export const GUIDES: Guide[] = [...TSX_GUIDES, ...HUB_GUIDES]
  .sort((a, b) => {
    const ia = ORDER.indexOf(a.meta.slug);
    const ib = ORDER.indexOf(b.meta.slug);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 1e9 : ia) - (ib === -1 ? 1e9 : ib);
    return b.meta.published.localeCompare(a.meta.published);
  });

export function guideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.meta.slug === slug);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-10-30" -> "30 October 2026", without Date (no timezone drift between build and browser). */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
