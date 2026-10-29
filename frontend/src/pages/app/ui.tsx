/* Small pieces shared by the app pages. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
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

/** Load something once (and again on reload()). */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await run());
      setError('');
    } catch (e) {
      const err = e as ApiError;
      if (err.status !== 401) setError(err.detail || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }, [run]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, setData, error, loading, reload };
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
    <p className="loading">
      <span className="spinner" /> {what}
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
