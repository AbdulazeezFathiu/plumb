import { expect, test } from '@playwright/test';

/* Trust pages (6 Nov 2026): legal pages render, footer links them, the call request goes through. */
test('legal, about and vendor pages render and are linked from the footer', async ({ page }) => {
  for (const [path, h1] of [
    ['/terms', 'Terms of Service'],
    ['/privacy', 'Privacy Policy'],
    ['/dpa', 'Data Processing Addendum'],
    ['/vendor-review', 'ready for your vendor file'],
    ['/about', 'keeps the record'],
    ['/new-ria-checklist', 'newly registered advisers'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('h1')).toContainText(h1);
  }
  await expect(page.getByText('72 hours').first()).toBeVisible();
  await page.goto('/');
  for (const name of ['Terms of Service', 'Privacy Policy', 'Data Processing Addendum', 'About Plumb', 'Book a 15-minute call']) {
    await expect(page.locator('footer').getByRole('link', { name })).toBeVisible();
  }
});

test('book a call: the fallback request is accepted and the visitor is told when to expect a reply', async ({ page }) => {
  await page.goto('/pricing');
  await page.locator('.call-cta').getByRole('link', { name: 'Book a 15-minute call' }).click();
  await page.waitForURL(/\/call\?from=pricing/);
  // the slot picker comes first; the free-text request is the "none of these times work" fallback
  await page.getByRole('button', { name: 'None of these times work?' }).click();
  await page.getByLabel('Your name').fill('Jane Owner');
  await page.getByLabel('Firm', { exact: true }).fill('Owner Advisers LLC');
  await page.getByLabel('Email', { exact: true }).fill('jane@example.com');
  await page.getByLabel('Times that suit you').fill('Tuesday afternoon');
  await page.getByRole('button', { name: 'Request the call' }).click();
  await expect(page.getByRole('heading', { name: /within one business day/ })).toBeVisible();
});
