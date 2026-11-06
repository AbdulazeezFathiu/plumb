/* Two-step sign-in (TOTP authenticator app + one-time recovery codes), end to end on the REAL stack:
 * an owner enrolls (the code is computed here from the secret, RFC 6238), saves recovery codes,
 * signs out, signs back in with a code; a wrong code is refused; a recovery code works once;
 * the owner requires two-step sign-in for the firm and an invited colleague is routed to
 * enrollment before anything else. The plan is switched on directly in the e2e database. */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { shot, sqlite, uniqueEmail } from './helpers';

test.describe.configure({ mode: 'serial' });

/* ------------------------------------------------------------------ TOTP */

function base32Decode(s: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = s.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) throw new Error(`bad base32 character ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 6238: HMAC-SHA1, 30-second steps, 6 digits. */
function totp(secret: string, step = Math.floor(Date.now() / 1000 / 30)): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const off = h[h.length - 1] & 0x0f;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 1_000_000).padStart(6, '0');
}

const stepNow = () => Math.floor(Date.now() / 1000 / 30);
let lastStep = 0;
/** A code from a time step not used before: the server refuses a code it has already accepted. */
async function freshCode(page: Page, secret: string): Promise<string> {
  while (stepNow() <= lastStep) await page.waitForTimeout(1000);
  lastStep = stepNow();
  return totp(secret, lastStep);
}

/* ------------------------------------------------------------------ state */

const ownerEmail = uniqueEmail('mfa-owner');
const PASSWORD = 'two-step-owner-2026';
let ctx: BrowserContext;
let page: Page;
let secret = '';
let recovery: string[] = [];

test.beforeAll(async ({ browser }) => {
  ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
});
test.afterAll(async () => ctx?.close());

async function signIn(p: Page, email: string, password: string) {
  await p.goto('/login');
  await p.getByLabel('Email').fill(email);
  await p.getByLabel('Password').fill(password);
  await p.getByRole('button', { name: 'Sign in' }).click();
}

async function signOut(p: Page) {
  await p.getByRole('button', { name: 'Sign out' }).click();
  await p.waitForURL(/\/login\?signed_out=1/);
}

test('owner signs up; AI processing is off by default; two-step sign-in is off', async () => {
  await page.goto('/signup');
  await page.getByLabel('Firm name').fill('Two Step Advisers LLC');
  await page.getByLabel('Work email').fill(ownerEmail);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/app\/billing/);
  const me = await (await page.request.get('/api/auth/me')).json();
  expect(me.firm.ai_prereview).toBe(false);
  expect(me.user.mfa_enabled).toBe(false);
  expect(me.mfa_enrollment_required).toBe(false);
  expect(sqlite("UPDATE firms SET plan = 'founding', plan_status = 'active' WHERE id = ?", [me.firm.id])).toBe('1');

  await page.goto('/app/security');
  await expect(page.getByRole('heading', { name: 'Sign-in security' })).toBeVisible();
  await expect(page.getByTestId('mfa-status')).toContainText('Off');
});

test('enroll: scan, confirm a code, save the recovery codes', async () => {
  await page.getByRole('button', { name: 'Set up two-step sign-in' }).click();
  await expect(page.getByTestId('mfa-qr').locator('svg')).toBeVisible();
  secret = (await page.getByTestId('mfa-secret').getAttribute('data-secret')) ?? '';
  expect(secret).toMatch(/^[A-Z2-7]{16,}=*$/);
  await shot(page, 'enroll-qr');

  // A wrong code does not turn it on.
  await page.locator('input[name="mfa-code"]').fill('000000' === totp(secret) ? '111111' : '000000');
  await page.getByRole('button', { name: 'Turn on two-step sign-in' }).click();
  await expect(page.getByText(/That code is not right/)).toBeVisible();

  await page.locator('input[name="mfa-code"]').fill(await freshCode(page, secret));
  await page.getByRole('button', { name: 'Turn on two-step sign-in' }).click();
  const box = page.getByTestId('recovery-codes');
  await expect(box).toBeVisible();
  recovery = (await box.locator('code').allInnerTexts()).map((c) => c.trim());
  expect(recovery).toHaveLength(10);
  expect(new Set(recovery).size).toBe(10);
  await shot(page, 'recovery-codes');

  const done = page.getByRole('button', { name: 'Done' });
  await expect(done).toBeDisabled();
  await page.getByLabel('I have saved these codes somewhere safe').check();
  await done.click();
  await expect(page.getByTestId('mfa-status')).toContainText('On');
  await expect(page.getByText('10 of 10 recovery codes left.')).toBeVisible();

  // The change is in the firm's evidence chain.
  const ev = await (await page.request.get('/api/evidence?limit=50')).json();
  const kinds = JSON.stringify(ev);
  expect(kinds).toMatch(/mfa/i);
});

test('sign in again: password alone is not enough; a wrong code is refused; the right one opens', async () => {
  await signOut(page);
  await signIn(page, ownerEmail, PASSWORD);
  await expect(page.getByRole('heading', { name: 'Enter your code.' })).toBeVisible();
  // No session yet.
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);

  const wrong = totp(secret) === '123456' ? '654321' : '123456';
  await page.getByLabel('Authenticator code').fill(wrong);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('.problem')).toContainText('That code is not right');
  await shot(page, 'login-code-wrong');

  await page.getByLabel('Authenticator code').fill(await freshCode(page, secret));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/app(\/|$|\?)/);
  expect((await page.request.get('/api/auth/me')).status()).toBe(200);
});

test('a recovery code signs in once, and only once', async () => {
  const code = recovery[0];
  await signOut(page);
  await signIn(page, ownerEmail, PASSWORD);
  await page.getByRole('button', { name: 'Use a recovery code instead' }).click();
  await page.getByLabel('Recovery code').fill(code);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/app(\/|$|\?)/);
  const st = await (await page.request.get('/api/auth/mfa')).json();
  expect(st.recovery_codes_remaining).toBe(9);

  await signOut(page);
  await signIn(page, ownerEmail, PASSWORD);
  await page.getByRole('button', { name: 'Use a recovery code instead' }).click();
  await page.getByLabel('Recovery code').fill(code);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('.problem')).toContainText(/not right|been used/);

  await page.getByRole('button', { name: 'Use the authenticator app instead' }).click();
  await page.getByLabel('Authenticator code').fill(await freshCode(page, secret));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/app(\/|$|\?)/);
});

test('owner requires two-step sign-in; an invited colleague is routed to enrollment first', async ({ browser }) => {
  await page.goto('/app/security');
  const require = page.locator('input[name="require-mfa"]');
  await require.check();
  await expect(require).toBeChecked();
  const firm = await (await page.request.get('/api/firm')).json();
  expect(firm.require_mfa).toBe(true);
  await shot(page, 'require-mfa-on');

  // Invite a colleague.
  await page.locator('#side-nav').getByRole('link', { name: 'Team' }).click();
  await page.waitForURL(/\/app\/team/);
  const colleague = uniqueEmail('mfa-colleague');
  await page.getByRole('textbox', { name: 'Email' }).fill(colleague);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = await page.locator('.copy-row code').innerText();
  expect(link).toMatch(/\/invite\?token=/);

  const other = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const p2 = await other.newPage();
  await p2.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await p2.getByLabel('Choose a password').fill('colleague-pass-2026');
  await p2.getByRole('button', { name: /Accept/ }).click();
  await p2.waitForURL(/\/app\/security/);
  await expect(p2.getByTestId('mfa-required-notice')).toBeVisible();
  const me2 = await (await p2.request.get('/api/auth/me')).json();
  expect(me2.mfa_enrollment_required).toBe(true);
  // Everything else is refused until they enroll.
  const blocked = await p2.request.get('/api/reviews');
  expect(blocked.status()).toBe(403);
  expect((await blocked.json()).detail).toMatch(/two-step sign-in/);
  // Trying to wander off sends them back.
  await p2.goto('/app/reviews');
  await p2.waitForURL(/\/app\/security/);
  await shot(p2, 'colleague-enroll-gate');

  // Enroll, then the record opens.
  await p2.getByRole('button', { name: 'Set up two-step sign-in' }).click();
  const secret2 = (await p2.getByTestId('mfa-secret').getAttribute('data-secret')) ?? '';
  await p2.locator('input[name="mfa-code"]').fill(totp(secret2));
  await p2.getByRole('button', { name: 'Turn on two-step sign-in' }).click();
  await p2.getByLabel('I have saved these codes somewhere safe').check();
  await p2.getByRole('button', { name: 'Done' }).click();
  await expect.poll(async () => (await (await p2.request.get('/api/auth/me')).json()).mfa_enrollment_required).toBe(false);
  expect((await p2.request.get('/api/reviews')).status()).toBe(200);
  await other.close();
});

test('while required, the owner cannot turn two-step sign-in off', async () => {
  await page.goto('/app/security');
  await expect(page.getByRole('button', { name: 'Turn off' })).toBeDisabled();
  const r = await page.request.post('/api/auth/mfa/disable', {
    data: { code: await freshCode(page, secret) },
    headers: { 'X-Requested-With': 'plumb' },
  });
  expect(r.status()).toBe(409);
});
