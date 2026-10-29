/* Shared helpers for the Plumb end-to-end suite. */
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type APIRequestContext, type Page } from '@playwright/test';

export const E2E_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BACKEND_DIR = join(E2E_DIR, '..', 'backend');
export const DB_PATH = join(E2E_DIR, '.tmp', 'plumb-e2e.db');
export const SCREENS = join(E2E_DIR, 'screens');
export const API = 'http://127.0.0.1:8000';
export const FIXTURE_SITE = `http://127.0.0.1:${process.env.FIXTURE_PORT || 8799}/`;
// Must match scripts/backend.sh.
export const WEBHOOK_SECRET = process.env.E2E_WEBHOOK_SECRET || 'whsec_plumb_e2e_local_secret';

mkdirSync(SCREENS, { recursive: true });

const shotN: Record<string, number> = {};
/** Full-page screenshot into e2e/screens/<spec>-NN-<name>.png, numbered in journey order. */
export async function shot(page: Page, name: string) {
  const spec = basename(test.info().file).replace(/\.spec\.ts$/, '');
  shotN[spec] = (shotN[spec] ?? 0) + 1;
  await page.waitForTimeout(250); // let entrance transitions settle
  await page.screenshot({ path: join(SCREENS, `${spec}-${String(shotN[spec]).padStart(2, '0')}-${name}.png`), fullPage: true });
}

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${randomBytes(2).toString('hex')}@example.com`;
}

/* ------------------------------------------------------------------ Stripe */

function sandboxEnv(): Record<string, string> {
  const p = join(BACKEND_DIR, '.env.stripe-sandbox');
  if (!existsSync(p)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}
export const STRIPE = sandboxEnv();

/** Read an object from the Stripe sandbox API (no SDK needed). */
export async function stripeGet(path: string): Promise<Record<string, any>> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${STRIPE.STRIPE_SECRET_KEY}` },
  });
  if (!res.ok) throw new Error(`stripe GET ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function stripeDelete(path: string): Promise<Record<string, any>> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${STRIPE.STRIPE_SECRET_KEY}` },
  });
  if (!res.ok) throw new Error(`stripe DELETE ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** The Stripe-Signature header, computed the way Stripe does: t=<unix>,v1=HMAC_SHA256(secret, "<t>.<payload>"). */
export function stripeSignature(payload: string, secret = WEBHOOK_SECRET, t = Math.floor(Date.now() / 1000)) {
  const v1 = createHmac('sha256', secret).update(`${t}.${payload}`, 'utf8').digest('hex');
  return `t=${t},v1=${v1}`;
}

export function stripeEvent(type: string, object: Record<string, unknown>) {
  return {
    id: `evt_e2e_${randomBytes(10).toString('hex')}`,
    object: 'event',
    api_version: '2025-09-30.clover',
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    type,
    data: { object },
  };
}

/** POST a signed event to the backend's webhook, exactly as Stripe would. */
export async function postWebhook(request: APIRequestContext, event: object, secret = WEBHOOK_SECRET) {
  const payload = JSON.stringify(event);
  return request.post(`${API}/api/stripe/webhook`, {
    data: payload,
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': stripeSignature(payload, secret) },
  });
}

/** Pay on Stripe's hosted Checkout page with the 4242 test card. Returns false if the page could not be driven. */
export async function payOnStripeCheckout(page: Page): Promise<boolean> {
  try {
    await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 });
    await page.waitForSelector('#payment-method-label-card', { timeout: 45_000 });
    await page.locator('#payment-method-label-card').click({ force: true });
    await page.waitForSelector('#cardNumber', { timeout: 30_000 });
    await page.fill('#cardNumber', '4242424242424242');
    await page.fill('#cardExpiry', '1234');
    await page.fill('#cardCvc', '123');
    if (await page.locator('#billingName').isVisible().catch(() => false)) await page.fill('#billingName', 'Dana Whitfield');
    const country = page.locator('#billingCountry');
    if (await country.isVisible().catch(() => false)) await country.selectOption('US');
    if (await page.locator('#billingPostalCode').isVisible().catch(() => false)) await page.fill('#billingPostalCode', '10001');
    await shot(page, 'stripe-checkout-filled');
    await page.click('.SubmitButton');
    await page.waitForURL(/localhost:5173\/app\?checkout=success/, { timeout: 90_000 });
    return true;
  } catch (e) {
    console.warn('Stripe hosted checkout could not be driven headless:', (e as Error).message.split('\n')[0]);
    return false;
  }
}

/* ------------------------------------------------------------------- data */

/** Run SQL directly against the e2e database (used to tamper with a record). `?` placeholders.
 * sqlite by default; Postgres (via the backend's own venv + SQLAlchemy) when E2E_DATABASE_URL is set. */
export function sqlite(sql: string, params: (string | number)[] = []) {
  const pg = process.env.E2E_DATABASE_URL;
  if (pg) {
    const named = sql.replace(/\?/g, (() => { let i = 0; return () => `:p${i++}`; })());
    const script =
      'import sys,json\nfrom sqlalchemy import create_engine,text\nfrom app.db import normalize_url\n' +
      'e=create_engine(normalize_url(sys.argv[1]))\nps=json.loads(sys.argv[3])\n' +
      'with e.begin() as c: print(c.execute(text(sys.argv[2]),{f"p{i}":v for i,v in enumerate(ps)}).rowcount)';
    return execFileSync('uv', ['run', 'python', '-c', script, pg, named, JSON.stringify(params)], { cwd: BACKEND_DIR, encoding: 'utf8' }).trim().split('\n').pop()!;
  }
  const script = 'import sqlite3,sys,json\nc=sqlite3.connect(sys.argv[1])\nc.execute(sys.argv[2], json.loads(sys.argv[3]))\nc.commit()\nprint(c.total_changes)';
  return execFileSync('python3', ['-c', script, DB_PATH, sql, JSON.stringify(params)], { encoding: 'utf8' }).trim();
}

export function unzipTo(zipPath: string, dest: string) {
  execFileSync('python3', ['-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zipPath, dest]);
}

/** A minimal one-page PDF whose text layer says `text` (Helvetica, one line per \n). */
export function tinyPdf(text: string): Buffer {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const lines = text.split('\n').map((l, i) => `BT /F1 12 Tf 50 ${750 - i * 18} Td (${esc(l)}) Tj ET`).join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(lines)} >>\nstream\n${lines}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
