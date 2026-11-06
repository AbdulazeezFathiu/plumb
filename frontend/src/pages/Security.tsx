/* Security and data handling: what a CCO needs for a vendor file, in plain words.
   Every statement here must stay true of the running system. Items marked OWNER in comments are
   commitments the owner has to keep (breach notice, deletion, access), not facts about code. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CallCta } from '../components/CallCta';
import { SUPPORT_EMAIL as CONTACT_EMAIL, mailto as mailtoGeneral } from '../contact';
const mailto = (subject: string, body = '') => mailtoGeneral(subject, body, CONTACT_EMAIL);
import { track } from '../track';
import '../styles/convert.css';
import { QUESTIONNAIRE } from '../securityFaq';

const REVIEWED = '6 November 2026';


function questionnaireText(): string {
  const lines = [
    'Plumb: vendor due-diligence answers (Regulation S-P service provider oversight)',
    `Reviewed: ${REVIEWED}. Source: https://plumbcompliance.com/security`,
    `Contact: ${CONTACT_EMAIL}`,
    '',
  ];
  QUESTIONNAIRE.forEach((x, i) => lines.push(`${i + 1}. ${x.q}`, x.a, ''));
  lines.push('These answers describe the service as of the review date. Plumb is a record-keeping tool, not legal advice.');
  return lines.join('\n');
}

function download() {
  track('vq_download', {});
  const blob = new Blob([questionnaireText()], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'plumb-vendor-due-diligence.txt';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function Security() {
  useEffect(() => track('security_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">Security and data handling</span>
          <h1>What Plumb holds, where, and how you leave.</h1>
          <p className="lede">
            Under amended Regulation S-P you oversee the service providers that touch your customers' information. Plumb is
            built to stay out of that information, and this page gives you what you need for your vendor file either way.
          </p>

          <div className="frame">
            <div className="sheet">
              <ul className="ledger">
                <li>
                  Client account data <b>none, by design</b>
                </li>
                <li>
                  Encryption <b>TLS in transit · at rest by the database provider</b>
                </li>
                <li>
                  Two-step sign-in <b>authenticator app, owners can require it</b>
                </li>
                <li>
                  AI processing <b>off by default, owner turns it on</b>
                </li>
                <li>
                  Backups <b>nightly, encrypted, 30 days, separate provider</b>
                </li>
                <li>
                  Daily fingerprint <b>emailed to the owner when the record changes</b>
                </li>
                <li>
                  Card numbers <b>never seen, Stripe handles payment</b>
                </li>
                <li>
                  Export <b>any time, including after canceling</b>
                </li>
                <li>
                  Breach notice <b>within 72 hours of becoming aware</b>
                </li>
                <li>
                  Certifications <b>none yet, no SOC 2 report</b>
                </li>
              </ul>
            </div>
          </div>

          <div className="vq-head" id="questionnaire">
            <div>
              <span className="eyebrow">Vendor due-diligence answers</span>
              <h2>The questionnaire, answered.</h2>
            </div>
            <div className="actions" style={{ justifyContent: 'flex-start' }}>
              <button className="button" type="button" onClick={download}>
                Download as a text file
              </button>
              <button className="button outline" type="button" onClick={() => window.print()}>
                Print
              </button>
            </div>
          </div>
          <p className="quiet">
            Reviewed {REVIEWED}. If your questionnaire asks something not covered here, send it over. The fuller, printable{' '}
            <Link to="/vendor-review">vendor due-diligence pack</Link> covers subprocessors, backups and continuity too, and the{' '}
            <Link to="/dpa">Data Processing Addendum</Link> makes the commitments contractual.
          </p>

          <dl className="vq">
            {QUESTIONNAIRE.map((x) => (
              <div key={x.q}>
                <dt>{x.q}</dt>
                <dd>{x.a}</dd>
              </div>
            ))}
          </dl>

          <p className="trust-ask">
            Questions, or your own questionnaire to fill in?{' '}
            <a href={mailto('Vendor due-diligence questionnaire')} onClick={() => track('contact_click', { where: 'security' })}>
              Write to {CONTACT_EMAIL}
            </a>
            . Or see <Link to="/demo">a sample record</Link> to know exactly what kind of data goes in.
          </p>
          <CallCta where="security" text="Rather go through it on a call?" />
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}
