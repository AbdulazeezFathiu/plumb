/* A new registrant completes the binder: written policies from the questionnaire, adopted and signed;
 * the annual review with facts from the record; a Form CRS delivery; a read-only seat for an
 * outside consultant; and the exam binder (PDF + ZIP) with its document request index.
 * Runs against the REAL stack; the plan is switched on directly in the e2e database. */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { shot, sqlite, uniqueEmail, unzipTo } from './helpers';

test.describe.configure({ mode: 'serial' });

const email = uniqueEmail('exam');
const PASSWORD = 'first-binder-complete-2026';
let ctx: BrowserContext;
let page: Page;

test.beforeAll(async ({ browser }) => {
  ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
});
test.afterAll(async () => ctx?.close());

test('a new registrant signs up and the plan is on', async () => {
  await page.goto('/signup');
  await page.getByLabel('Firm name').fill('Juniper Ridge Advisers LLC');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/app\/billing/);
  const me = await (await page.request.get('/api/auth/me')).json();
  expect(sqlite("UPDATE firms SET plan = 'founding', plan_status = 'active' WHERE id = ?", [me.firm.id])).toBe('1');

  await page.goto('/app');
  const panel = page.locator('section.panel', { has: page.getByRole('heading', { name: 'Exam readiness' }) });
  await expect(panel).toContainText('Written compliance policies and procedures');
  await expect(panel).toContainText('Missing in Plumb');
  await shot(page, 'dashboard-readiness');
});

test('policies: questionnaire writes a tailored draft, the CCO edits and adopts it', async () => {
  await page.locator('#side-nav').getByRole('link', { name: 'Policies & procedures' }).click();
  await expect(page.getByRole('heading', { name: 'Policies & procedures' })).toBeVisible();
  await expect(page.getByText('No written policies yet.')).toBeVisible();

  await page.getByLabel('Chief Compliance Officer').fill('Rosa Delgado');
  await page.getByLabel('People at the firm').fill('2');
  await page.getByLabel('Social media').check();
  await page.getByRole('radiogroup', { name: 'Uses testimonials, endorsements or paid promoters' }).getByRole('radio', { name: 'Yes' }).click();
  await page.getByLabel('Service providers with client information').fill('Schwab Advisor Services\nWealthbox');
  await shot(page, 'policies-questionnaire');
  await page.getByRole('button', { name: 'Write my draft' }).click();

  await expect(page.locator('.policy-status.draft')).toContainText('Draft · version 1');
  const manual = page.locator('article.manual');
  await expect(manual).toContainText('DRAFT for the Chief Compliance Officer');
  await expect(manual).toContainText('Rosa Delgado');
  await expect(manual).toContainText('Social media');
  await expect(manual).toContainText('Wealthbox');
  await expect(page.locator('.manual-toc')).toContainText('Code of ethics and personal trading');
  await shot(page, 'policies-draft');

  // Edit the text: a firm-specific line.
  await page.getByRole('button', { name: 'Edit text' }).click();
  const area = page.locator('#manual-text');
  await area.fill((await area.inputValue()) + '\nThe firm reviews its custodian relationship each March.\n');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(manual).toContainText('each March');

  await page.getByRole('button', { name: 'Adopt and sign' }).click();
  await expect(page.getByLabel('Your full name')).toHaveValue('Rosa Delgado');
  await page.getByRole('button', { name: 'Sign and adopt' }).click();
  await expect(page.locator('.drawer .problem')).toContainText('Tick the box');
  await page.getByLabel(/I have read this version/).check();
  await shot(page, 'policies-adopt');
  await page.getByRole('button', { name: 'Sign and adopt' }).click();
  await expect(page.locator('.policy-status.adopted')).toContainText('In force · version 1');
  await expect(manual).toContainText('Adopted version 1');
  await expect(manual).not.toContainText('DRAFT for the Chief Compliance Officer');
  await expect(page.getByRole('button', { name: 'Start a revision' })).toBeVisible();
  await shot(page, 'policies-adopted');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^policies-.+-v1-adopted\.pdf$/);
});

test('annual review: facts from the record, an issue noted, signed into a report', async () => {
  await page.locator('#side-nav').getByRole('link', { name: 'Annual review' }).click();
  await page.getByRole('button', { name: 'Start the review' }).click();
  await page.waitForURL(/\/app\/annual-review\/\d+/);
  const items = page.locator('ol.checklist > li');
  await expect(items.first()).toBeVisible();
  const n = await items.count();
  expect(n).toBeGreaterThanOrEqual(15);
  // Facts come from Plumb: the policies adopted a moment ago.
  await expect(items.first().locator('.facts')).toContainText('Version 1 adopted');

  for (let i = 0; i < n; i++) await items.nth(i).getByRole('radio', { name: 'No issue' }).click();
  const privacy = page.locator('li.check-item', { hasText: 'Privacy and Reg S-P' });
  await privacy.getByRole('radio', { name: 'Issue found' }).click();
  await privacy.getByPlaceholder(/What did you find/).fill('Wealthbox 72-hour notice evidence missing; attestation requested.');
  await page.getByLabel('Summary of the review').fill('First review since registration. The program works apart from one vendor gap.');
  await page.getByLabel('Actions and recommendations').fill('Get the Wealthbox attestation by 31 December.');
  await expect(page.locator('.progress-line')).toContainText(`${n} of ${n} areas answered · 1 with an issue`);
  await expect(page.locator('.progress-line')).toContainText('Saved');
  await shot(page, 'annual-review-checklist');

  await page.getByLabel('Your full name').fill('Rosa Delgado');
  await page.getByLabel('I carried out this review and the answers are accurate.').check();
  await page.getByRole('button', { name: 'Sign and complete' }).click();
  await expect(page.locator('.page-head .eyebrow')).toHaveText('Signed report');
  await expect(page.getByText('Report SHA-256')).toBeVisible();
  await expect(privacy.locator('.tag')).toHaveText('Issue found');
  await shot(page, 'annual-review-signed');
});

