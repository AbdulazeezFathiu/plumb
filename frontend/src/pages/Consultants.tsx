/* /consultants: for outside compliance consultants whose clients use Plumb. Prerendered.
   Keep it true to the code: read-only seats are role "viewer" (backend/app/consultants.py), they do
   not count toward the firm's seat cap, and consultant sign-ins, downloads and removals are written
   to the firm's evidence chain. No referral fees: Plumb pays consultants nothing. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CallLink } from '../components/CallCta';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { PARTNERS_EMAIL as CONTACT_EMAIL, mailto as mailtoGeneral } from '../contact';
const mailto = (subject: string, body = '') => mailtoGeneral(subject, body, CONTACT_EMAIL);
import { CONSULTANT_POINTS } from '../consultants';
import { track } from '../track';
import '../styles/convert.css';

export default function Consultants() {
  useEffect(() => track('consultants_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">For compliance consultants</span>
          <h1>A free read-only seat in each client's record.</h1>
          <p className="lede">
            Plumb keeps the everyday compliance record for one to five person advisers. If a client of yours uses it, they can give
            you a read-only seat at no cost to them or to you. You see and export everything and change nothing, so your
            visits start with the evidence in order. Plumb does not give advice, run mock exams or sit through exams; that stays
            your work.
          </p>

          <div className="frame">
            <div className="sheet">
              <ul className="ledger">
                <li>
                  Your seat <b>free, read only</b>
                </li>
                <li>
                  Firm's five seats <b>not used</b>
                </li>
                <li>
                  Who pays Plumb <b>the client, directly</b>
                </li>
                <li>
                  Paid to consultants <b>nothing, ever</b>
                </li>
                <li>
                  Your access <b>logged for the owner</b>
                </li>
                <li>
                  Removal <b>by the owner, any time</b>
                </li>
              </ul>
            </div>
          </div>

          <h2 style={{ marginTop: 48 }}>How it works</h2>
          <div className="faq">
            {CONSULTANT_POINTS.map((f) => (
              <details key={f.q} open>
                <summary>{f.q}</summary>
                <div className="a">
                  <p>{f.a}</p>
                </div>
              </details>
            ))}
          </div>

          <h2 style={{ marginTop: 48 }}>Getting a seat</h2>
          <ol className="ledger plain">
            <li>The firm owner opens Team in Plumb, enters your email and chooses "Read only".</li>
            <li>You accept the emailed link within 14 days and set a password.</li>
            <li>You land in the firm's record. Sign-ins and downloads are logged for the owner from then on.</li>
          </ol>
          <p>
            The consultant terms are in <Link to="/terms#consultants">section 4B of the Terms</Link>. Questions from a consultant
            are welcome: write to <a href={mailto('A question from a compliance consultant')}>{CONTACT_EMAIL}</a>.
          </p>

          <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 40 }}>
            <Link className="button" to="/demo">
              See a sample record
            </Link>
            <a className="button outline" href="/sample-binder.pdf" target="_blank" rel="noopener">
              Sample exam binder
            </a>
            <CallLink where="consultants" className="button link" />
          </div>
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}
