/* A new adviser's whole journey through the REAL stack (FastAPI + sqlite + Stripe sandbox + Vite).
 * The tests run in order and share one browser context, so the session carries through. */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  FIXTURE_SITE,
  STRIPE,
  payOnStripeCheckout,
  postWebhook,
  shot,
  sqlite,
  stripeEvent,
  stripeDelete,
  stripeGet,
  tinyPdf,
  uniqueEmail,
  unzipTo,
} from './helpers';

test.describe.configure({ mode: 'serial' });

const PASSWORD = 'plumb-line-true-2026';
const email = uniqueEmail('cco');
let ctx: BrowserContext;
let page: Page;
let firmId = 0;
let reportId = '';
let foundingBefore = 0;
let foundingTotal = 20;
let firstReviewId = 0;
let subscriptionObj: Record<string, any> = {};
let paidForReal = false;

test.beforeAll(async ({ browser }) => {
  ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
});
test.afterAll(async () => ctx?.close());

test('landing loads and pricing shows founding places from /api/pricing', async () => {
  const pricing = await (await page.request.get('/api/pricing')).json();
  foundingBefore = pricing.founding_remaining;
  foundingTotal = pricing.founding_total;
  expect(pricing.founding_total).toBeGreaterThan(0);

  await page.goto('/');
  await expect(page.locator('h1').first()).toBeVisible();
  // The "N of 50 places left" line only shows once SHOW_PLACES_FROM (5) places are taken.
  const placesShown = pricing.founding_total - pricing.founding_remaining >= 5;
  const places = page.getByText(`${pricing.founding_remaining} of ${pricing.founding_total} places left`);
  if (placesShown) await expect(places).toBeVisible();
  else await expect(places).toHaveCount(0);
  await shot(page, 'landing');

  await page.goto('/pricing');
  if (placesShown) await expect(places).toBeVisible();
  await expect(page.getByText('$1,990').first()).toBeVisible();
  await shot(page, 'pricing');
});

test('free website check on the fixture site produces a report with findings', async () => {
  await page.goto('/check');
  await page.getByLabel('Website address').fill(FIXTURE_SITE);
  await page.getByRole('button', { name: 'Run the check' }).click();
  await expect(page.locator('.scan-log')).toBeVisible();
  await shot(page, 'check-running');
  await page.waitForURL(/\/r\//, { timeout: 90_000 });
  reportId = decodeURIComponent(page.url().split('/r/')[1]);

  await expect(page.locator('h1.report-title')).toHaveText('Harbor Ridge Wealth Partners');
  await expect(page.getByText('Pages read').first()).toBeVisible();
  // The fixture site has guarantees, an undated award, testimonials and no Form CRS link.
  await expect(page.locator('.finding').first()).toBeVisible();
  for (const rule of ['GP-1', 'TR-1', 'TE-1', 'RD-1']) await expect(page.locator('.finding .rule', { hasText: rule }).first()).toBeVisible();
  await expect(page.locator('.report-meta')).toContainText('not found'); // Form CRS
  const high = Number(await page.locator('.tally-cell.high .n').innerText());
  expect(high).toBeGreaterThan(0);
  await shot(page, 'report');

  // The report has its own shareable link.
  const fresh = await ctx.newPage();
  await fresh.goto(`/r/${encodeURIComponent(reportId)}`);
  await expect(fresh.locator('.finding').first()).toBeVisible();
  await fresh.close();
});

test('report: founding offer at the next step, and signup from it arrives with the firm filled in', async () => {
  await page.goto(`/r/${encodeURIComponent(reportId)}`);
  const offer = page.locator('.next-step .next-founding');
  await expect(offer).toContainText('Founding offer: $1,990 a year');
  const ctas: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/events') && r.method() === 'POST') {
      const b = JSON.parse(r.postData() || '{}');
      if (b.name === 'report_cta') ctas.push(b.props.cta);
    }
  });
  await offer.getByRole('link', { name: 'Take a founding place' }).click();
  await expect(page).toHaveURL(/\/signup\?plan=founding&from=report&scan=/);
  await expect(page.getByRole('combobox')).toHaveValue('Harbor Ridge Wealth Partners');
  await expect(page.locator('.hint-line')).toContainText('Filled in from your check of');
  await expect(page.locator('#firm-results')).toHaveCount(0);
  await expect.poll(() => ctas).toContain('founding');
});

