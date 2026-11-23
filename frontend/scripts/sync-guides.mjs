/* Build step 0: copy every guide the marketing agency has published in its hub
   (the hub's public content API) into src/content/guides-hub/<slug>.json, which
   is gitignored. src/guides/index.ts loads those files next to the TSX guides,
   so a guide the agency publishes goes live on the next build without anyone
   writing TSX. The hub starts that build itself through a Vercel deploy hook on
   each publish.

   Never fails the build. If the hub is down or slow, the site builds with the
   TSX guides only and a warning. A hub guide that would break the build or the
   page rules is skipped (or fixed, where the fix is safe) with a warning:
     - bad slug, no title, no body, no date: skipped
     - meta description over 155 chars: cut at a word boundary
     - no description: taken from the first paragraph
     - a link to /guides/<slug> that is not a page: the link is removed, text kept
     - same slug as a TSX guide: the TSX guide wins, the hub one is skipped

   Env: CONTENT_API_ORIGIN (default https://hub-0g31.onrender.com),
        CONTENT_PRODUCT (default plumb; e.g. stip to test with another product's guides),
        GUIDES_SYNC=0 turns the step off (keeps whatever is already in the folder). */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'src', 'content', 'guides-hub');
const TSX = join(root, 'src', 'guides');
const ORIGIN = (process.env.CONTENT_API_ORIGIN || 'https://hub-0g31.onrender.com').replace(/\/+$/, '');
const PRODUCT = (process.env.CONTENT_PRODUCT || 'plumb').replace(/[^a-z0-9-]/gi, '');
const BASE = `${ORIGIN}/seller/public/content/${PRODUCT}`;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_DESCRIPTION = 155; // prerender.mjs fails the build above this
const LIST_TIMEOUT_MS = 45_000; // the hub can be cold-starting on Render
const ITEM_TIMEOUT_MS = 20_000;
const DEADLINE = Date.now() + 150_000; // the whole step, whatever happens

const log = (m) => console.log(`sync-guides: ${m}`);
const warn = (m) => console.warn(`sync-guides: ${m}`);

async function get(url, ms) {
  const left = DEADLINE - Date.now();
  if (left <= 0) throw new Error('out of time');
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), Math.min(ms, left));
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    throw new Error(e?.name === 'AbortError' ? 'timed out' : e?.message || String(e));
  } finally {
    clearTimeout(t);
  }
}

