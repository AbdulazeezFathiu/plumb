import { expect, test } from '@playwright/test';

/* Free check (6 Nov 2026): paste-a-post mode runs the rule checks on pasted text and groups by item. */
test('paste mode flags a client shout-out and offers next steps', async ({ page }) => {
  await page.goto('/check?mode=text');
  await expect(page.getByRole('button', { name: 'A social post or text' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Text to check').fill(
    'So grateful for clients like Jenna, who told us working with us changed her retirement plans! Rated a Five Star Wealth Manager.',
  );
  await page.getByRole('button', { name: 'Check this text' }).click();
  await expect(page.locator('.paste-result h2')).toContainText('to look at before this goes out');
  await expect(page.locator('.paste-result .scan-item').first()).toBeVisible();
  await expect(page.locator('.paste-result .rule').first()).toContainText('Plumb check');
});

const REFERENCE_POST =
  "Huge thanks to my client Jordan for the 5-star review! 'Marcus helped me retire 5 years early.' Up 22% this year with our growth portfolio 🚀";

test('the reference post: right findings and a Fix my post draft with a copy button', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/check?mode=text');
  await page.getByLabel('Text to check').fill(REFERENCE_POST);
  await page.getByRole('button', { name: 'Check this text' }).click();
  await expect(page.locator('.paste-result h2')).toContainText('3 items to look at');
  const result = page.locator('.paste-result');
  await expect(result).toContainText('Testimonial describes an outcome or result');
  await expect(result).toContainText('Star rating or review score: possibly a third-party rating');
  await expect(result).toContainText('year-to-date');
  await expect(result).not.toContainText('does not say the person is a current client');
  const draft = page.locator('.fix-post-text');
  await expect(draft).toContainText('22% [net of fees, year-to-date through [MM/DD/YYYY]]');
  await expect(page.locator('.fix-post')).toContainText('the CCO decides');
  await page.locator('.fix-post').getByRole('button', { name: 'Copy' }).click();
  await expect(page.locator('.fix-post').getByRole('button', { name: 'Copied' })).toBeVisible();
});

test('on a phone the results are compact, details one tap away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/check?mode=text');
  await page.getByLabel('Text to check').fill(REFERENCE_POST);
  await page.getByRole('button', { name: 'Check this text' }).click();
  const first = page.locator('.compact-item').first();
  await expect(first).toBeVisible();
  await expect(first.locator('.ci-problem')).not.toBeEmpty();
  await expect(first.locator('.ci-fix')).not.toBeEmpty();
  await expect(first.locator('.scan-item')).toBeHidden();
  await first.locator('summary').click();
  await expect(first.locator('.scan-item')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('homepage hero: paste a social post is a primary button', async ({ page }) => {
  await page.goto('/');
  const btn = page.locator('.hero .actions a.button', { hasText: 'Paste a social post' });
  await expect(btn).toBeVisible();
  await expect(btn).not.toHaveClass(/outline|link/);
  await btn.click();
  await expect(page).toHaveURL(/\/check\?mode=text$/);
  await expect(page.getByLabel('Text to check')).toBeVisible();
});

test('website mode offers the registration choice', async ({ page }) => {
  await page.goto('/check');
  await expect(page.getByLabel('Your firm is registered with')).toBeVisible();
  await page.getByRole('button', { name: 'A social post or text' }).click();
  await expect(page.getByLabel('Text to check')).toBeVisible();
});
