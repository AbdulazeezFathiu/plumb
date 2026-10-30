// Production smoke: drives the deployed site like a new adviser, with the Stripe SANDBOX card.
// Usage: BASE=https://plumbcompliance.com node prod-smoke.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://plumbcompliance.com';
const H = { 'X-Requested-With': 'plumb' };
const out = 'screens-prod';
fs.mkdirSync(out, { recursive: true });
const log = (...a) => console.log('·', ...a);
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); log('ok', m); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const api = ctx.request;
try {
  await page.goto(BASE + '/');
  ok((await page.title()).includes('Plumb'), 'landing loads');
  await page.screenshot({ path: `${out}/01-landing.png` });

  const pricing = await (await api.get(BASE + '/api/pricing')).json();
  ok(pricing.monthly_usd === 249, `pricing (${pricing.founding_remaining} founding left)`);

  // free check on a real adviser site
  const s = await api.post(BASE + '/api/scan', { data: { url: 'https://integrawealthadvisors.com' } });
  ok(s.ok(), 'scan accepted');
  const { id } = await s.json();
  let scan;
  for (let i = 0; i < 40; i++) {
    scan = await (await api.get(`${BASE}/api/scan/${id}`)).json();
    if (['done', 'error'].includes(scan.status)) break;
    await page.waitForTimeout(3000);
  }
  ok(scan.status === 'done', `scan done: ${(scan.result?.findings || []).map((f) => f.rule_id).join(',')}`);
  await page.goto(`${BASE}/r/${id}`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/02-report.png`, fullPage: true });

  // signup + monthly checkout (sandbox)
  const email = `smoke+${Date.now()}@plumbcompliance.com`;
  const su = await api.post(BASE + '/api/auth/signup', { headers: H, data: { email, password: 'Smoke-test-pass-2026!', firm_name: 'Smoke Test Advisers LLC' } });
  ok(su.ok(), `signup ${email}`);
  const nocsrf = await api.post(BASE + '/api/reviews', { data: { title: 'x', channel: 'website', content_text: 'x' } });
  ok(nocsrf.status() === 403, 'CSRF header enforced');
  const unpaid = await api.post(BASE + '/api/reviews', { headers: H, data: { title: 'x', channel: 'website', content_text: 'x' } });
  ok(unpaid.status() === 402, 'unpaid write blocked (402)');

  const co = await (await api.post(BASE + '/api/billing/checkout', { headers: H, data: { plan: 'monthly' } })).json();
  ok(co.url?.includes('checkout.stripe.com'), 'checkout session created');
  await page.goto(co.url);
  await page.waitForSelector('#payment-method-label-card', { timeout: 45000 }).then((e) => e.click({ force: true })).catch(() => {});
  await page.waitForSelector('#cardNumber', { timeout: 30000 });
  await page.fill('#cardNumber', '4242424242424242');
  await page.fill('#cardExpiry', '1234');
  await page.fill('#cardCvc', '123');
  if (await page.locator('#billingName').isVisible().catch(() => false)) await page.fill('#billingName', 'Smoke Test');
  const country = page.locator('#billingCountry');
  if (await country.isVisible().catch(() => false)) await country.selectOption('US');
  if (await page.locator('#billingPostalCode').isVisible().catch(() => false)) await page.fill('#billingPostalCode', '10001');
  await page.click('.SubmitButton');
  await page.waitForURL(/\/app\?checkout=success/, { timeout: 90000 });
  let me;
  for (let i = 0; i < 30; i++) {
    me = await (await api.get(BASE + '/api/auth/me')).json();
    if (me.can_write) break;
    await page.waitForTimeout(2000);
  }
  ok(me.can_write, `real Stripe webhook activated plan (${me.firm?.plan}/${me.plan_status ?? me.firm?.plan_status})`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/03-dashboard.png` });

  // the record
  const rv = await (await api.post(BASE + '/api/reviews', { headers: H, data: { title: 'Home page', channel: 'website', content_text: 'Named a Five Star Wealth Manager. "They changed my life." - Jane D. We guarantee results.' } })).json();
  ok((rv.findings || []).length > 0, `review findings: ${(rv.findings || []).map((f) => f.rule_id).join(',')}`);
  const dec = await api.post(`${BASE}/api/reviews/${rv.id}/decision`, { headers: H, data: { decision: 'approved_with_changes', notes: 'Add rating date, provider and client disclosure; remove guarantee.' } });
  ok(dec.ok(), 'decision recorded');
  const again = await api.post(`${BASE}/api/reviews/${rv.id}/decision`, { headers: H, data: { decision: 'approved', notes: 'x' } });
  ok(again.status() === 409, 'decided review locked (409)');
  const v = await (await api.get(BASE + '/api/evidence/verify')).json();
  ok(v.ok === true, `evidence chain verifies (length ${v.length})`);
  const ex = await api.get(BASE + '/api/export');
  const buf = await ex.body();
  ok(ex.ok() && buf.length > 1000, `export zip ${buf.length} bytes`);
  fs.writeFileSync(`${out}/binder.zip`, buf);
  await page.goto(`${BASE}/app/reviews/${rv.id}`);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/04-review.png`, fullPage: true });

  const cal = await (await api.get(BASE + '/api/calendar')).json();
  ok((cal.items || cal).length > 0, `calendar generated (${(cal.items || cal).length} items)`);
  console.log(JSON.stringify({ email, firm: me.firm?.id }));
} finally {
  await browser.close();
}
