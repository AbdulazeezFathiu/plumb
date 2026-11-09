/* Build-time renderer for the public pages (see scripts/prerender.mjs). */
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { AppRoutes, preloadAll } from './App';
import { GUIDES } from './guides';
import { headFor, headHtml, publicRoutes, SITE } from './seo';

export function render(url: string): { html: string; head: string } {
  const html = renderToString(
    <StaticRouter location={url}>
      <AppRoutes />
    </StaticRouter>,
  );
  return { html, head: headHtml(headFor(url)) };
}

export { GUIDES, headFor, publicRoutes, SITE };
/** The LinkedIn post check page's facts, for its sitemap date and llms.txt / llms-full.txt. */
export { SOCIAL_CHECK } from './socialCheck';
/** The offer wording, so llms.txt says exactly what the pages say. */
export * as OFFER_TEXT from './offer';

/** Resolves once every page chunk is loaded; await it before render(). */
export const ready = preloadAll();

/** One guide's body alone, for llms-full.txt. */
export function renderGuideBody(slug: string): string {
  const g = GUIDES.find((x) => x.meta.slug === slug);
  if (!g) return '';
  const { Body } = g;
  return renderToString(
    <StaticRouter location={`/guides/${slug}`}>
      <Body />
    </StaticRouter>,
  );
}
