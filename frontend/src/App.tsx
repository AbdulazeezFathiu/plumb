import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { ChunkBoundary, chunkLoadedOk, lazyRoute, prefetch, type LazyRoute } from './lazyRoute';
import { NotFound } from './pages/NotFound';
import { warmApi } from './warm';

/* Every page is its own chunk: the public site never downloads the app, and the
   app never downloads the guides. See lazyRoute.tsx for how prerendered pages
   still hydrate without a loading flash. */
const Landing = lazyRoute(() => import('./pages/Landing'), 'default');
const Check = lazyRoute(() => import('./pages/Check'), 'default');
const Report = lazyRoute(() => import('./pages/Report'), 'default');
const PricingPage = lazyRoute(() => import('./pages/Pricing'), 'default');
const Product = lazyRoute(() => import('./pages/Product'), 'default');
const Security = lazyRoute(() => import('./pages/Security'), 'default');
const Demo = lazyRoute(() => import('./pages/Demo'), 'default');
const About = lazyRoute(() => import('./pages/About'), 'default');
const Consultants = lazyRoute(() => import('./pages/Consultants'), 'default');
const Terms = lazyRoute(() => import('./pages/Legal'), 'Terms');
const Privacy = lazyRoute(() => import('./pages/Legal'), 'Privacy');
const Dpa = lazyRoute(() => import('./pages/Legal'), 'Dpa');
const VendorReview = lazyRoute(() => import('./pages/VendorReview'), 'default');
const CallRequest = lazyRoute(() => import('./pages/CallRequest'), 'default');
const NewRiaChecklist = lazyRoute(() => import('./pages/NewRiaChecklist'), 'default');
const SocialCheck = lazyRoute(() => import('./pages/SocialCheck'), 'default');
const GuidesIndex = lazyRoute(() => import('./pages/Guides'), 'GuidesIndex');
const GuidePage = lazyRoute(() => import('./pages/Guides'), 'GuidePage');
const Signup = lazyRoute(() => import('./pages/Auth'), 'Signup');
const Login = lazyRoute(() => import('./pages/Auth'), 'Login');
const Forgot = lazyRoute(() => import('./pages/Auth'), 'Forgot');
const Reset = lazyRoute(() => import('./pages/Auth'), 'Reset');
const InvitePage = lazyRoute(() => import('./pages/Auth'), 'Invite');
const Shell = lazyRoute(() => import('./pages/app/Shell'), 'default');
const Dashboard = lazyRoute(() => import('./pages/app/Dashboard'), 'default');
const ReviewList = lazyRoute(() => import('./pages/app/Reviews'), 'ReviewList');
const NewReview = lazyRoute(() => import('./pages/app/Reviews'), 'NewReview');
const ReviewDetail = lazyRoute(() => import('./pages/app/Reviews'), 'ReviewDetail');
const Promoters = lazyRoute(() => import('./pages/app/Registers'), 'Promoters');
const Vendors = lazyRoute(() => import('./pages/app/Registers'), 'Vendors');
const Calendar = lazyRoute(() => import('./pages/app/Firm'), 'Calendar');
const Evidence = lazyRoute(() => import('./pages/app/Firm'), 'Evidence');
const ExportPage = lazyRoute(() => import('./pages/app/Firm'), 'ExportPage');
const Billing = lazyRoute(() => import('./pages/app/Firm'), 'Billing');
const Settings = lazyRoute(() => import('./pages/app/Firm'), 'Settings');
const Policies = lazyRoute(() => import('./pages/app/Program'), 'Policies');
const AnnualReviews = lazyRoute(() => import('./pages/app/Program'), 'AnnualReviews');
const AnnualReviewDetail = lazyRoute(() => import('./pages/app/Program'), 'AnnualReviewDetail');
const CrsLog = lazyRoute(() => import('./pages/app/Program'), 'CrsLog');
const TeamPage = lazyRoute(() => import('./pages/app/Program'), 'TeamPage');
const SecurityPage = lazyRoute(() => import('./pages/app/Security'), 'default');
const Unsubscribe = lazyRoute(() => import('./pages/Unsubscribe'), 'default');

const APP_PAGES: LazyRoute[] = [Dashboard, ReviewList, Promoters, Calendar, Billing];
const PUBLIC_NEXT: LazyRoute[] = [Check, PricingPage, Signup];

