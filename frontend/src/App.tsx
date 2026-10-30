import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import Landing from './pages/Landing';
import Check from './pages/Check';
import Report from './pages/Report';
import PricingPage from './pages/Pricing';
import Security from './pages/Security';
import Demo from './pages/Demo';
import { Forgot, Login, Reset, Signup } from './pages/Auth';
import Shell from './pages/app/Shell';
import Dashboard from './pages/app/Dashboard';
import { NewReview, ReviewDetail, ReviewList } from './pages/app/Reviews';
import { Promoters, Vendors } from './pages/app/Registers';
import { Billing, Calendar, Evidence, ExportPage, Settings } from './pages/app/Firm';
import { GuidePage, GuidesIndex } from './pages/Guides';
import { NotFound } from './pages/NotFound';
import { headFor } from './seo';

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Plumb · the compliance record for small advisers'],
  [/^\/check/, 'Free website check · Plumb'],
  [/^\/r\//, 'Website check report · Plumb'],
  [/^\/pricing/, 'Pricing · Plumb'],
  [/^\/security/, 'Security and data handling · Plumb'],
  [/^\/demo/, 'Sample record · Plumb'],
  [/^\/guides/, 'Guides · Plumb'],
  [/^\/signup/, 'Create an account · Plumb'],
  [/^\/login/, 'Sign in · Plumb'],
  [/^\/(forgot|reset)/, 'Reset password · Plumb'],
  [/^\/app\/reviews/, 'Marketing reviews · Plumb'],
  [/^\/app\/promoters/, 'Promoters & ratings · Plumb'],
  [/^\/app\/vendors/, 'Vendors · Plumb'],
  [/^\/app\/calendar/, 'Calendar · Plumb'],
  [/^\/app\/evidence/, 'Evidence chain · Plumb'],
  [/^\/app\/export/, 'Exam binder · Plumb'],
  [/^\/app\/billing/, 'Plan & billing · Plumb'],
  [/^\/app\/settings/, 'Firm profile · Plumb'],
  [/^\/app/, 'Dashboard · Plumb'],
];

function PageEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const pub = headFor(pathname);
    document.title = pub.noindex ? (TITLES.find(([re]) => re.test(pathname))?.[1] ?? 'Plumb') : pub.title;
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

/* The routes without a router, so the browser (BrowserRouter, below) and the
   build-time prerender (entry-server.tsx, StaticRouter) render the same tree. */
export function AppRoutes() {
  return (
    <>
      <PageEffects />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/check" element={<Check />} />
        <Route path="/r/:id" element={<Report />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/security" element={<Security />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="/guides" element={<GuidesIndex />} />
        <Route path="/guides/:slug" element={<GuidePage />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<Reset />} />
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
          <Route path="*" element={<p className="muted">No such page in the app.</p>} />
        </Route>
        <Route path="/choose-plan" element={<Shell />}>
          <Route index element={<Billing />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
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
