import { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, isPlanActive, MOCK, onApiStatus, type Me } from '../../api';
import { Bob } from '../../components/Mark';
import { SessionContext, Skeleton, Toaster } from './ui';

const NAV: { group: string; items: { to: string; label: string; end?: boolean }[] }[] = [
  {
    group: 'Record',
    items: [
      { to: '/app', label: 'Dashboard', end: true },
      { to: '/app/reviews', label: 'Marketing reviews' },
      { to: '/app/evidence', label: 'Evidence chain' },
    ],
  },
  {
    group: 'Registers',
    items: [
      { to: '/app/promoters', label: 'Promoters & ratings' },
      { to: '/app/vendors', label: 'Vendors · Reg S-P' },
      { to: '/app/calendar', label: 'Calendar' },
    ],
  },
  {
    group: 'Program',
    items: [
      { to: '/app/policies', label: 'Policies & procedures' },
      { to: '/app/annual-review', label: 'Annual review' },
      { to: '/app/crs', label: 'Form CRS deliveries' },
    ],
  },
  {
    group: 'Firm',
    items: [
      { to: '/app/export', label: 'Exam binder' },
      { to: '/app/team', label: 'Team' },
      { to: '/app/billing', label: 'Plan & billing' },
      { to: '/app/settings', label: 'Firm profile' },
      { to: '/app/security', label: 'Sign-in security' },
    ],
  },
];

export default function Shell() {
  const nav = useNavigate();
  const loc = useLocation();
  const [me, setMe] = useState<Me | null>(null);
  const [problem, setProblem] = useState('');
  const [blocked, setBlocked] = useState<string>('');
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const m = await api.me();
      setMe(m);
      if (isPlanActive(m.firm)) setBlocked('');
    } catch (e) {
      const err = e as ApiError;
      if (err.status !== 401) setProblem(err.detail);
    }
  }, []);

  useEffect(() => {
    const off401 = onApiStatus(401, () => {
      const next = encodeURIComponent(location.pathname + location.search);
      nav(`/login?next=${next}&expired=1`, { replace: true });
    });
    const off402 = onApiStatus(402, (e) => setBlocked(e.detail || 'No active plan.'));
    refresh();
    return () => {
      off401();
      off402();
    };
  }, [nav, refresh]);

  // A firm with no plan lands on the plan picker the first time it opens the app. Having seen the
  // picker once (signup and login go straight to it) counts, so "Dashboard" is not bounced back.
  useEffect(() => {
    if (loc.pathname.startsWith('/app/billing')) {
      try {
        sessionStorage.setItem('plumb-picked', '1');
      } catch {
        /* ignore */
      }
    }
  }, [loc.pathname]);
  useEffect(() => {
    if (me && !me.mfa_enrollment_required && !isPlanActive(me.firm) && loc.pathname === '/app' && !loc.search.includes('checkout=') && !sessionStorage.getItem('plumb-picked')) {
      try {
        sessionStorage.setItem('plumb-picked', '1');
      } catch {
        /* ignore */
      }
      nav('/app/billing', { replace: true });
    }
  }, [me, loc.pathname, loc.search, nav]);

  // The firm requires two-step sign-in and this user has not set it up: nothing else opens until
  // they do (the API refuses other calls with 403 meanwhile).
  useEffect(() => {
    if (me?.mfa_enrollment_required && !loc.pathname.startsWith('/app/security')) nav('/app/security', { replace: true });
  }, [me, loc.pathname, nav]);

  useEffect(() => setMenu(false), [loc.pathname]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const logout = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await api.logout();
    } catch {
      /* signed out locally either way */
    } finally {
      try {
        sessionStorage.removeItem('plumb-picked');
      } catch {
        /* ignore */
      }
      nav('/login?signed_out=1', { replace: true });
    }
  };

  if (!me) {
    return (
      <div className="app-boot">
        {problem ? (
          <div className="route-error" role="alert">
            <p>
              <b>Plumb could not load your account.</b> {problem}
            </p>
            <button className="button small" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="loading" role="status">
            <span className="spinner" aria-hidden="true" /> Opening your record
          </p>
        )}
      </div>
    );
  }

  const active = isPlanActive(me.firm);
  const viewer = me.user.role === 'viewer';
  const canWrite = active && !blocked && !viewer;
  const onBilling = loc.pathname.startsWith('/app/billing');
  const enrolling = !!me.mfa_enrollment_required;
  const confirmingCheckout = !active && loc.search.includes('checkout=success');

  return (
    <SessionContext.Provider value={{ me, refresh, canWrite }}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className={'app' + (menu ? ' menu-open' : '')}>
        <aside className="side">
          <div className="side-top">
            <Link to="/app" className="wordmark">
              <Bob />
              PLUMB
            </Link>
            <button
              className="menu-btn"
              type="button"
              aria-expanded={menu}
              aria-controls="side-nav"
              aria-label={menu ? 'Close menu' : 'Open menu'}
              onClick={() => setMenu((m) => !m)}
            >
              {menu ? 'Close' : 'Menu'}
            </button>
          </div>
          <nav id="side-nav" className="side-nav" aria-label="Plumb">
            {!enrolling && NAV.map((g) => (
              <div className="side-group" key={g.group}>
                <span className="side-label">{g.group}</span>
                {g.items.map((i) => (
                  <NavLink key={i.to} to={i.to} end={i.end}>
                    {i.label}
                  </NavLink>
                ))}
              </div>
            ))}
            <div className="side-foot">
              <span className="side-firm">{me.firm.name}</span>
              <span className="side-user">{me.user.email}</span>
              {me.user.role && me.user.role !== 'owner' && <span className="side-plan">{viewer ? 'Read only' : 'Can record'}</span>}
              <span className="side-plan">
                {me.firm.plan === 'none' ? 'No plan' : me.firm.plan === 'founding' ? 'Founding' : 'Monthly'}
                {me.firm.plan !== 'none' && me.firm.plan_status && me.firm.plan_status !== 'active' ? ` · ${me.firm.plan_status.replace('_', ' ')}` : ''}
                {MOCK ? ' · mock' : ''}
              </span>
              <button className="button link" type="button" onClick={logout} disabled={leaving}>
                {leaving ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </nav>
        </aside>

        <main className="main" id="main" tabIndex={-1}>
          {viewer && (
            <div className="banner" role="status">
              <div>
                <b>Read-only access.</b> You can see and export {me.firm.name}'s record. Changes are made by the firm.
              </div>
            </div>
          )}
          {!enrolling && !viewer && !onBilling && !confirmingCheckout && (!active || blocked) && (
            <div className="banner" role="status">
              <div>
                <b>{!active ? 'Choose a plan to start recording.' : 'Your plan is not active.'}</b>{' '}
                {me.firm.plan === 'none'
                  ? 'You can look around. Reviews, registers and the calendar open for changes once a plan is active.'
                  : 'Your records are still readable and exportable. New entries need an active plan.'}
              </div>
              <Link className="button small" to="/app/billing">
                {me.firm.plan === 'none' ? 'Choose a plan' : 'Billing'}
              </Link>
            </div>
          )}
          <div className="main-inner">
            <Suspense fallback={<Skeleton rows={5} />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      <Toaster />
    </SessionContext.Provider>
  );
}
