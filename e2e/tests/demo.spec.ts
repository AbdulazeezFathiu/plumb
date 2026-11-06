import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/* /demo shows the same generated sample record as /sample-binder.pdf (backend/scripts/sample_binder.py). */
const record = JSON.parse(readFileSync(new URL('../../frontend/src/content/sample-record.json', import.meta.url), 'utf8'));

test('demo shows the sample record the binder prints', async ({ page }) => {
  await page.goto('/demo');
  await expect(page.locator('h1')).toContainText('What Plumb keeps');
  await expect(page.getByText('simulated clock')).toBeVisible();

  // Binder index: generated date, chain length, and the honest advertising label.
  const binder = page.locator('#binder');
  await expect(binder).toContainText(`${record.chain.events} events`);
  await expect(binder).toContainText('Partly: text of each piece; keep the original file');

  // The award is a rating: no written agreement asked for.
  const award = page.locator('#registers tr', { hasText: 'Five Star' });
  await expect(award).toContainText('Not required for a rating');
  await expect(award).not.toContainText('AGREEMENT MISSING');

  // IAR CE is an individual obligation, in adopting states only.
  const iar = page.locator('#calendar tr', { hasText: 'IAR continuing education' });
  await expect(iar).toContainText('individual obligation');
  await expect(iar).toContainText('adopted the NASAA');
  await expect(page.locator('#calendar')).toContainText('The next one is due 12 months after it');

  // The chain log rows are the sample's reviews, and back-dating row 3 breaks the chain from there.
  const chain = page.locator('#chain');
  await expect(chain.locator('.row')).toHaveCount(record.reviews.length);
  await expect(chain).toContainText('Chain verified');
  await chain.getByRole('button', { name: /back-date row 3/ }).click();
  await expect(chain).toContainText('Mismatch from row 3');
});
