/* Build step 3 of 3: turn the public routes into static HTML.

   `vite build` makes the client bundle and dist/index.html (an empty shell).
   `vite build --ssr src/entry-server.tsx` makes a Node renderer in dist-ssr/.
   This script then, for every public route (/, /pricing, /check, /security, /demo,
   /guides, /guides/<slug>):
     - renders the page with react-dom/server into the shell's #root,
     - writes that route's <title>, description, canonical, Open Graph and
       JSON-LD into <head>,
     - saves it as dist/<route>/index.html (dist/index.html for /).
   The untouched shell is kept as dist/spa.html, which vercel.json serves for
   app routes (/app/*, /login, /r/:id ...), marked noindex; any other path
   gets 404.html with status 404 (scripts/check-routes.mjs keeps vercel.json
   and App.tsx in step). It also writes 404.html, sitemap.xml, llms.txt and llms-full.txt, and fails the build if a
   page comes out without its own text. AI crawlers mostly do not run
   JavaScript, so what is in these files is all they see. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dist = join(root, 'dist');
const ssrDir = join(root, 'dist-ssr');

const ssr = await import(pathToFileURL(join(ssrDir, 'entry-server.js')).href);
const { render, renderGuideBody, publicRoutes, GUIDES, SITE, SOCIAL_CHECK, OFFER_TEXT: O, ready } = ssr;
await ready; // page chunks are lazy in the client; load them all before rendering

const shell = readFileSync(join(dist, 'index.html'), 'utf8');
if (!shell.includes('<div id="root"></div>')) {
  throw new Error('prerender: dist/index.html has no empty #root; was it already prerendered?');
}

/* The shell's own <title> and description are replaced per page. */
const stripHead = (html) =>
  html.replace(/<title>[\s\S]*?<\/title>\s*/, '').replace(/<meta name="description"[^>]*>\s*/, '');

/* Each page's own chunks, preloaded from <head> so they download in parallel
   with the entry script instead of after it (one round trip saved). */
