import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App, { preloadFor } from './App';
import './styles/base.css';
import './styles/site.css';
import './styles/app.css';

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

/* Public pages arrive prerendered (scripts/prerender.mjs stamps the route on
   #root). Hydrate when the HTML was rendered for exactly this URL; anything
   else (app routes, a query string that changes initial state, a page served
   from another route's file) renders fresh on the client. Either way, the
   page's own chunk is loaded first so the first render never shows a
   loading placeholder over content that is already on screen. */
const stamped = root.getAttribute('data-prerendered');
const here = location.pathname.replace(/\/+$/, '') || '/';
preloadFor(location.pathname).then(() => {
  if (stamped && stamped === here && !location.search && root.firstElementChild) {
    hydrateRoot(root, app);
  } else {
    // No manual clear: React empties the container itself when it commits the first render, so
    // the prerendered page stays on screen until the client render replaces it (no blank frame,
    // e.g. /check?mode=text, which arrives already showing the paste form).
    createRoot(root).render(app);
  }
});