const day = (iso) => (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null);
const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Plain text of a Markdown line or paragraph (links keep their text). */
const plain = (md) =>
  oneLine(
    md
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`]/g, '')
      .replace(/<[^>]+>/g, ''),
  );

/** Cut to at most `max` chars at a word boundary, ending in an ellipsis. */
export function clip(text, max = MAX_DESCRIPTION) {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  if (sp > max * 0.6) cut = cut.slice(0, sp);
  return cut.replace(/[\s,;:.(-]+$/, '') + '…';
}

/** First prose paragraph of a Markdown body (not a heading, list, quote or table). */
function firstParagraph(md) {
  for (const block of md.split(/\n\s*\n/)) {
    const t = block.trim();
    if (!t || /^(#|[-*+] |\d+[.)] |>|\||<!--)/.test(t)) continue;
    return plain(t);
  }
  return '';
}

/** Split a trailing "## Sources" list off the body into [{label, url}]. The section is
    only removed when every line in it parses, so nothing the agency wrote is lost. */
export function splitSources(md) {
  const m = /^##[ \t]+Sources[ \t]*$/im.exec(md);
  if (!m) return { body: md, sources: [] };
  const after = md.slice(m.index + m[0].length);
  const next = /^#{1,2}[ \t]+\S/m.exec(after);
  const section = next ? after.slice(0, next.index) : after;
  const sources = [];
  for (const raw of section.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const item = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line)?.[1];
    if (!item) return { body: md, sources: [] };
    let s = null;
    let mm;
    if ((mm = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)\s*[.,;]?$/.exec(item))) s = { label: plain(mm[1]), url: mm[2] };
    else if ((mm = /^(.*?)[\s:,(]*<?(https?:\/\/[^\s<>)]+)>?\)?[.,;]?$/.exec(item)))
      s = { label: plain(mm[1]).replace(/[\s:,(-]+$/, '') || mm[2].replace(/^https?:\/\//, ''), url: mm[2] };
    if (!s) return { body: md, sources: [] };
    sources.push(s);
  }
  if (!sources.length) return { body: md, sources: [] };
  const body = (md.slice(0, m.index) + (next ? after.slice(next.index) : '')).trim();
  return { body, sources };
}

const SITE_GUIDE = /(?:https?:\/\/(?:www\.)?plumbcompliance\.com)?\/guides\/([a-z0-9-]+)\/?(?=[)#?"'\s]|$)/;

/** Point links to this site's guides at the relative path, and unlink any that are not a page. */
function fixGuideLinks(slug, md, html, known) {
  const dead = new Set();
  const check = (s) => {
    if (known.has(s)) return true;
    dead.add(s);
    return false;
  };
  if (md) {
    md = md.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, text, href) => {
      const m = new RegExp(`^${SITE_GUIDE.source}`).exec(href);
      if (!m) return all;
      return check(m[1]) ? `[${text}](/guides/${m[1]}${href.slice(m[0].length)})` : text;
    });
    md = md.replace(/(^|[\s(])https?:\/\/(?:www\.)?plumbcompliance\.com\/guides\/([a-z0-9-]+)\/?(?=[\s.,;)]|$)/gm, (all, pre, s) =>
      check(s) ? all : `${pre}plumbcompliance.com/guides/${s}`,
    );
  }
  if (html) {
    html = html.replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (all, href, text) => {
      const m = new RegExp(`^${SITE_GUIDE.source}`).exec(href);
      if (!m) return all;
      return check(m[1]) ? all.replace(`href="${href}"`, `href="/guides/${m[1]}${href.slice(m[0].length)}"`) : text;
    });
  }
  if (dead.size) warn(`${slug}: removed link(s) to guide(s) that are not on the site: ${[...dead].join(', ')}`);
  return { md, html };
}

/** A hub item as a guide record for src/guides/index.ts, or the reason it can't be one. */
export function toGuide(item) {
  const slug = String(item?.slug || '');
  const title = oneLine(item?.title);
  const published = day(item?.published_at) || day(item?.updated_at);
  const updated = day(item?.updated_at) || published;
  let md = typeof item?.body_markdown === 'string' ? item.body_markdown.replace(/\r\n?/g, '\n').trim() : '';
  let html = '';
  if (!SLUG.test(slug)) return { error: 'bad slug' };
  if (!title) return { error: 'no title' };
  if (title.length > 120) return { error: `title is ${title.length} chars (max 120)` };
  if (!published) return { error: 'no published or updated date' };
  if (updated < published) return { error: 'updated date is before the published date' };
  let sources = [];
  if (md) {
    md = md.replace(/^#[ \t]+[^\n]*\n+/, ''); // the page prints its own <h1>
    ({ body: md, sources } = splitSources(md));
  } else if (typeof item?.body_html === 'string' && item.body_html.trim()) {
    html = item.body_html.trim().replace(/^<h1\b[^>]*>[\s\S]*?<\/h1>\s*/i, '');
  }
  const words = plain(md || html.replace(/<[^>]+>/g, ' ')).split(' ').filter(Boolean).length;
  if (words < 80) return { error: `body is only ${words} words` };

  const lead = md ? firstParagraph(md) : plain((/<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html) || [])[1] || '');
  const full = oneLine(item?.description) || lead;
  if (!full) return { error: 'no description and no first paragraph' };
  const description = clip(full);
  const notes = [];
  if (description !== full) notes.push(`description cut from ${full.length} to ${description.length} chars`);
  if (!oneLine(item?.description)) notes.push('description taken from the first paragraph');
  return {
    guide: {
      meta: { slug, title, description, published, updated, answer: full, sources },
      ...(md ? { markdown: md } : { html }),
    },
    notes,
  };
}

async function main() {
  if (process.env.GUIDES_SYNC === '0') return log('off (GUIDES_SYNC=0), keeping src/content/guides-hub as it is');
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const tsx = new Set(
    existsSync(TSX)
      ? readdirSync(TSX)
          .filter((f) => f.endsWith('.tsx'))
          .map((f) => f.slice(0, -4))
      : [],
  );

  let list;
  try {
    list = await get(BASE, LIST_TIMEOUT_MS);
  } catch (e) {
    warn(`WARNING: hub unreachable at ${BASE} (${e.message}); building with the ${tsx.size} TSX guides only`);
    return;
  }
  const metas = Array.isArray(list?.items) ? list.items : [];
  const wanted = [];
  for (const m of metas) {
    const slug = String(m?.slug || '');
    if (!SLUG.test(slug)) warn(`skipped ${JSON.stringify(slug)}: bad slug`);
    else if (tsx.has(slug)) log(`skipped ${slug}: a TSX guide has the same slug (the TSX guide wins)`);
    else if (!wanted.includes(slug)) wanted.push(slug);
  }

  // Fetch the items a few at a time.
  const items = new Map();
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, wanted.length) }, async () => {
      while (next < wanted.length) {
        const slug = wanted[next++];
        try {
          items.set(slug, await get(`${BASE}/${slug}`, ITEM_TIMEOUT_MS));
        } catch (e) {
          warn(`skipped ${slug}: ${e.message}`);
        }
      }
    }),
  );

  const built = [];
  for (const slug of wanted) {
    const item = items.get(slug);
    if (!item) continue;
    if (item.slug !== slug) {
      warn(`skipped ${slug}: the hub returned slug ${JSON.stringify(item.slug)}`);
      continue;
    }
    const r = toGuide(item);
    if (r.error) {
      warn(`skipped ${slug}: ${r.error}`);
      continue;
    }
    for (const n of r.notes) warn(`${slug}: ${n}`);
    built.push(r.guide);
  }

  const known = new Set([...tsx, ...built.map((g) => g.meta.slug)]);
  for (const g of built) {
    const fixed = fixGuideLinks(g.meta.slug, g.markdown, g.html, known);
    if (g.markdown) g.markdown = fixed.md;
    if (g.html) g.html = fixed.html;
    writeFileSync(join(OUT, `${g.meta.slug}.json`), JSON.stringify(g, null, 2) + '\n');
  }
  log(`${built.length} guide(s) from the hub (${PRODUCT}), ${tsx.size} TSX guides`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (e) {
    // Belt and braces: this step must never fail the build.
    warn(`WARNING: unexpected error (${e?.stack || e}); building with the TSX guides only`);
    try {
      rmSync(OUT, { recursive: true, force: true });
    } catch {}
  }
}
