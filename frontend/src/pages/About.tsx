/* /about: who is behind Plumb. Honest and short: no invented credentials, customers or address. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CallLink } from '../components/CallCta';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { FOUNDER_STORY, LEGAL } from '../legal';
import { track } from '../track';
import '../styles/convert.css';

export default function About() {
  useEffect(() => track('about_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">About Plumb</span>
          <h1>Built by {LEGAL.founder}, founder.</h1>
          <p className="lede">{FOUNDER_STORY}</p>

          <div className="frame">
            <div className="sheet">
              <ul className="ledger">
                <li>
                  Founder <b>{LEGAL.founder}</b>
                </li>
                <li>
                  Email <b><a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a></b>
                </li>
                <li>
                  Company <b>{LEGAL.entity}{LEGAL.address ? `, ${LEGAL.address}` : ''}</b>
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
            <li>You deal with the person who built the product. Questions, refunds and anything about your account are answered by a person.</li>
            <li>Plumb is new, and we would rather say so: no long customer list, no SOC 2 report yet. What is in place is set out plainly on the <Link to="/security">security page</Link> and in the <Link to="/vendor-review">vendor review pack</Link>.</li>
            <li>Your records never depend on us: export everything at any time, and the <Link to="/dpa#continuity">DPA</Link> says what happens if Plumb ever shuts down.</li>
          </ul>

          <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 40 }}>
            <CallLink where="about" className="button" />
            <Link className="button outline" to="/check">
              Check your website free
            </Link>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
