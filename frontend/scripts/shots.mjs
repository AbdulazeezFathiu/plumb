// Screenshot every page in mock mode at desktop and phone widths.
// Usage: node scripts/shots.mjs [baseUrl] [filter]
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:5199';
const only = process.argv[3];
const out = new URL('../screens/', import.meta.url).pathname;
const pages = [
  ['landing', '/?mock=reset', true],
  ['pricing', '/pricing', true],
  ['check', '/check', false],
  ['report', '/r/demo123', true],
  ['signup', '/signup?plan=founding', false],
  ['login', '/login', false],
  ['forgot', '/forgot', false],
  ['reset', '/reset?token=abc', false],
  ['dashboard', '/app', true],
  ['reviews', '/app/reviews', true],
  ['review-new', '/app/reviews/new', false],
  ['review-decided', '/app/reviews/OLDEST', true],
  ['review-pending', '/app/reviews/LAST', true],
  ['promoters', '/app/promoters', true],
  ['vendors', '/app/vendors', true],
  ['calendar', '/app/calendar', true],
  ['evidence', '/app/evidence', true],
  ['export', '/app/export', false],
  ['billing', '/app/billing', false],
  ['settings', '/app/settings', true],
  ['notfound', '/nope', false],
];
const browser = await chromium.launch();
const errors = [];
for (const [w, h, tag] of [[1440, 900, 'desk'], [390, 844, 'phone']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: tag === 'phone' ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag} ${page.url()} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} ${page.url()} console: ${m.text()}`); });
  await page.goto(base + '/?mock=reset');
  for (let [name, path, full] of pages) {
    if (only && !name.includes(only)) continue;
    if (path.includes('LAST') || path.includes('OLDEST')) {
      // newest review id: open the list and click the first pending one
      await page.goto(base + '/app/reviews');
      await page.waitForSelector('table.data a');
      const links = page.locator('table.data td.primary a');
      const href = await (path.includes('OLDEST') ? links.last() : links.first()).getAttribute('href');
      path = href;
    }
    await page.goto(base + path);
    await page.waitForTimeout(name === 'report' ? 4500 : name === 'landing' ? 2200 : 900);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 0) errors.push(`${tag} ${name} horizontal overflow ${overflow}px`);
    await page.screenshot({ path: `${out}${tag}-${name}.png`, fullPage: full });
  }
  await ctx.close();
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no errors, no overflow');
