import { Link } from 'react-router-dom';
import { CONTACT_EMAIL } from '../contact';
import { LEGAL } from '../legal';
import { Wordmark } from './Mark';

export function Scaffold() {
  return (
    <div className="scaffold" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}

export function SiteHeader({ minimal = false }: { minimal?: boolean }) {
  return (
    <header className="site-header">
      <div className="bar">
        <Wordmark />
        <nav>
          {!minimal && (
            <>
              <Link className="hide-small" to="/product">Product</Link>
              <Link className="hide-small" to="/demo">Sample record</Link>
              <Link className="hide-small" to="/pricing">Pricing</Link>
              <Link className="hide-small" to="/guides">Guides</Link>
            </>
          )}
          <Link to="/login">Sign in</Link>
          <Link className="button small" to="/check">
            Check your site
          </Link>
        </nav>
      </div>
    </header>
  );
}

export const DISCLAIMER =
  'Plumb is a record-keeping tool. It is not legal advice and it is not a substitute for a compliance professional. The firm and its Chief Compliance Officer make every decision recorded in Plumb. Automated checks can miss things and can flag things that are fine. Plumb is not affiliated with or endorsed by the SEC, FINRA, NASAA or any state regulator.';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="foot-cols">
          <div>
            <Wordmark />
            <p className="quiet" style={{ fontSize: 13, marginTop: 14, maxWidth: '36ch' }}>
              The compliance record for the small investment adviser, kept straight, dated and checkable.
            </p>
            <p className="quiet" style={{ fontSize: 13, marginTop: 10 }}>
              Questions: <a style={{ display: 'inline', color: 'var(--ink)' }} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </p>
          </div>
          <div>
            <h2>Product</h2>
            <Link to="/product">What is in it</Link>
            <a href="/#record">The record</a>
            <Link to="/pricing">Pricing</Link>
            <Link to="/check">Free website check</Link>
            <Link to="/demo">Sample record</Link>
            <Link to="/security">Security &amp; data</Link>
            <Link to="/guides">Guides</Link>
          </div>
          <div>
            <h2>Company</h2>
            <Link to="/about">About Plumb</Link>
            <Link to="/consultants">For compliance consultants</Link>
            <Link to="/call">Book a 15-minute call</Link>
            <Link to="/vendor-review">Vendor review pack</Link>
            <Link to="/new-ria-checklist">New RIA exam checklist</Link>
            <Link to="/signup">Create an account</Link>
            <Link to="/login">Sign in</Link>
          </div>
          <div>
            <h2>Legal</h2>
            <Link to="/terms">Terms of Service</Link>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/dpa">Data Processing Addendum</Link>
            <Link to="/dpa#subprocessors">Subprocessors</Link>
          </div>
        </div>
        <p className="disclaimer">{DISCLAIMER}</p>
        <div className="colophon">
          <span>
            © 2026 {LEGAL.entity}
            {LEGAL.address ? `, ${LEGAL.address}` : ''}
          </span>
          <span>Built to hold no client account data</span>
        </div>
      </div>
    </footer>
  );
}
