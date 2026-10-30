/* Loads the prerendered public pages in Chromium and fails on hydration
   errors or console errors. Usage: node scripts/check-prerender.mjs [baseURL]
   (serve dist/ with the vercel.json rules first). */
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:4173';
const paths = process.argv.slice(3).length
  ? process.argv.slice(3)
  : ['/', '/pricing', '/check', '/guides', '/check?url=example.com', '/app', '/login', '/nope'];

const browser = await chromium.launch();
let bad = 0;
for (const p of paths) {
  const page = await browser.newPage();
  const errs = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|\/api\//.test(m.text())) errs.push(m.text());
  });
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(base + p, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const h1 = await page.locator('h1').first().textContent().catch(() => null);
  const ok = errs.length === 0;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${p.padEnd(44)} h1=${JSON.stringify(h1?.slice(0, 60))}`);
  for (const e of errs) console.log('     ' + e.slice(0, 300));
  await page.close();
}
// Client-side navigation still works after hydration.
const page = await browser.newPage();
await page.goto(base + '/', { waitUntil: 'networkidle' });
await page.locator('header a[href="/guides"]').click();
await page.waitForURL(/\/guides$/);
console.log(`nav  / -> /guides title=${JSON.stringify(await page.title())}`);
await browser.close();
process.exit(bad ? 1 : 0);
