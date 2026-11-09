/* Wake the API before the visitor needs it. The function and the database sleep when idle, and the
   first request after that takes about 5 seconds (docs/DEPLOY.md, Region and latency). A visitor
   reading a public page is usually 20 seconds or more from pressing Run the check or Create
   account, so a tiny /api/health call on arrival hides the wake-up. At most once every 4 minutes
   per tab. Its own module so the main chunk does not pull in api.ts. */
let warmedAt = 0;

export function warmApi(): void {
  if (import.meta.env.VITE_MOCK === '1' || typeof window === 'undefined') return;
  const now = Date.now();
  if (now - warmedAt < 4 * 60 * 1000) return;
  warmedAt = now;
  try {
    void fetch('/api/health', { credentials: 'omit', cache: 'no-store' }).catch(() => {});
  } catch {
    /* warming is best effort */
  }
}