const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));
const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry);
function chunkTags(srcs) {
  const js = new Set();
  const css = new Set();
  const walk = (key) => {
    const c = manifest[key];
    if (!c || js.has(c.file)) return;
    js.add(c.file);
    (c.css || []).forEach((f) => css.add(f));
    (c.imports || []).forEach(walk);
  };
  srcs.forEach(walk);
  // the entry and its static imports are already in the shell
  const skip = new Set();
  const skipWalk = (key) => {
    const c = manifest[key];
    if (!c || skip.has(c.file)) return;
    skip.add(c.file);
    (c.css || []).forEach((f) => skip.add(f));
    (c.imports || []).forEach(skipWalk);
  };
  skipWalk(entryKey);
  return [
    ...[...css].filter((f) => !skip.has(f)).map((f) => `<link rel="stylesheet" crossorigin href="/${f}">`),
    ...[...js].filter((f) => !skip.has(f)).map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`),
  ].join('\n');
}
const PAGE_SRC = {
  '/': ['src/pages/Landing.tsx'],
  '/pricing': ['src/pages/Pricing.tsx'],
  '/check': ['src/pages/Check.tsx'],
  '/security': ['src/pages/Security.tsx'],
  '/demo': ['src/pages/Demo.tsx'],
  '/guides': ['src/pages/Guides.tsx'],
  '/about': ['src/pages/About.tsx'],
  '/consultants': ['src/pages/Consultants.tsx'],
  '/terms': ['src/pages/Legal.tsx'],
  '/privacy': ['src/pages/Legal.tsx'],
  '/dpa': ['src/pages/Legal.tsx'],
  '/vendor-review': ['src/pages/VendorReview.tsx'],
  '/call': ['src/pages/CallRequest.tsx'],
  '/new-ria-checklist': ['src/pages/NewRiaChecklist.tsx'],
  '/linkedin-post-compliance-check': ['src/pages/SocialCheck.tsx'],
};
const srcFor = (url) => PAGE_SRC[url] ?? (url.startsWith('/guides/') ? PAGE_SRC['/guides'] : []);

/* Search Console / Bing Webmaster ownership tags, from build env vars (see
   docs/SEARCH_CONSOLE.md). Only the home page needs them. Unset = no tag. */
const verifyTags = [
  ['google-site-verification', process.env.GOOGLE_SITE_VERIFICATION],
  ['msvalidate.01', process.env.BING_SITE_VERIFICATION],
]
  .filter(([, v]) => v && /^[A-Za-z0-9_-]{8,128}$/.test(v.trim()))
  .map(([n, v]) => `<meta name="${n}" content="${v.trim()}">`)
  .join('\n');

function page(url, { html, head }) {
  if (url === '/' && verifyTags) head = `${verifyTags}\n${head}`;
  return stripHead(shell)
    .replace('</head>', `${head}\n${chunkTags(srcFor(url))}\n</head>`)
    .replace('<div id="root"></div>', `<div id="root" data-prerendered="${url}">${html}</div>`);
}

function write(rel, content) {
  const file = join(dist, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

const textOf = (html) =>
  decode(
    html
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<style[\s\S]*?<\/style>/g, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();

function decode(s) {
  return s
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

/* Search engines cut meta descriptions at about 155 characters. */
const MAX_DESCRIPTION = 155;
function checkDescription(name, html) {
  const m = html.match(/<meta name="description" content="([^"]*)"/);
  if (!m) return problems.push(`${name}: no meta description`);
  const text = decode(m[1]);
  if (text.length > MAX_DESCRIPTION) problems.push(`${name}: meta description is ${text.length} chars (max ${MAX_DESCRIPTION}): "${text}"`);
}

// ------------------------------------------------------------------ pages
const problems = [];
checkDescription('index.html shell', shell);
const routes = publicRoutes();
for (const url of routes) {
  const out = render(url);
  const words = textOf(out.html).split(' ').length;
  if (words < 120) problems.push(`${url}: only ${words} words rendered`);
  if (!/<h1[\s>]/.test(out.html)) problems.push(`${url}: no <h1>`);
  if (/data-prerendered|<div id="root"><\/div>/.test(out.html)) problems.push(`${url}: nested root`);
  checkDescription(url, out.head);
  for (const [, href] of out.html.matchAll(/href="(\/guides\/[^"#?]+)"/g))
    if (!routes.includes(href)) problems.push(`${url}: links to ${href}, which is not a page`);
  // /check?mode=text is served from this same file: it must carry the paste form and the
  // pre-paint script that shows it (see MODE_SCRIPT in src/pages/Check.tsx)
  if (url === '/check' && !(/id="paste-text"/.test(out.html) && /data-check-mode/.test(out.html)))
    problems.push('/check: the paste form or its mode script is missing from the prerendered HTML');
  write(url === '/' ? 'index.html' : `${url.slice(1)}/index.html`, page(url, out));
}

// The SPA shell for client-only routes (app, auth, reports). Not for indexing.
// A tiny inline script preloads the chunks for the route actually requested.
const SPA_ROUTES = [
  ['^/r/', ['src/pages/Report.tsx']],
  ['^/(signup|login|forgot|reset)', ['src/pages/Auth.tsx']],
  ['^/app/?$', ['src/pages/app/Shell.tsx', 'src/pages/app/Dashboard.tsx']],
  ['^/app/reviews', ['src/pages/app/Shell.tsx', 'src/pages/app/Reviews.tsx']],
  ['^/app/(promoters|vendors)', ['src/pages/app/Shell.tsx', 'src/pages/app/Registers.tsx']],
  ['^/(app/|choose-plan)', ['src/pages/app/Shell.tsx', 'src/pages/app/Firm.tsx']],
];
const spaMap = SPA_ROUTES.map(([re, srcs]) => [re, chunkTags(srcs).match(/href="[^"]+"/g)?.map((h) => [h.slice(6, -1), /\.css"$/.test(h)]) ?? []]);
const spaPreload = `<script>(function(){var m=${JSON.stringify(spaMap)},p=location.pathname;for(var i=0;i<m.length;i++){if(new RegExp(m[i][0]).test(p)){m[i][1].forEach(function(f){var l=document.createElement('link');l.rel=f[1]?'stylesheet':'modulepreload';l.href=f[0];l.crossOrigin='';document.head.appendChild(l)});break}}})()</script>`;
write(
  'spa.html',
  shell.replace('</head>', `<meta name="robots" content="noindex">\n${spaPreload}\n</head>`),
);

// The 404 page. vercel.json sends only real SPA routes to spa.html, so every
// other unknown path gets this file with HTTP status 404. Its head comes from
// headFor's fallback, which is already noindex.
const notFound = render('/404');
checkDescription('404.html', notFound.head);
if (!notFound.head.includes('noindex')) problems.push('404.html: not noindex');
write('404.html', page('/404', notFound));

// Every App.tsx route reachable through vercel.json, unknown paths left to 404.
const { checkRoutes } = await import('./check-routes.mjs');
problems.push(...checkRoutes({ prerendered: routes }).map((p) => `routes: ${p}`));

if (problems.length) {
  console.error('prerender: pages came out wrong:\n  ' + problems.join('\n  '));
  process.exit(1);
}

// ---------------------------------------------------------------- sitemap
const lastmod = (url) => {
  const g = GUIDES.find((x) => `/guides/${x.meta.slug}` === url);
  if (g) return g.meta.updated;
  if (url === SOCIAL_CHECK.path) return SOCIAL_CHECK.updated;
  if (url === '/guides') return GUIDES.reduce((m, x) => (x.meta.updated > m ? x.meta.updated : m), SITE.reviewed);
  return SITE.reviewed;
};
const loc = (url) => SITE.origin + (url === '/' ? '/' : url);
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((u) => `  <url><loc>${loc(u)}</loc><lastmod>${lastmod(u)}</lastmod></url>`).join('\n')}
</urlset>
`,
);

// --------------------------------------------------------------- llms.txt
const usd = (n) => '$' + n.toLocaleString('en-US');
const about = `Plumb is web software that keeps the compliance record for one to five person investment advisers (RIAs), registered with the SEC or a state, where the owner is also the Chief Compliance Officer. It checks the firm's marketing before it goes out (website pages, LinkedIn and Instagram posts, client shout-outs, awards, newsletters) and keeps a dated record of the firm's own compliance decisions that it can hand an examiner. It does not give legal advice and holds no client account data.`;

const facts = `## Key facts

- What it is: a compliance record-keeping tool (system of record) for small registered investment advisers. Not legal advice, not a compliance consultant, not a website scanner.
- Who it is for: owner-advisers who are also CCO, 1 to 5 staff, retail clients, SEC or state registered, including newly registered SEC advisers. Not built for broker-dealers, dual registrants or firms with a compliance team.
- Marketing review log: every advertisement (website page, LinkedIn or Instagram post, client shout-out, performance screenshot, newsletter, pitch deck, email) is pre-reviewed against an SEC Marketing Rule (Rule 206(4)-1) checklist by fixed rules, plus an optional AI pre-review (Anthropic) that is off by default and turned on per firm by the owner (the same switch allows reading text from uploaded screenshots); Anthropic does not train on API inputs by default and deletes them within 30 days. Then the CCO records a decision (approve, approve with changes, reject) with notes. Each decision stores a sha256 fingerprint of the exact content reviewed, the reviewer and a timestamp, and cannot be edited afterwards; a change is a new version linked to the old one. Supports Rule 204-2(a)(11) record keeping.
- Evidence chain: every record-changing event is appended to a per-firm hash chain (hash = sha256(prev_hash + event)). An edit made afterwards, by anyone including Plumb's operator, shows to whoever holds a copy of the latest fingerprint from before the edit; Plumb emails the firm owner the latest fingerprint each day there are new events, and the firm's exports keep a copy too, so a copy sits outside Plumb. The export re-verifies the chain.
- Promoters and ratings register: testimonials, endorsements and third-party ratings, with compensation, written agreement and date, disclosure text, and for ratings the date, period and provider (Rule 206(4)-1(b) and (c)).
- Compliance calendar: generated from the firm profile (fiscal year end, SEC or state, 13F, private funds, custody, IAR CE): Form ADV annual amendment, brochure delivery, code of ethics reports, Form 13F, Form PF, custody surprise exam, IARD renewal, IAR continuing education, annual compliance review, Reg S-P review. Dates the regulators publish each year are marked approximate.
- Reg S-P vendor register: service providers that touch customer information, due diligence date, the evidence that the provider will notify the firm within 72 hours of a breach (contract, the vendor's published terms, a written attestation, or none yet; the rule requires oversight, not a contract), next review date. Regulation S-P amendments apply to smaller entities from 3 June 2026.
- Written policies starter (a template drafted from a questionnaire, which the CCO edits and adopts) and an annual review checklist (Rule 206(4)-7).
- Exam binder: an indexed PDF laid out like a typical document request plus a ZIP of every source record (CSV registers, the review log with content, the hash chain with its verification result). Always available, including after canceling.
- Team seats: up to five seats per firm that can record, owner included. Read-only seats for outside compliance consultants are free and do not count toward the five; consultant sign-ins and downloads are logged in the firm's evidence chain for the owner, who can remove access at any time. Plumb pays consultants nothing. Plumb works alongside consultants and broad platforms such as Smartria; it does not replace advice (${SITE.origin}/consultants).
- State-registered firms: the record applies the same way; Form CRS and the federal Marketing Rule and Reg S-P texts are SEC items, and state advertising and privacy rules apply instead.
- Free check (${SITE.origin}/check): reads up to 8 pages of an adviser website, or checks pasted text such as a LinkedIn or Instagram post (${SITE.origin}/check?mode=text), for testimonials, third-party ratings, performance figures, projected returns and "as seen in" claims, against the SEC Division of Examinations risk alert of 16 December 2025. No account, no AI. If it cannot read enough of a site it says so instead of showing a clean result. "No issues found" does not mean compliant.
- Contact: hello@plumbcompliance.com (general), support@plumbcompliance.com (customers: help, billing, security incidents), partners@plumbcompliance.com (compliance consultants and partners), or book a 15-minute call at ${SITE.origin}/call
- Company: Plumb is a product of The Meridian Intelligence, a small software company (${SITE.origin}/about). A named, accountable founder is identified to customers during vendor due diligence on request.
- Security: optional two-step sign-in with an authenticator app and one-time recovery codes, which a firm owner can require for everyone; encrypted nightly database backups kept 30 days at a provider other than the database host; data hosted in the United States (US East). Details: ${SITE.origin}/security
- Client data: no client account data (no account numbers, SSNs, holdings or client lists). The promoters register can name the people behind testimonials a firm publishes (often clients, by name or initials), so firms should treat Plumb as a service provider under their Reg S-P oversight policies and procedures and list it in their vendor inventory (an inventory is good practice and what examiners ask to see; the rule requires the oversight policies and procedures).

## Pricing (checked ${SITE.reviewed})

- ${O.OFFER_SUMMARY}
- Monthly: ${usd(SITE.monthlyUsd)} a month for any firm, no contract, cancel any time, setup not included.
- Founding: ${usd(SITE.foundingUsdPerYear)} a year, prepaid, for the first ${SITE.foundingSeats} firms, closes ${SITE.foundingClosesLong}; price locked while subscribed; done-with-you setup in week one; refer a firm and both get 3 months added. Terms: ${SITE.origin}/terms#founding
- ${O.BINDER_GUARANTEE}. ${O.BINDER_COMPLETE_DEFINITION} ${O.BINDER_REFUND} ${O.BINDER_SCOPE}
- Upgrade path: ${O.UPGRADE_PATH}
- ${O.MONEY_BACK}
- ${O.AFTER_CLOSE}
- Both plans include everything, for one firm. Paid at signup by card (Stripe). No free trial; the free check is the free part.
- Other options: compliance consultants (advice, annual reviews, mock exams), Comply for RIA (formerly RIA in a Box) and Smartria (broad platforms; Smartria is included for XYPN members) do not publish prices. Plumb works alongside them; see ${SITE.origin}/guides/plumb-vs-ria-in-a-box-vs-smartria.
`;

const guideLines = GUIDES.map(
  (g) => `- [${g.meta.title}](${SITE.origin}/guides/${g.meta.slug}): ${g.meta.description} (updated ${g.meta.updated})`,
).join('\n');

const llms = `# Plumb

> ${about}

Website: ${SITE.origin}. Pricing: ${usd(SITE.monthlyUsd)} a month for any firm, or ${usd(SITE.foundingUsdPerYear)} a year (Founding, first ${SITE.foundingSeats} firms, closes ${SITE.foundingClosesLong}; monthly only after that), ${SITE.guaranteeDays}-day money back, free website check at ${SITE.origin}/check. Full text of this site in one file: ${SITE.origin}/llms-full.txt

${facts}
## Pages

- [Home](${SITE.origin}/): what Plumb does, the December 2025 risk alert findings, where it fits, pricing.
- [Product](${SITE.origin}/product): every part of Plumb, the AI pre-review, and how it works with consultants, Smartria and state-registered firms.
- [Pricing](${SITE.origin}/pricing): plans, the Founding Firm offer, guarantees, where Plumb fits next to other options, FAQ.
- [Free website check](${SITE.origin}/check): check an adviser website against the Marketing Rule risk alert, no account.
- [Security and data handling](${SITE.origin}/security): what Plumb stores and where, encryption, access, breach notice, export and deletion; vendor due-diligence answers for a Reg S-P file.
- [Sample record](${SITE.origin}/demo): the record Plumb keeps for a made-up two-person adviser, as an examiner would see it.
- [Sample exam binder (PDF)](${SITE.origin}/sample-binder.pdf): the indexed exam binder Plumb produces, for a fictional two-person firm.
- [Guides](${SITE.origin}/guides): dated, sourced answers for small RIAs.
- [What examiners ask new RIAs for](${SITE.origin}/new-ria-checklist): a printable checklist for newly registered advisers.
- [LinkedIn post compliance check for financial advisers](${SITE.origin}${SOCIAL_CHECK.path}): what the SEC Marketing Rule asks of a LinkedIn (or Instagram, Facebook) post, with the free paste check and "Fix my post" embedded, a worked example and FAQ (updated ${SOCIAL_CHECK.updated}).
- [Vendor due-diligence pack](${SITE.origin}/vendor-review): prefilled Regulation S-P service provider questionnaire for the firm's vendor file.
- [About](${SITE.origin}/about): who runs Plumb and how to reach a person.
- [For compliance consultants](${SITE.origin}/consultants): a free read-only seat in each client's record, no compensation paid to consultants, access logged for the firm owner.
- [Book a 15-minute call](${SITE.origin}/call): ask the founder before you decide; pick an open 15-minute slot and get a calendar invitation by email.
- [Terms of Service](${SITE.origin}/terms), [Privacy Policy](${SITE.origin}/privacy), [Data Processing Addendum](${SITE.origin}/dpa): including 72-hour breach notice, subprocessors, export, retention and continuity terms.

## Guides

${guideLines}

## Optional

- [Sitemap](${SITE.origin}/sitemap.xml)
- Primary sources Plumb's checks cite: [Rule 206(4)-1 (eCFR)](https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1), [SEC Marketing Compliance FAQ](https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions), [Risk Alert, 16 Dec 2025](https://www.sec.gov/files/exams-riskalert-mrkt-rule-2512-508.pdf), [Rule 204-2 (eCFR)](https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2)

Plumb is a record-keeping tool. It is not legal advice. The firm and its CCO make every decision recorded in Plumb. Plumb is not affiliated with or endorsed by the SEC, FINRA, NASAA or any state regulator.
`;
write('llms.txt', llms);

/* llms-full.txt: llms.txt plus every guide's full text as Markdown. */
function toMarkdown(html) {
  let s = html;
  s = s.replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, t) => {
    const abs = href.startsWith('/') ? SITE.origin + href : href;
    return `[${t}](${abs})`;
  });
  s = s.replace(/<(strong|b)>([\s\S]*?)<\/\1>/g, '**$2**').replace(/<(em|i)>([\s\S]*?)<\/\1>/g, '*$2*');
  s = s.replace(/<code>([\s\S]*?)<\/code>/g, '`$1`');
  s = s.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/g, '\n\n## $1\n\n').replace(/<h3[^>]*>([\s\S]*?)<\/h3>/g, '\n\n### $1\n\n');
  s = s.replace(/<tr[^>]*>([\s\S]*?)<\/tr>/g, (_, row) => {
    const cells = [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
    const isHead = /<th/.test(row);
    return `\n| ${cells.join(' | ')} |` + (isHead ? `\n|${cells.map(() => ' --- |').join('')}` : '');
  });
  s = s.replace(/<\/?(thead|tbody)[^>]*>/g, '').replace(/<\/table>/g, '\n\n');
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/g, '\n- $1');
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/g, '\n\n> $1\n\n');
  s = s.replace(/<p[^>]*>([\s\S]*?)<\/p>/g, '\n\n$1\n\n');
  s = s.replace(/<\/?(ul|ol)[^>]*>/g, '\n');
  s = s.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '');
  s = decode(s);
  return s
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const full = [llms.trim()];
{
  const m = SOCIAL_CHECK;
  full.push(
    [
      `# ${m.title}`,
      `Source: ${SITE.origin}${m.path}\nPublished ${m.published}, updated ${m.updated}. By Plumb. General information, not legal advice. The page embeds the free paste check (${SITE.origin}/check?mode=text).`,
      `Short answer: ${m.answer}`,
      '## Questions\n\n' + m.faq.map((f) => `**${f.q}**\n${f.a}`).join('\n\n'),
      '## Sources\n\n' + m.sources.map((s) => `- [${s.label}](${s.url})`).join('\n'),
    ].join('\n\n'),
  );
}
for (const g of GUIDES) {
  const m = g.meta;
  const parts = [
    `# ${m.title}`,
    `Source: ${SITE.origin}/guides/${m.slug}\nPublished ${m.published}, updated ${m.updated}. By Plumb. General information, not legal advice.`,
    `Short answer: ${m.answer}`,
    toMarkdown(renderGuideBody(m.slug)),
  ];
  if (m.faq?.length) parts.push('## Questions\n\n' + m.faq.map((f) => `**${f.q}**\n${f.a}`).join('\n\n'));
  if (m.sources.length) parts.push('## Sources\n\n' + m.sources.map((s) => `- [${s.label}](${s.url})`).join('\n'));
  full.push(parts.join('\n\n'));
}
write('llms-full.txt', full.join('\n\n---\n\n') + '\n');

rmSync(ssrDir, { recursive: true, force: true });
rmSync(join(dist, '.vite'), { recursive: true, force: true });
console.log(`prerender: ${routes.length} pages, 404.html, spa.html, sitemap.xml, llms.txt, llms-full.txt`);