/** Which chunks the page at `pathname` needs before its first render. */
function routesFor(pathname: string): LazyRoute[] {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/') return [Landing];
  if (p === '/check') return [Check];
  if (p.startsWith('/r/')) return [Report];
  if (p === '/pricing') return [PricingPage];
  if (p === '/product') return [Product];
  if (p === '/security') return [Security];
  if (p === '/demo') return [Demo];
  if (p === '/about') return [About];
  if (p === '/consultants') return [Consultants];
  if (p === '/terms') return [Terms];
  if (p === '/privacy') return [Privacy];
  if (p === '/dpa') return [Dpa];
  if (p === '/vendor-review') return [VendorReview];
  if (p === '/call') return [CallRequest];
  if (p === '/new-ria-checklist') return [NewRiaChecklist];
  if (p === '/linkedin-post-compliance-check') return [SocialCheck];
  if (p === '/guides') return [GuidesIndex];
  if (p.startsWith('/guides/')) return [GuidePage];
  if (p === '/signup' || p === '/login' || p === '/forgot' || p === '/reset' || p === '/invite') return [Signup];
  if (p === '/fingerprint/unsubscribe') return [Unsubscribe];
  if (p === '/choose-plan') return [Shell, Billing];
  if (p.startsWith('/app/security')) return [Shell, SecurityPage];
  if (p === '/app') return [Shell, Dashboard];
  if (p.startsWith('/app/reviews')) return [Shell, ReviewList];
  if (p.startsWith('/app/promoters') || p.startsWith('/app/vendors')) return [Shell, Promoters];
  if (/^\/app\/(policies|annual-review|crs|team)/.test(p)) return [Shell, Policies];
  if (p.startsWith('/app/')) return [Shell, Calendar];
  return [];
}

export function preloadFor(pathname: string): Promise<unknown> {
  return Promise.all(routesFor(pathname).map((r) => r.preload())).catch(() => undefined);
}

/** Build-time prerender: every chunk loaded, so renderToString never suspends. */
export function preloadAll(): Promise<unknown> {
  return Promise.all(
    [Landing, Check, Report, PricingPage, Product, Security, Demo, About, Consultants, Terms, Privacy, Dpa, VendorReview, CallRequest, NewRiaChecklist, SocialCheck, GuidesIndex, GuidePage, Signup, Shell, Dashboard, ReviewList, Promoters, Calendar].map((r) =>
      r.preload(),
    ),
  );
}

/* Titles for pages that are not in seo.ts (the app, sign-in, reports). Public
   pages take theirs from seo.ts, loaded on demand so the app never pays for it. */
const TITLES: [RegExp, string][] = [
  [/^\/r\//, 'Website check report · Plumb'],
  [/^\/signup/, 'Create an account · Plumb'],
  [/^\/login/, 'Sign in · Plumb'],
  [/^\/forgot/, 'Forgot password · Plumb'],
  [/^\/reset/, 'Choose a new password · Plumb'],
  [/^\/invite/, 'Accept invitation · Plumb'],
  [/^\/app\/policies/, 'Policies & procedures · Plumb'],
  [/^\/app\/annual-review/, 'Annual review · Plumb'],
  [/^\/app\/crs/, 'Form CRS deliveries · Plumb'],
  [/^\/app\/team/, 'Team · Plumb'],
  [/^\/app\/security/, 'Sign-in security · Plumb'],
  [/^\/fingerprint\/unsubscribe/, 'Daily fingerprint email · Plumb'],
  [/^\/app\/reviews\/new/, 'New marketing review · Plumb'],
  [/^\/app\/reviews\/./, 'Marketing review · Plumb'],
  [/^\/app\/reviews/, 'Marketing reviews · Plumb'],
  [/^\/app\/promoters/, 'Promoters & ratings · Plumb'],
  [/^\/app\/vendors/, 'Vendors · Plumb'],
  [/^\/app\/calendar/, 'Calendar · Plumb'],
  [/^\/app\/evidence/, 'Evidence chain · Plumb'],
  [/^\/app\/export/, 'Exam binder · Plumb'],
  [/^\/(app\/billing|app\/choose-plan|choose-plan)/, 'Plan & billing · Plumb'],
  [/^\/app\/settings/, 'Firm profile · Plumb'],
  [/^\/app/, 'Dashboard · Plumb'],
];

// Keyed by history entry and path: every full page load starts with the key "default".
const scrollKey = (key: string, path: string) => `plumb-scroll:${key}:${path}`;

function PageEffects() {
  const { pathname, hash, key } = useLocation();
  const navType = useNavigationType();
  const first = useRef(true);

  // Remember where each history entry was scrolled to, so Back returns there.
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const save = () => {
      try {
        sessionStorage.setItem(scrollKey(key, pathname), String(Math.round(window.scrollY)));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('pagehide', save);
    return () => {
      save();
      window.removeEventListener('pagehide', save);
    };
  }, [key, pathname]);

  useEffect(() => {
    const own = TITLES.find(([re]) => re.test(pathname))?.[1];
    if (own) document.title = own;
    else if (!first.current) {
      import('./seo').then(({ headFor }) => {
        if (location.pathname === pathname) document.title = headFor(pathname).title;
      });
    }
  }, [pathname]);

  useLayoutEffect(() => {
    const wasFirst = first.current;
    first.current = false;
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView();
        return;
      }
    }
    if (navType === 'POP') {
      let y = 0;
      try {
        y = Number(sessionStorage.getItem(scrollKey(key, pathname)) || 0);
      } catch {
        /* ignore */
      }
      if (y > 0) {
        // The page may still be loading its data: keep trying for a moment as it grows.
        let tries = 0;
        let t: ReturnType<typeof setTimeout>;
        const attempt = () => {
          window.scrollTo(0, y);
          if (Math.abs(window.scrollY - y) > 2 && ++tries < 20) t = setTimeout(attempt, 100);
        };
        attempt();
        return () => clearTimeout(t);
      }
      if (wasFirst) return; // a fresh load: let the browser keep its own position
    }
    window.scrollTo(0, 0);
  }, [pathname, hash, key, navType]);

  useEffect(() => {
    chunkLoadedOk();
    prefetch(pathname.startsWith('/app') || pathname === '/choose-plan' ? APP_PAGES : PUBLIC_NEXT);
    warmApi();
  }, [pathname]);

  return null;
}

