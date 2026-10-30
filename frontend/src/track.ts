/* First-party, privacy-respecting funnel events (docs/FUNNEL.md).

   No cookies and no third-party scripts. Each browser tab gets a random visit id in
   sessionStorage (gone when the tab closes); a campaign tag from ?src= or ?utm_source= is kept
   for the same tab. Do Not Track and Global Privacy Control turn tracking off entirely. Only the
   path is sent, never the query string, and never anything typed into a form. */
import { MOCK } from './api';

type Props = Record<string, string | number | boolean | null | undefined>;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function optedOut(): boolean {
  if (typeof navigator === 'undefined') return true;
  const n = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === '1' || n.msDoNotTrack === '1';
}

function visitId(): string | null {
  const s = storage();
  try {
    let v = s?.getItem('plumb_visit') ?? null;
    if (!v) {
      v = 'v_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
      s?.setItem('plumb_visit', v);
    }
    return v;
  } catch {
    return null;
  }
}

/** Campaign tag for this tab: first ?src / ?utm_source seen wins, e.g. "email.t2" or "audit". */
export function campaign(): string | null {
  if (typeof window === 'undefined') return null;
  const s = storage();
  try {
    const q = new URLSearchParams(window.location.search);
    const src = q.get('src') || q.get('utm_source');
    if (src) {
      const t = q.get('t') || q.get('utm_content');
      const tag = (t ? `${src}.t${t}` : src).slice(0, 60);
      if (!s?.getItem('plumb_src')) s?.setItem('plumb_src', tag);
      return s?.getItem('plumb_src') ?? tag;
    }
    return s?.getItem('plumb_src') ?? null;
  } catch {
    return null;
  }
}

const sent = new Set<string>();

/** Send one event. `once` de-duplicates within the page load (StrictMode double effects, re-renders). */
export function track(name: string, props: Props = {}, once = false): void {
  if (MOCK || typeof window === 'undefined' || optedOut()) return;
  const key = name + JSON.stringify(props);
  if (once) {
    if (sent.has(key)) return;
    sent.add(key);
  }
  const body = JSON.stringify({
    name,
    visit: visitId(),
    path: window.location.pathname,
    ref: document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : null,
    src: campaign(),
    props: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined && v !== null)),
  });
  try {
    void fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'plumb' },
      body,
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => {});
  } catch {
    /* analytics never breaks the page */
  }
}