test('Form CRS delivery is logged', async () => {
  await page.locator('#side-nav').getByRole('link', { name: 'Form CRS deliveries' }).click();
  await expect(page.getByText('No deliveries logged yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Log a delivery' }).click();
  await page.getByLabel('Recipients').fill('2');
  await page.getByLabel('Your reference').fill('HH-0142');
  await page.getByRole('button', { name: 'Log delivery' }).click();
  await expect(page.locator('table.data')).toContainText('HH-0142');
  await shot(page, 'crs-log');
});

test('team: an outside consultant gets a read-only seat', async ({ browser }) => {
  await page.locator('#side-nav').getByRole('link', { name: 'Team' }).click();
  const consultant = uniqueEmail('consultant');
  await page.getByLabel('Email').fill(consultant);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = await page.locator('.copy-row code').innerText();
  expect(link).toMatch(/\/invite\?token=/);
  await expect(page.locator('table.data')).toContainText(consultant);
  await shot(page, 'team-invited');

  const other = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const p2 = await other.newPage();
  await p2.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await expect(p2.getByRole('heading', { name: 'Join Juniper Ridge Advisers LLC.' })).toBeVisible();
  await p2.getByLabel('Choose a password').fill('consultant-pass-2026');
  await shot(p2, 'invite-accept');
  await p2.getByRole('button', { name: 'Accept and open the record' }).click();
  await p2.waitForURL(/\/app$/);
  await expect(p2.locator('.banner')).toContainText('Read-only access.');
  await p2.goto('/app/policies');
  await expect(p2.locator('.policy-status.adopted')).toBeVisible();
  await expect(p2.getByRole('button', { name: 'Start a revision' })).toHaveCount(0);
  const w = await p2.request.post('/api/crs-deliveries', {
    data: { delivered_on: new Date().toISOString().slice(0, 10), occasion: 'other', method: 'email' },
    headers: { 'X-Requested-With': 'plumb' },
  });
  expect(w.status()).toBe(403);
  expect((await p2.request.get('/api/export')).status()).toBe(200);
  await shot(p2, 'consultant-readonly');
  await other.close();

  await page.reload();
  // The first table is the team; the second is the owner's consultant access log.
  await expect(page.locator('table.data').first()).toContainText('Read only');
  await expect(page.getByRole('heading', { name: 'Consultant access log' })).toBeVisible();
  const log = page.locator('table.data').last();
  await expect(log).toContainText(consultant);
  await expect(log).toContainText('Downloaded the full export (ZIP)');
  await shot(page, 'team-consultant-log');
});

test('exam binder: indexed PDF and ZIP of source records, chain verifies', async () => {
  await page.locator('#side-nav').getByRole('link', { name: 'Exam binder' }).click();
  const list = page.locator('ul.readiness');
  await expect(list).toContainText('Written compliance policies and procedures');
  await expect(list.locator('li.held', { hasText: 'Annual compliance review' })).toBeVisible();
  await shot(page, 'binder-page');

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF only' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^plumb-binder-.+\.pdf$/);
  const dir = mkdtempSync(join(tmpdir(), 'plumb-exam-'));
  await pdf.saveAs(join(dir, 'binder.pdf'));
  expect(readFileSync(join(dir, 'binder.pdf')).subarray(0, 5).toString()).toBe('%PDF-');

  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download exam binder' }).click()]);
  await zip.saveAs(join(dir, 'binder.zip'));
  unzipTo(join(dir, 'binder.zip'), join(dir, 'out'));
  const files = readdirSync(join(dir, 'out'));
  for (const f of ['binder.pdf', 'document_request_index.csv', 'crs_deliveries.csv', 'policies', 'annual_reviews', 'verify_chain.py'])
    expect(files).toContain(f);
  expect(readdirSync(join(dir, 'out', 'policies'))).toContain('v1-adopted.pdf');
  const index = readFileSync(join(dir, 'out', 'document_request_index.csv'), 'utf8');
  expect(index).toMatch(/Written compliance policies and procedures.*In this binder/);
  expect(index).toMatch(/Form CRS delivery records.*In this binder/);
  const result = execFileSync('python3', ['verify_chain.py'], { cwd: join(dir, 'out'), encoding: 'utf8' });
  expect(result).toMatch(/^OK: \d+ events/);

  // Look at the PDF the way an examiner would.
  const viewer = await ctx.newPage();
  await viewer.goto('file://' + join(dir, 'out', 'index.html'));
  await expect(viewer.getByText('Index: typical document request, mapped to this binder')).toBeVisible();
  await shot(viewer, 'binder-index-html');
  await viewer.close();
});