test('signup with firm typeahead from the SEC roster lands on the plan picker', async () => {
  await page.goto('/signup?plan=founding');
  await page.getByLabel('Firm name').fill('harbor');
  const option = page.getByRole('option').first();
  await expect(option).toBeVisible();
  await shot(page, 'signup-typeahead');
  const optionText = await option.innerText();
  await option.click();
  await expect(page.getByText(/Matched SEC roster · CRD \d+/)).toBeVisible();
  expect(optionText).toMatch(/CRD \d+/);
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await page.waitForURL(/\/app\/billing/);
  await expect(page.getByRole('heading', { name: 'Choose a plan' })).toBeVisible();
  if (foundingTotal - foundingBefore >= 5) await expect(page.getByText(`${foundingBefore} of ${foundingTotal} places left`)).toBeVisible();
  await shot(page, 'plan-picker');

  const me = await (await page.request.get('/api/auth/me')).json();
  firmId = me.firm.id;
  expect(me.firm.crd).toMatch(/^\d+$/);
  expect(me.can_write).toBe(false);
});

test('checkout opens a real Stripe Checkout session, then the webhook activates the plan', async () => {
  test.skip(!STRIPE.STRIPE_SECRET_KEY, 'no Stripe sandbox keys in backend/.env.stripe-sandbox');

  // The API answers with a real hosted Checkout URL.
  const pre = await page.request.post('/api/billing/checkout', {
    data: { plan: 'founding' },
    headers: { 'X-Requested-With': 'plumb' },
  });
  expect(pre.status()).toBe(200);
  expect((await pre.json()).url).toMatch(/^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_/);

  // Now the way an adviser does it: the button on the plan picker.
  await page.getByRole('button', { name: /Pay \$1,990 a year/ }).click();
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 });
  const sessionFromUrl = /\/(cs_test_[A-Za-z0-9]+)/.exec(page.url())?.[1];
  expect(sessionFromUrl).toBeTruthy();
  await shot(page, 'stripe-checkout');

  const paid = await payOnStripeCheckout(page);
  let sessionId = sessionFromUrl!;
  if (paid) {
    sessionId = new URL(page.url()).searchParams.get('session_id') || sessionId;
    // Back in Plumb before Stripe's webhook could reach localhost: the dashboard waits for it.
    await expect(page.getByText('Waiting for Stripe to confirm')).toBeVisible();
    await shot(page, 'checkout-waiting');
  }

  // Stripe cannot reach localhost, so deliver the webhook events ourselves, signed with the
  // local STRIPE_WEBHOOK_SECRET exactly as Stripe signs them. When the hosted checkout was paid,
  // the event bodies are the REAL sandbox objects; otherwise realistic stand-ins.
  let session: Record<string, any>;
  let subscription: Record<string, any>;
  if (paid) {
    session = await stripeGet(`checkout/sessions/${sessionId}`);
    expect(session.payment_status).toBe('paid');
    expect(session.metadata.firm_id).toBe(String(firmId));
    subscription = await stripeGet(`subscriptions/${session.subscription}`);
  } else {
    const now = Math.floor(Date.now() / 1000);
    session = {
      id: sessionId, object: 'checkout.session', mode: 'subscription', payment_status: 'paid', status: 'complete',
      customer: 'cus_e2eLocal', subscription: 'sub_e2eLocal', client_reference_id: String(firmId),
      metadata: { firm_id: String(firmId), plan: 'founding' },
    };
    subscription = {
      id: 'sub_e2eLocal', object: 'subscription', customer: 'cus_e2eLocal', status: 'active',
      metadata: { firm_id: String(firmId), plan: 'founding' },
      items: { object: 'list', data: [{ id: 'si_e2e', price: { id: STRIPE.STRIPE_PRICE_FOUNDING }, current_period_end: now + 365 * 86400 }] },
    };
  }
  // A forged signature is refused.
  const forged = await postWebhook(page.request, stripeEvent('checkout.session.completed', session), 'whsec_wrong');
  expect(forged.status()).toBe(400);

  subscriptionObj = subscription;
  paidForReal = paid;
  const r1 = await postWebhook(page.request, stripeEvent('checkout.session.completed', session));
  expect(r1.status()).toBe(200);
  const r2 = await postWebhook(page.request, stripeEvent('customer.subscription.updated', subscription));
  expect(r2.status()).toBe(200);

  if (!paid) await page.goto('/app?checkout=success&session_id=' + sessionId);
  await expect(page.getByText('Your Founding plan is active')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.banner')).toHaveCount(0);
  await shot(page, 'dashboard-active');

  const me = await (await page.request.get('/api/auth/me')).json();
  expect(me.can_write).toBe(true);
  expect(me.plan).toBe('founding');
  expect(me.current_period_end).toBeTruthy();
  const pricing = await (await page.request.get('/api/pricing')).json();
  expect(pricing.founding_remaining).toBe(foundingBefore - 1);
});

