/* An adviser who signs up but does not pay: can look around, sees the choose-plan banner,
 * writes come back 402 and are handled without breaking the page. */
import { expect, test } from '@playwright/test';
import { shot, uniqueEmail } from './helpers';

test('unpaid user gets the choose-plan banner and 402 is handled gracefully', async ({ page }) => {
  const email = uniqueEmail('unpaid');
  await page.goto('/signup');
  await page.getByLabel('Firm name').fill('Quiet Creek Advisers');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password').fill('quiet-creek-2026!');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/app\/billing/);
  await expect(page.getByRole('heading', { name: 'Choose a plan' })).toBeVisible();

  // Skips paying and goes to the dashboard.
  await page.locator('#side-nav').getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.locator('.banner')).toContainText('Choose a plan to start recording.');
  await expect(page.locator('.banner').getByRole('link', { name: 'Choose a plan' })).toBeVisible();
  await expect(page.locator('.plan-strip')).toContainText('None yet');
  await shot(page, 'unpaid-dashboard');

  // Reads work: the calendar was generated at signup.
  await page.locator('#side-nav').getByRole('link', { name: 'Calendar' }).click();
  await expect(page.locator('.cal-row').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete' })).toHaveCount(0);

  // The new-review form explains instead of failing.
  await page.goto('/app/reviews/new');
  await expect(page.getByRole('button', { name: 'Run checklist and open review' })).toBeDisabled();
  await expect(page.getByText('Choose a plan to start recording reviews.')).toBeVisible();
  await shot(page, 'unpaid-new-review');

  // A write that reaches the server anyway gets a 402 with a plain reason, and the page survives.
  const res = await page.evaluate(async () => {
    const r = await fetch('/api/vendors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'plumb' },
      body: JSON.stringify({ name: 'Sneaky', service: 'x' }),
    });
    return { status: r.status, body: await r.json() };
  });
  expect(res.status).toBe(402);
  expect(res.body.detail).toBe('an active plan is required to add or change records');

  // Without the CSRF header the server refuses before anything else.
  const noHeader = await page.evaluate(async () => (await fetch('/api/auth/logout', { method: 'POST' })).status);
  expect(noHeader).toBe(403);

  // Export still works without a plan: records are never held hostage.
  await page.goto('/app/export');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download exam binder' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^plumb-binder-quiet-creek-advisers-/);

  // Choosing a plan goes to Stripe Checkout (sandbox).
  await page.locator('#side-nav').getByRole('link', { name: 'Plan & billing' }).click();
  await page.getByRole('button', { name: /Pay \$249 a month/ }).click();
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 });
  await expect(page).toHaveURL(/cs_test_/);
});

test('forgot password always answers the same way', async ({ page }) => {
  await page.goto('/forgot');
  await page.getByLabel('Email', { exact: true }).fill('nobody-here@example.com');
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible();
});