/** Shown only if a page chunk takes longer than a moment (slow network). */
export function RouteFallback() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 250);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="route-loading" aria-busy="true" aria-live="polite">
      {show && (
        <>
          <span className="spinner" /> Loading
        </>
      )}
    </div>
  );
}

/* The routes without a router, so the browser (BrowserRouter, below) and the
   build-time prerender (entry-server.tsx, StaticRouter) render the same tree. */
export function AppRoutes() {
  return (
    <>
      <PageEffects />
      <ChunkBoundary>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/check" element={<Check />} />
            <Route path="/r/:id" element={<Report />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/product" element={<Product />} />
            <Route path="/security" element={<Security />} />
            <Route path="/demo" element={<Demo />} />
            <Route path="/about" element={<About />} />
            <Route path="/consultants" element={<Consultants />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/dpa" element={<Dpa />} />
            <Route path="/vendor-review" element={<VendorReview />} />
            <Route path="/call" element={<CallRequest />} />
            <Route path="/new-ria-checklist" element={<NewRiaChecklist />} />
            <Route path="/linkedin-post-compliance-check" element={<SocialCheck />} />
            <Route path="/guides" element={<GuidesIndex />} />
            <Route path="/guides/:slug" element={<GuidePage />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot" element={<Forgot />} />
            <Route path="/reset" element={<Reset />} />
            <Route path="/invite" element={<InvitePage />} />
            <Route path="/fingerprint/unsubscribe" element={<Unsubscribe />} />
            <Route path="/app" element={<Shell />}>
              <Route index element={<Dashboard />} />
              <Route path="reviews" element={<ReviewList />} />
              <Route path="reviews/new" element={<NewReview />} />
              <Route path="reviews/:id" element={<ReviewDetail />} />
              <Route path="promoters" element={<Promoters />} />
              <Route path="vendors" element={<Vendors />} />
              <Route path="calendar" element={<Calendar />} />
              <Route path="evidence" element={<Evidence />} />
              <Route path="export" element={<ExportPage />} />
              <Route path="billing" element={<Billing />} />
              <Route path="choose-plan" element={<Billing />} />
              <Route path="settings" element={<Settings />} />
              <Route path="policies" element={<Policies />} />
              <Route path="annual-review" element={<AnnualReviews />} />
              <Route path="annual-review/:id" element={<AnnualReviewDetail />} />
              <Route path="crs" element={<CrsLog />} />
              <Route path="team" element={<TeamPage />} />
              <Route path="security" element={<SecurityPage />} />
              <Route path="*" element={<p className="muted">No such page in the app.</p>} />
            </Route>
            <Route path="/choose-plan" element={<Shell />}>
              <Route index element={<Billing />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ChunkBoundary>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
