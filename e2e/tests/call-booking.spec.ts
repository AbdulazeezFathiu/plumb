import { expect, test } from '@playwright/test';
import { sqlite, uniqueEmail } from './helpers';

/* Book a call (slot picker): open times load client-side in the visitor's zone, a slot is booked,
   it disappears from the list, the cancel link cancels it and frees the slot again. */
test.use({ timezoneId: 'America/Chicago' });

test('book a slot, see it taken, cancel it from the link, and it is free again', async ({ page, request }) => {
  const email = uniqueEmail('call');
  await page.goto('/call?from=e2e');
  await expect(page.locator('h1')).toContainText('before you decide');
  await expect(page.getByLabel('Time zone')).toHaveValue('America/Chicago');

  const firstTime = page.locator('.slot-times .slot-time').first();
  await expect(firstTime).toBeVisible();
  const slots = (await (await request.get('/api/call-slots')).json()).slots as string[];
  expect(slots.length).toBeGreaterThan(0);
  const label = (await firstTime.textContent())?.trim() || '';
  // the first button is the first open slot, shown in Chicago time
  const expected = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).format(
    new Date(slots[0]),
  );
  const norm = (x: string) => x.replace(/[\s\u202f]+/g, ' ');
  expect(norm(label)).toBe(norm(expected));

  await firstTime.click();
  await expect(firstTime).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Your name').fill('E2E Visitor');
  await page.getByLabel('Firm', { exact: true }).fill('E2E Advisers LLC');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Book this time' }).click();
  await expect(page.getByRole('heading', { name: /^Booked:/ })).toBeVisible();
  await expect(page.getByRole('status')).toContainText(email);

  const after = (await (await request.get('/api/call-slots')).json()).slots as string[];
  expect(after).not.toContain(slots[0]);

  // the same slot cannot be booked twice
  const again = await request.post('/api/call-booking', {
    headers: { 'X-Requested-With': 'plumb' },
    data: { start: slots[0], name: 'Someone Else', email: uniqueEmail('call2') },
  });
  expect(again.status()).toBe(409);

  // the emailed cancel link: give the row a known token, then follow /call?cancel=<token>
  const token = `e2e-${Date.now()}`;
  expect(sqlite('UPDATE call_bookings SET cancel_token = ? WHERE email = ?', [token, email.toLowerCase()])).not.toBe('0');
  await page.goto(`/call?cancel=${token}`);
  await expect(page.locator('h1')).toContainText('Cancel your call?');
  await page.getByRole('button', { name: 'Cancel this call' }).click();
  await expect(page.locator('h1')).toContainText('Your call is cancelled.');
  const freed = (await (await request.get('/api/call-slots')).json()).slots as string[];
  expect(freed).toContain(slots[0]);

  await page.getByRole('button', { name: 'Pick another time' }).click();
  await expect(page.locator('.slot-times .slot-time').first()).toBeVisible();
});

test('an unknown cancel link says so and offers the open times', async ({ page }) => {
  await page.goto('/call?cancel=not-a-real-token');
  await expect(page.locator('h1')).toContainText('could not find that booking');
  await page.getByRole('button', { name: 'See the open times' }).click();
  await expect(page.locator('.slot-times .slot-time').first()).toBeVisible();
});
