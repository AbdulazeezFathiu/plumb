import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Scaffold, SiteHeader } from '../components/SiteChrome';

export function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · Plumb';
  }, []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader minimal />
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">404</span>
          <h1>Nothing is recorded at this address.</h1>
          <p className="lede">The link may be old, or mistyped.</p>
          <Link className="button" to="/">Go to the front page</Link>
        </div>
      </section>
    </div>
  );
}
