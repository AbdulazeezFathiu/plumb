import { defineConfig, devices } from '@playwright/test';

// Runs against the REAL stack: FastAPI backend (sqlite, Stripe sandbox), Vite dev server
// (non-mock, /api proxied to :8000) and a static fixture adviser website on 127.0.0.1:8799.
// Set E2E_REUSE=1 to reuse servers you already started yourself.
const reuse = !!process.env.E2E_REUSE;

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    acceptDownloads: true,
    ...devices['Desktop Chrome'],
    viewport: { width: 1360, height: 900 },
  },
  webServer: [
    {
      command: 'node scripts/fixture-server.mjs',
      url: 'http://127.0.0.1:8799/',
      reuseExistingServer: reuse,
      timeout: 20_000,
    },
    {
      command: 'bash scripts/backend.sh',
      url: 'http://127.0.0.1:8000/api/health',
      reuseExistingServer: reuse,
      timeout: 120_000,
      stdout: 'pipe',
    },
    {
      command: 'npm --prefix ../frontend run dev -- --port 5173 --strictPort',
      url: 'http://localhost:5173/',
      reuseExistingServer: reuse,
      timeout: 60_000,
    },
  ],
});