test('review by pasted text: findings, decision with notes, locked, revised version', async () => {
  await page.goto('/app/reviews/new');
  await page.getByLabel('Title', { exact: true }).fill('LinkedIn post, November');
  await page.locator('form.form-sheet select').first().selectOption('social');
  await page.locator('form.form-sheet textarea').fill(
    'We are the top-rated advisor in Ohio. Our clients enjoy guaranteed returns with no risk.\n' +
      'Named a Five Star Wealth Manager. Book a call today.',
  );
  await shot(page, 'review-new');
  await page.getByRole('button', { name: 'Run checklist and open review' }).click();
  await page.waitForURL(/\/app\/reviews\/\d+$/);
  firstReviewId = Number(page.url().split('/').pop());
  await expect(page.getByRole('heading', { name: 'LinkedIn post, November' })).toBeVisible();
  await expect(page.locator('.finding').first()).toBeVisible();
  await expect(page.locator('.finding .rule', { hasText: 'GP-1' }).first()).toBeVisible();
  await expect(page.getByText('Awaiting decision')).toBeVisible();
  await shot(page, 'review-pending');

  await page.getByText('Approved with changes', { exact: true }).click();
  await page.getByRole('button', { name: 'Record decision' }).click();
  await expect(page.getByText(/Say what has to change/)).toBeVisible(); // notes are required
  await page.locator('section.decision textarea').fill('Remove "guaranteed" and "no risk"; date the award and name who gave it.');
  await page.getByRole('button', { name: 'Record decision' }).click();
  await expect(page.getByText('This decision will be locked')).toBeVisible();
  await page.getByRole('button', { name: 'Record and lock' }).click();

  await expect(page.getByText('Decision recorded · locked')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Approved with changes' })).toBeVisible();
  await expect(page.locator('.locked-notes')).toContainText('Remove "guaranteed"');
  await expect(page.locator('.locked .ledger')).toContainText(email);
  // The evidence event hash is shown (not the "none" placeholder).
  await expect(page.locator('.locked .ledger li', { hasText: 'Evidence chain event' }).locator('code.hash')).toBeVisible();
  await shot(page, 'review-locked');

  // Locked means locked: the API refuses a second decision.
  const again = await page.request.post(`/api/reviews/${firstReviewId}/decision`, {
    data: { decision: 'approved', notes: '' },
    headers: { 'X-Requested-With': 'plumb' },
  });
  expect(again.status()).toBe(409);

  await page.getByRole('button', { name: 'Create revised version' }).click();
  await page.waitForURL(/supersedes=/);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('LinkedIn post, November, revised');
  await page.locator('form.form-sheet textarea').fill(
    'We help Ohio families plan for retirement. Investing involves risk, including loss of principal.\n' +
      'Book a call today. Form CRS: https://example.com/form-crs',
  );
  await page.getByRole('button', { name: 'Run checklist and open review' }).click();
  await page.waitForURL(/\/app\/reviews\/\d+$/);
  const revisedId = Number(page.url().split('/').pop());
  expect(revisedId).not.toBe(firstReviewId);
  await expect(page.getByText(`Revision of review #${firstReviewId}`)).toBeVisible();
  await shot(page, 'review-revised');

  await page.goto(`/app/reviews/${firstReviewId}`);
  await expect(page.getByText(`Superseded by review #${revisedId}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create revised version' })).toHaveCount(0);

  await page.goto('/app/reviews');
  await expect(page.locator('table.data tbody tr')).toHaveCount(2);
  await expect(page.getByText(`revision of #${firstReviewId}`)).toBeVisible();
  await shot(page, 'reviews-list');
});

test('review by file upload: created with title + channel, then the PDF is uploaded and checked', async () => {
  await page.goto('/app/reviews/new');
  await page.getByLabel('Title', { exact: true }).fill('Client newsletter, Q4 (PDF)');
  await page.locator('form.form-sheet select').first().selectOption('newsletter');
  await page.getByRole('tab', { name: 'Upload file' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'newsletter-q4.pdf',
    mimeType: 'application/pdf',
    buffer: tinyPdf('Harbor Ridge quarterly letter\nOur clients enjoy guaranteed returns with no risk.\nOur portfolio returned 22% gross of fees in 2024.'),
  });
  await page.getByRole('button', { name: 'Run checklist and open review' }).click();
  await page.waitForURL(/\/app\/reviews\/\d+$/);
  await expect(page.locator('pre.content-text')).toContainText('guaranteed returns with no risk');
  await expect(page.locator('.finding').first()).toBeVisible();
  await expect(page.locator('.finding .rule', { hasText: 'GP-1' }).first()).toBeVisible();
  const r = await (await page.request.get(page.url().replace('/app/', '/api/'))).json();
  expect(r.attachment_name).toBe('newsletter-q4.pdf');
  expect(r.content_sha256).toMatch(/^[0-9a-f]{64}$/);
  await shot(page, 'review-upload');
});

test('promoter register: paid testimonial with no agreement is flagged TE-4', async () => {
  await page.goto('/app/promoters');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Mary Kowalski');
  await page.locator('.drawer select').first().selectOption('testimonial');
  await page.getByLabel('Compensated, cash or non-cash').check();
  await page.getByLabel('What was paid').fill('Referral fee');
  await page.getByLabel('Paid in last 12 months, USD').fill('2500');
  await page.getByLabel('Disclosure text used').fill('Mary is a current client and was paid a referral fee.');
  await shot(page, 'promoter-form');
  await page.getByRole('button', { name: 'Save entry' }).click();

  const row = page.locator('table.data tbody tr', { hasText: 'Mary Kowalski' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('$2,500');
  await expect(row).toContainText('TE-4 · no written agreement');
  await expect(row).toContainText('None'); // agreement column

  const list = await (await page.request.get('/api/promoters')).json();
  expect(list[0]).toMatchObject({ kind: 'testimonial', compensated: true, written_agreement: false, compensation_description: 'Referral fee', needs_written_agreement: true });

  // Editing keeps the backend field names straight (PATCH).
  await row.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Notes', { exact: true }).fill('Used on the testimonials page since 2025');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(row).toBeVisible();
  const after = await (await page.request.get('/api/promoters')).json();
  expect(after[0].notes).toBe('Used on the testimonials page since 2025');
  expect(after[0].compensation_12m_usd).toBe(2500);
  await shot(page, 'promoters');
});

test('vendor register: add a Reg S-P service provider', async () => {
  await page.goto('/app/vendors');
  await page.getByRole('button', { name: 'Add vendor' }).click();
  await page.getByLabel('Vendor', { exact: true }).fill('Redtail Technology');
  await page.getByLabel('Service', { exact: true }).fill('CRM');
  // Reg S-P 72-hour notice: evidence can be a contract, the vendor's terms or an attestation.
  await page.getByLabel(/Contract or addendum/).check();
  await page.getByLabel('Due diligence done').fill('2026-09-15');
  await page.getByLabel('Next review').fill('2027-09-15');
  await page.getByRole('button', { name: 'Save vendor' }).click();
  const row = page.locator('table.data tbody tr', { hasText: 'Redtail Technology' });
  await expect(row).toContainText('Contract');
  const vendors = await (await page.request.get('/api/vendors')).json();
  expect(vendors[0]).toMatchObject({ name: 'Redtail Technology', notice_72h_evidence: 'contract', breach_notice_72h: true });
  await expect(row).toContainText('Sep 15, 2026');
  await shot(page, 'vendors');
});

test('calendar: complete a deadline with an evidence note', async () => {
  await page.goto('/app/calendar');
  await expect(page.locator('.cal-row').first()).toBeVisible();
  const row = page.locator('.cal-row', { has: page.getByRole('button', { name: 'Complete' }) }).first();
  const title = (await row.locator('.cal-title').innerText()).split('\n')[0].trim();
  await row.getByRole('button', { name: 'Complete' }).click();
  await page.getByPlaceholder('What was done, where the evidence is').fill('Done; minutes saved in Compliance/2026/Q4.');
  await page.getByRole('button', { name: 'Save' }).click();
  const done = page.locator('.cal-row.done', { hasText: title });
  await expect(done).toContainText('Completed');
  await expect(done).toContainText('Compliance/2026/Q4');
  await shot(page, 'calendar');
});

test('evidence chain verifies intact', async () => {
  await page.goto('/app/evidence');
  await expect(page.locator('table.chain-table tbody tr').first()).toBeVisible();
  // newest first
  const seqs = await page.locator('table.chain-table tbody tr td:first-child').allInnerTexts();
  expect(Number(seqs[0])).toBeGreaterThan(Number(seqs[seqs.length - 1]));
  await expect(page.locator('table.chain-table')).toContainText('Decision recorded');
  await expect(page.locator('table.chain-table')).toContainText(email);
  await page.getByRole('button', { name: 'Verify the chain' }).click();
  await expect(page.locator('.verify-result.ok')).toContainText('Intact');
  await expect(page.locator('.verify-result .verify-head')).toBeVisible();
  await shot(page, 'evidence-ok');
});

test('export: the binder zip has the files, and verify_chain.py passes', async () => {
  await page.goto('/app/export');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download exam binder' }).click(),
  ]);
  const name = download.suggestedFilename();
  expect(name).toMatch(/^plumb-binder-.+-\d{4}-\d{2}-\d{2}\.zip$/); // from Content-Disposition
  await expect(page.getByText(`Downloaded ${name}`)).toBeVisible();
  await shot(page, 'export');

  const dir = mkdtempSync(join(tmpdir(), 'plumb-binder-'));
  const zip = join(dir, name);
  await download.saveAs(zip);
  const out = join(dir, 'binder');
  unzipTo(zip, out);
  const files = readdirSync(out);
  for (const f of ['index.html', 'reviews.csv', 'promoters.csv', 'vendors.csv', 'calendar.csv', 'evidence_chain.jsonl', 'verify_chain.py']) {
    expect(files).toContain(f);
  }
  const result = execFileSync('python3', ['verify_chain.py'], { cwd: out, encoding: 'utf8' });
  expect(result).toMatch(/^OK: \d+ events, head [0-9a-f]{64}/);

  const index = await ctx.newPage();
  await index.goto('file://' + join(out, 'index.html'));
  await expect(index.getByText('Evidence chain verified.')).toBeVisible();
  await shot(index, 'binder-index');
  await index.close();
});

test('tampering with the database breaks verification, with the reason shown', async () => {
  // Someone edits a locked decision directly in the database.
  expect(sqlite("UPDATE reviews SET decision = 'approved', decision_notes = NULL WHERE id = ?", [firstReviewId])).toBe('1');

  await page.goto('/app/evidence');
  await page.getByRole('button', { name: 'Verify the chain' }).click();
  const bad = page.locator('.verify-result.bad');
  await expect(bad).toBeVisible();
  await expect(bad).toContainText(/no longer match(es)? what the evidence chain recorded/);
  await expect(bad.locator('.verify-mismatches')).toContainText(`Review #${firstReviewId}`);
  await expect(bad.locator('.verify-mismatches')).toContainText('the decision, notes or time differ');
  await shot(page, 'evidence-tampered');

  const v = await (await page.request.get('/api/evidence/verify')).json();
  expect(v.ok).toBe(false);
  expect(v.mismatches).toContainEqual({ record: 'review', id: firstReviewId, field: 'decision' });

  // The dashboard says so too.
  await page.goto('/app');
  await expect(page.locator('.chain-status.bad')).toBeVisible();
  await shot(page, 'dashboard-tampered');

  // Put it back (keeps later runs of this firm honest).
  sqlite(
    "UPDATE reviews SET decision = 'approved_with_changes', decision_notes = ? WHERE id = ?",
    ['Remove "guaranteed" and "no risk"; date the award and name who gave it.', firstReviewId],
  );
  const v2 = await (await page.request.get('/api/evidence/verify')).json();
  expect(v2.ok).toBe(true);
});

test('a cancelled plan turns writes off gracefully (402), records stay readable', async () => {
  await page.goto('/app/vendors');
  await expect(page.getByRole('button', { name: 'Add vendor' })).toBeVisible();
  await page.getByRole('button', { name: 'Add vendor' }).click(); // open the form while the plan is still on

  // The subscription ends (cancelled for real in the sandbox when it was paid for real), and
  // Stripe tells us with customer.subscription.deleted.
  const ended = paidForReal
    ? await stripeDelete(`subscriptions/${subscriptionObj.id}`)
    : { ...subscriptionObj, status: 'canceled' };
  expect(ended.status).toBe('canceled');
  expect((await postWebhook(page.request, stripeEvent('customer.subscription.deleted', ended))).status()).toBe(200);

  await page.getByLabel('Vendor', { exact: true }).fill('Orion Advisor Tech');
  await page.getByLabel('Service', { exact: true }).fill('Portfolio accounting');
  await page.getByRole('button', { name: 'Save vendor' }).click();
  await expect(page.locator('.drawer .problem')).toContainText('Your plan is not active');
  await expect(page.locator('.banner')).toContainText('Your plan is not active');
  await shot(page, 'plan-ended-402');

  // Reads and export still work.
  expect((await page.request.get('/api/reviews')).status()).toBe(200);
  expect((await page.request.get('/api/export')).status()).toBe(200);
});

test('logout and login again', async () => {
  await page.goto('/app');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);
  await page.goto('/app/reviews');
  await page.waitForURL(/\/login\?next=/);

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wrong password here');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('That email and password do not match.')).toBeVisible();
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // The plan was cancelled in the previous test, so login lands on billing.
  await page.waitForURL(/\/app\/billing/);
  await expect(page.locator('.side-user')).toHaveText(email);
  await shot(page, 'login-again');
});
