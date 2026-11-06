/* /about: who is behind Plumb. Company only, by the owner's choice: no personal names on the site.
   Honest and short: no invented staff, credentials, customers or address. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CallLink } from '../components/CallCta';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { ABOUT_TEXT, ACCOUNTABLE_LINE, LEGAL } from '../legal';
import { track } from '../track';
import '../styles/convert.css';

export default function About() {
  useEffect(() => track('about_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">About Plumb</span>
          <h1>A small company that keeps the record, not the advice.</h1>
          <p className="lede">{ABOUT_TEXT}</p>
          <p>{ACCOUNTABLE_LINE}</p>

          <div className="frame">
            <div className="sheet">
              <ul className="ledger">
                <li>
                  Company <b>{LEGAL.entity}{LEGAL.address ? `, ${LEGAL.address}` : ''}</b>
                </li>
                <li>
                  Email <b><a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a></b>
                </li>
                <li>
                  Launched <b>October 2026</b>
                </li>
                <li>
                  Built for <b>1 to 5 person SEC and state registered advisers</b>
                </li>
              </ul>
            </div>
          </div>
          {LEGAL.entityNote && <p className="quiet">{LEGAL.entityNote}</p>}

          <h2 style={{ marginTop: 48 }}>What that means for you</h2>
          <ul className="ledger plain">
            <li>Questions, refunds and anything about your account are answered by a person, usually within one business day.</li>
            <li>Plumb is new, and we would rather say so: no long customer list, no SOC 2 report yet. What is in place is set out plainly on the <Link to="/security">security page</Link> and in the <Link to="/vendor-review">vendor review pack</Link>.</li>
            <li>Your records should not depend on us alone: export everything at any time and keep the exports in your own files, and the <Link to="/dpa#continuity">DPA</Link> says what happens if Plumb ever shuts down.</li>
          </ul>

          <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 40 }}>
            <CallLink where="about" className="button" />
            <Link className="button outline" to="/check">
              Check your website free
            </Link>
          </div>
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}
