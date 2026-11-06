/* Small pieces shared by the app pages. */
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ApiError, type Me } from '../../api';

export interface Session {
  me: Me;
  refresh: () => Promise<void>;
  /** True when writes are allowed (plan active and no 402 seen). */
  canWrite: boolean;
}
export const SessionContext = createContext<Session | null>(null);
export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession outside the app shell');
  return s;
}

/** Load something once (and again on reload()). Keeps the last good data while reloading, and
 * remembers the HTTP status of a failure so the page can say something useful about it. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>('');
  const [status, setStatus] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const live = useRef(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const v = await run();
      if (!live.current) return;
      setData(v);
      setError('');
      setStatus(0);
    } catch (e) {
      const err = e as ApiError;
      if (!live.current) return;
      if (err.status !== 401) {
        setError(err.detail || 'Something went wrong.');
        setStatus(err.status ?? 0);
      }
    } finally {
      if (live.current) setLoading(false);
    }
  }, [run]);
  useEffect(() => {
    live.current = true;
    reload();
    return () => {
      live.current = false;
    };
  }, [reload]);
  return { data, setData, error, status, loading, reload };
}

/* ------------------------------------------------------------- toasts
   A tiny store so any page can say "Saved" without threading a provider. */
export interface Toast {
  id: number;
  text: string;
  kind: 'ok' | 'error';
}
let toasts: Toast[] = [];
let nextId = 1;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export function toast(text: string, kind: Toast['kind'] = 'ok', ms = kind === 'error' ? 8000 : 4000) {
  const t = { id: nextId++, text, kind };
  toasts = [...toasts, t].slice(-3);
  emit();
  setTimeout(() => dismissToast(t.id), ms);
}
export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}
export function Toaster() {
  const list = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => toasts,
    () => toasts,
  );
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={'toast ' + t.kind} role={t.kind === 'error' ? 'alert' : undefined}>
          <span className="toast-mark" aria-hidden="true">{t.kind === 'ok' ? '✓' : '!'}</span>
          <span>{t.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => dismissToast(t.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

/** Placeholder rows while a list loads, so the page does not jump when it arrives. */
export function Skeleton({ rows = 4, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className={'skeleton' + (tall ? ' rows-skel' : '')} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={'bar' + (i === rows - 1 ? ' mid' : '')} />
      ))}
    </div>
  );
}

/** A failed load, said plainly, with a way to try again. */
export function LoadError({ error, status, onRetry, what = 'this page' }: { error: string; status?: number; onRetry?: () => void; what?: string }) {
  if (!error) return null;
  return (
    <div className="load-error" role="alert">
      <p>
        <b>Could not load {what}.</b> {error}
      </p>
      {onRetry && status !== 404 && (
        <button className="button small outline" type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function PageHead({ eyebrow, title, children, lede }: { eyebrow: string; title: string; children?: ReactNode; lede?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {lede && <p className="page-lede">{lede}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export function Loading({ what = 'Loading' }: { what?: string }) {
  return (
    <p className="loading" role="status">
      <span className="spinner" aria-hidden="true" /> {what}
    </p>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  return children ? <p className="problem" role="alert">{children}</p> : null;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}

export function Hash({ h, n = 12 }: { h?: string | null; n?: number }) {
  if (!h) return <span className="hash muted">none</span>;
  return (
    <code className="hash" title={h}>
      {h.slice(0, n)}
    </code>
  );
}

/** Save a file the API answered with (Content-Disposition names it). Returns the name and size. */
export async function saveDownload(res: Response, fallback: string): Promise<{ name: string; kb: number }> {
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') ?? '';
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? fallback;
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
  return { name, kb: Math.max(1, Math.round(blob.size / 1024)) };
}

export function daysUntil(dateIso: string): number {
  const d = new Date(dateIso.length === 10 ? dateIso + 'T00:00:00Z' : dateIso);
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((d.getTime() - today) / 86_400_000);
}

export function dueLabel(dateIso: string): { text: string; tone: '' | 'soon' | 'late' } {
  const n = daysUntil(dateIso);
  if (n < 0) return { text: `${-n} day${n === -1 ? '' : 's'} overdue`, tone: 'late' };
  if (n === 0) return { text: 'today', tone: 'soon' };
  if (n <= 14) return { text: `in ${n} day${n === 1 ? '' : 's'}`, tone: 'soon' };
  return { text: `in ${n} days`, tone: '' };
}
