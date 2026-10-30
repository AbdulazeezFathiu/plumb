/* Build-time renderer for the public pages (see scripts/prerender.mjs). */
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { AppRoutes } from './App';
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
