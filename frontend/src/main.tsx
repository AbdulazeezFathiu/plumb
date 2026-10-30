import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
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
   from another route's file) renders fresh on the client. */
const stamped = root.getAttribute('data-prerendered');
const here = location.pathname.replace(/\/+$/, '') || '/';
if (stamped && stamped === here && !location.search && root.firstElementChild) {
  hydrateRoot(root, app);
} else {
  root.textContent = '';
  createRoot(root).render(app);
}
