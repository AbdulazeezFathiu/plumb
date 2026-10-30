/* Route-level code splitting that still prerenders and hydrates cleanly.

   lazyRoute(() => import('./pages/X'), 'X') returns a component that:
   - renders the real page straight away once its chunk has loaded (so the
     prerendered HTML hydrates with no Suspense fallback in between), and
   - suspends through React.lazy until then (client-side navigation).

   main.tsx calls preloadFor(location.pathname) before the first render, the
   build-time prerender calls preloadAll(), and idle prefetching warms the
   chunks a visitor is likely to open next. */
import { Component, lazy, type ComponentType, type ReactNode } from 'react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyProps = any;

export interface LazyRoute {
  (props: AnyProps): ReactNode;
  preload: () => Promise<void>;
}

export function lazyRoute<M>(load: () => Promise<M>, name: keyof M & string): LazyRoute {
  let Loaded: ComponentType<AnyProps> | null = null;
  let pending: Promise<void> | null = null;
  const preload = () => {
    pending ??= load().then(
      (m) => {
        Loaded = m[name] as unknown as ComponentType<AnyProps>;
      },
      (err) => {
        pending = null; // allow a retry
        throw err;
      },
    );
    return pending;
  };
  const Lazy = lazy(() => preload().then(() => ({ default: Loaded as ComponentType<AnyProps> })));
  const Route = ((props: AnyProps) => (Loaded ? <Loaded {...props} /> : <Lazy {...props} />)) as LazyRoute;
  Route.preload = preload;
  return Route;
}

/** Warm chunks when the browser is idle. Never throws. */
export function prefetch(routes: LazyRoute[]): void {
  if (typeof window === 'undefined') return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const run = () => routes.forEach((r) => r.preload().catch(() => undefined));
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}

/* A chunk that fails to load almost always means a new version was deployed
   while this tab was open (the old hashed files are gone). Reload once to pick
   up the new version; if that already happened, say so plainly. */
const RELOAD_KEY = 'plumb-chunk-reload';

export class ChunkBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(err: unknown) {
    const msg = String((err as Error)?.message ?? err);
    const chunky = /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch|MIME type/i.test(msg);
    let reloaded = false;
    try {
      reloaded = sessionStorage.getItem(RELOAD_KEY) === '1';
      if (chunky && !reloaded) sessionStorage.setItem(RELOAD_KEY, '1');
    } catch {
      /* storage blocked */
    }
    if (chunky && !reloaded) window.location.reload();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="route-error" role="alert">
        <p>
          <b>This page did not load.</b> Plumb may have just been updated, or the connection dropped.
        </p>
        <button
          className="button small"
          type="button"
          onClick={() => {
            try {
              sessionStorage.removeItem(RELOAD_KEY);
            } catch {
              /* ignore */
            }
            window.location.reload();
          }}
        >
          Reload the page
        </button>
      </div>
    );
  }
}

/** Clear the one-reload guard once a page has rendered fine. */
export function chunkLoadedOk(): void {
  try {
    sessionStorage.removeItem(RELOAD_KEY);
  } catch {
    /* ignore */
  }
}
