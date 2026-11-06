/* Every route in src/App.tsx must be reachable on Vercel, and nothing else.

   vercel.json (web service) sends only the real client-side routes (/app/*,
   /r/:id, /login ...) to spa.html. Prerendered public pages are served as
   files (dist/<route>/index.html). Any other path gets dist/404.html with HTTP
   status 404. If someone adds a <Route> to App.tsx and forgets the rewrite, the
   page would 404 on a hard load; this check fails the build instead.

   Run alone: node scripts/check-routes.mjs (uses dist/ for the prerendered
   pages if it exists). prerender.mjs also runs it with its route list. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, '..');
const repo = resolve(frontend, '..');

/** Route paths declared in App.tsx, nested ones joined to their parent. */
export function appRoutes(src = readFileSync(join(frontend, 'src/App.tsx'), 'utf8')) {
  const out = [];
  const stack = [];
  // attribute values in {...} may contain '>' (element={<Shell />}), so skip them whole
  const tagRe = /<Route\b((?:[^>{]|\{[^}]*\})*?)(\/?)>|<\/Route>/g;
  let m;
  while ((m = tagRe.exec(src))) {
    if (m[0] === '</Route>') {
      stack.pop();
      continue;
    }
    const attrs = m[1];
    const selfClosing = m[2] === '/';
    const path = /\bpath="([^"]+)"/.exec(attrs)?.[1];
    const isIndex = /\bindex\b/.test(attrs) && !path;
    const parent = stack.length ? stack[stack.length - 1] : '';
    let full = null;
    if (isIndex) full = parent || '/';
    else if (path) full = path.startsWith('/') ? path : `${parent.replace(/\/$/, '')}/${path}`;
    if (full && !full.endsWith('*')) out.push(full);
    if (!selfClosing) stack.push(full ?? parent);
  }
  return [...new Set(out)];
}

/** The web service's rewrites from vercel.json, as [regex, destination]. */
export function webRewrites(json = JSON.parse(readFileSync(join(repo, 'vercel.json'), 'utf8'))) {
  const rw = json.services?.web?.rewrites ?? [];
  return rw.map((r) => {
    const body = r.source.replace(/:(\w+)\*/g, '(?:.*)').replace(/:(\w+)/g, '[^/]+');
    return [new RegExp(`^${body}/?$`), r.destination, r.source];
  });
}

/** Turn a React Router path into a concrete example URL. */
const example = (p) => p.replace(/:(\w+)/g, 'x1');

export function checkRoutes({ prerendered } = {}) {
  if (!prerendered) {
    const dist = join(frontend, 'dist');
    prerendered = ['/'];
    const walk = (dir, base) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (!statSync(p).isDirectory() || f === 'assets' || f === 'fonts') continue;
        if (existsSync(join(p, 'index.html'))) prerendered.push(`${base}/${f}`);
        walk(p, `${base}/${f}`);
      }
    };
    if (existsSync(dist)) walk(dist, '');
  }
  const pre = new Set(prerendered);
  const rewrites = webRewrites();
  const spa = rewrites.filter(([, d]) => d === '/spa.html');
  const problems = [];
  const routes = appRoutes();
  if (routes.length < 20) problems.push(`only ${routes.length} routes parsed from App.tsx; parser broken?`);

  for (const r of routes) {
    if (r.includes(':')) {
      // Dynamic: /guides/:slug is prerendered per slug; others need the SPA.
      if (r === '/guides/:slug') continue;
      if (!spa.some(([re]) => re.test(example(r)))) problems.push(`${r}: no spa.html rewrite in vercel.json`);
      continue;
    }
    if (pre.has(r)) continue;
    if (!spa.some(([re]) => re.test(r)) && !spa.some(([re]) => re.test(r + '/')))
      problems.push(`${r}: neither prerendered nor sent to spa.html by vercel.json`);
  }
  // Paths that must NOT fall into the SPA shell (they must get the real 404).
  for (const p of ['/nonexistent', '/wp-login.php', '/.env', '/r', '/guides/nope/extra', '/applications', '/loginx']) {
    const hit = spa.find(([re]) => re.test(p));
    if (hit) problems.push(`${p} is sent to spa.html by "${hit[2]}" (should be a 404)`);
  }
  // A catch-all would make every unknown URL a 200.
  for (const [re, , src] of rewrites) if (re.test('/zz-unknown/zz')) problems.push(`rewrite "${src}" is a catch-all`);
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = checkRoutes();
  if (problems.length) {
    console.error('check-routes:\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log(`check-routes: ${appRoutes().length} App.tsx routes covered by vercel.json, unknown paths 404`);
}
