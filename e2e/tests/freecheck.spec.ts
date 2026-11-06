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

test('website mode offers the registration choice', async ({ page }) => {
  await page.goto('/check');
  await expect(page.getByLabel('Your firm is registered with')).toBeVisible();
  await page.getByRole('button', { name: 'A social post or text' }).click();
  await expect(page.getByLabel('Text to check')).toBeVisible();
});
