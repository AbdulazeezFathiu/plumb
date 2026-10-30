/* Security and data handling: what a CCO needs for a vendor file, in plain words.
   Every statement here must stay true of the running system. Items marked OWNER in comments are
   commitments the owner has to keep (breach notice, deletion, access), not facts about code. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CONTACT_EMAIL, mailto } from '../contact';
import { track } from '../track';
import '../styles/convert.css';

const REVIEWED = '30 October 2026';

/* The vendor due-diligence questionnaire. Same words on the page and in the download. */
export const QUESTIONNAIRE: { q: string; a: string }[] = [
  {
    q: 'What does the service do?',
    a: 'Plumb is record-keeping software for small investment advisers: a marketing review log, promoters and ratings register, compliance calendar, Reg S-P vendor register, a tamper-evident evidence chain and an exam binder export. It does not give legal advice and does not make compliance decisions.',
  },
  {
    q: 'Does the service receive, store or have access to customer information (nonpublic personal information about your clients)?',
    a: 'It is designed not to. There are no fields for account numbers, Social Security numbers, holdings, balances, client lists or trading data, and Plumb does not connect to custodians, CRMs or email. The one place a person is named is the promoters register, for testimonials and endorsements the firm already publishes. Firms should not paste client information into review notes, and Plumb does not need it.',
  },
  {
    q: 'What data does it store?',
    a: 'Account email and a password hash; firm profile (name, CRD, website, fiscal year end and the calendar inputs you choose); marketing content you submit for review (text only: uploaded files are read for their text and the file itself is not kept); review decisions and notes; promoters, ratings and vendor registers; calendar items and completion notes; the evidence chain of record-changing events.',
  },
  {
    q: 'Where is it hosted, and which subprocessors are used?',
    a: 'Application: Vercel. Database: Postgres from Neon. Payments: Stripe (Plumb never sees or stores card numbers). Transactional email such as password resets: Resend. Optional AI-assisted pre-review of marketing text: Anthropic, only when that feature is switched on; under Anthropic commercial terms, API inputs are not used to train models by default.',
  },
  {
    q: 'Is data encrypted?',
    a: 'In transit: HTTPS (TLS) for every page and API call. At rest: the database is encrypted at rest by the database provider (Neon).',
  },
  {
    q: 'How are accounts protected?',
    a: 'Passwords are hashed with Argon2. Sessions use random tokens in httpOnly, SameSite cookies, and only a keyed hash of each token is stored, so a copy of the database does not yield working sessions. State-changing requests require a same-site header (CSRF protection). Sign-in, signup and the public check are rate limited.',
  },
  {
    q: 'Who at Plumb can access firm data?',
    a: 'Access to production data is limited to the person who operates Plumb, and is used only to keep the service running or when a firm asks for help.',
  },
  {
    q: 'How would you notify us of a security incident?',
    a: 'If we become aware of unauthorized access to a firm\'s data, we notify the firm\'s account owner by email as soon as possible and no later than 72 hours after becoming aware, with what we know at that point, and follow up as we learn more.',
  },
  {
    q: 'Can records be altered or back-dated?',
    a: 'Review decisions are immutable once made; a change is a new version linked to the old. Every record-changing event is appended to a per-firm hash chain (each entry carries the SHA-256 of the one before), and the exam binder export re-verifies the whole chain and prints the result.',
  },
  {
    q: 'Can we get our data out?',
    a: 'Yes, at any time and including after cancelling: one ZIP with a printable index, CSVs of every register, the review log with the content reviewed, and the evidence chain with its verification result. Reads and exports are never blocked by billing status.',
  },
  {
    q: 'What happens to data when we leave?',
    a: 'Your records stay readable and exportable after you cancel. On written request we delete your firm\'s records, after confirming you have a final export. Remember your own retention duties under Rule 204-2 (generally five years) before asking for deletion.',
  },
  {
    q: 'Do you have SOC 2 or similar certification?',
    a: 'No. Plumb is a small company and does not have a SOC 2 report or ISO 27001 certification. We would rather say so than imply otherwise. The answers on this page describe what is actually in place.',
  },
  {
    q: 'Who do we contact?',
    a: `${CONTACT_EMAIL}. Security questions and incident reports go to the same address and are answered by a person.`,
  },
];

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
                  Card numbers <b>never seen, Stripe handles payment</b>
                </li>
                <li>
                  Export <b>any time, including after cancelling</b>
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
          <p className="quiet">Reviewed {REVIEWED}. If your questionnaire asks something not covered here, send it over.</p>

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
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
