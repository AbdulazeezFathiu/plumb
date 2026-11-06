/* /terms, /privacy and /dpa. Prerendered static pages; the contracting party, address and
   governing law come from legal.ts so they change in one place at incorporation. Written to be
   read by a CCO who reads contracts for a living: plain words, no surprises. */
import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { LEGAL, SUBPROCESSORS } from '../legal';
import { AFTER_CLOSE, BINDER_COMPLETE_DEFINITION, BINDER_GUARANTEE, BINDER_REFUND, BINDER_SCOPE, UPGRADE_PATH } from '../offer';
import { track } from '../track';
import '../styles/convert.css';

function LegalPage({ eyebrow, title, intro, slug, children }: { eyebrow: string; title: string; intro: ReactNode; slug: string; children: ReactNode }) {
  useEffect(() => track('legal_view', { where: slug }, true), [slug]);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <article className="marked guide legal">
        <div className="wrap narrow">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Plumb</Link> / <span>Legal</span>
          </nav>
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p className="guide-dates">
            Effective <time dateTime={LEGAL.effective}>{LEGAL.effectiveLong}</time> · {LEGAL.entity}
            {LEGAL.address ? `, ${LEGAL.address}` : ''} · <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
          </p>
          <div className="answer">
            <span className="eyebrow">In short</span>
            <p>{intro}</p>
          </div>
          {LEGAL.entityNote && <p className="quiet legal-entity">{LEGAL.entityNote}</p>}
          <div className="prose">{children}</div>
          <p className="src" style={{ marginTop: 40 }}>
            Related: <Link to="/terms">Terms of Service</Link> · <Link to="/privacy">Privacy Policy</Link> ·{' '}
            <Link to="/dpa">Data Processing Addendum</Link> · <Link to="/vendor-review">Vendor review pack</Link> ·{' '}
            <Link to="/security">Security</Link>
          </p>
        </div>
      </article>
      </main>
      <SiteFooter />
    </div>
  );
}

const mail = <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>;

/* ------------------------------------------------------------------ terms */

export function Terms() {
  return (
    <LegalPage
      slug="terms"
      eyebrow="Terms of Service"
      title="Terms of Service"
      intro={
        <>
          Plumb is record-keeping software. It flags possible issues; your Chief Compliance Officer decides. It is not legal
          advice. You pay at signup, you can have a full refund within 30 days, you can cancel any time, and your records stay
          yours and exportable.
        </>
      }
    >
      <h2>1. Who these terms are between</h2>
      <p>
        These terms are an agreement between {LEGAL.entity} ("Plumb", "we", "us") and the investment adviser firm that creates an
        account ("you", "the firm"). The person who signs up confirms they are authorized to accept these terms for the firm. By
        creating an account or paying, the firm accepts these terms, the <Link to="/privacy">Privacy Policy</Link> and the{' '}
        <Link to="/dpa">Data Processing Addendum</Link>, which forms part of these terms.
      </p>

      <h2>2. What Plumb is, and what it is not</h2>
      <p>
        Plumb is software for keeping a firm's compliance records: a marketing review log, an evidence chain, registers of
        promoters, ratings and service providers, a compliance calendar and an exam binder export. Its automated checks point to
        rules and say what is commonly missing.
      </p>
      <ul>
        <li>
          <b>Not legal advice.</b> Nothing in Plumb, its checks, its reports, its guides or our emails is legal, compliance,
          regulatory or investment advice. We are not a law firm or a compliance consultant, and no adviser, attorney or
          fiduciary relationship is created.
        </li>
        <li>
          <b>Your CCO decides.</b> Plumb flags possible issues. Every decision recorded in Plumb, including approving or rejecting
          a piece of marketing, is made by a person at your firm. Plumb never approves anything on its own, and a human approval
          is required before any review is marked approved.
        </li>
        <li>
          <b>Checks are incomplete.</b> Automated checks, including the optional AI pre-review, can miss problems and can flag
          things that are fine. A report with no findings does not mean your marketing or your firm is compliant.
        </li>
        <li>
          <b>No outcome is promised.</b> Using Plumb does not ensure compliance with any law or rule and does not ensure any
          examination result.
        </li>
        <li>
          Plumb is not affiliated with or endorsed by the SEC, FINRA, NASAA or any state regulator.
        </li>
      </ul>

      <h2>3. Your account</h2>
      <p>
        Keep your password private and tell us at once at {mail} if you think someone else has used your account. You are
        responsible for what happens in your account and for the accuracy of what you record in it. Plumb is designed not to
        hold your clients' nonpublic personal information: do not enter client account numbers, Social Security numbers,
        holdings or similar data.
      </p>

      <h2>4. Plans, payment and renewal</h2>
      <ul>
        <li>
          Plans are billed in advance by card through Stripe: monthly, or yearly (the Founding plan). Prices are shown on the{' '}
          <Link to="/pricing">pricing page</Link> in US dollars and exclude any taxes that apply.
        </li>
        <li>
          Plans renew automatically at the end of each period until canceled. You can cancel any time from the billing page in
          the app or by writing to {mail}. Canceling stops the next renewal; the plan stays active to the end of the period
          already paid for.
        </li>
        <li>
          The Founding price is locked for as long as the subscription stays active without a break. If it lapses, a later
          subscription is at the price then current.
        </li>
        <li>
          If we change a price, we tell you at least 30 days before it applies to your next renewal.
        </li>
      </ul>

      <h2 id="founding">4A. Founding Firm terms</h2>
      <p>
        These apply to firms on the Founding plan, open to the first 20 firms until 30 November 2026. {UPGRADE_PATH} On
        upgrade, Stripe charges the Founding price less a credit for the unused part of the current month, and the 14-day
        binder guarantee applies from that day. {AFTER_CLOSE}
      </p>
      <ul>
        <li>
          <b>Price lock.</b> The Founding price ($1,990 a year) stays the same for as long as the subscription stays active
          without a break, as in section 4. The list price for the same service paid monthly is $2,988 a year.
        </li>
        <li>
          <b>Setup in week one.</b> Payment is online at checkout; no call is needed first. Within one business day of payment
          we email the firm to schedule its setup call. With the material the
          firm sends, Plumb logs the firm's website and up to 25 social posts or advertisements as review records for the
          firm's CCO to decide, drafts the policies and procedures manual from the firm's questionnaire answers for the CCO
          to edit and adopt, and loads the firm's compliance calendar and vendor list. Every compliance decision remains the
          firm's.
        </li>
        <li>
          <b>{BINDER_GUARANTEE}.</b> {BINDER_COMPLETE_DEFINITION} {BINDER_REFUND}
          <ul>
            <li>
              Not included: categories the index marks "Keep with your records" (for example client files, trading records,
              email archives and financial records), the annual review and Form CRS delivery log (which depend on the firm's
              own schedule and clients), and whether the CCO adopts the manual or approves any review.
            </li>
            <li>
              The 14 days pause while we are waiting on the firm for materials or answers we have asked for in writing.
            </li>
            <li>{BINDER_SCOPE} Those depend on the firm's own practices.</li>
            <li>It applies once per firm, and a refund under it ends the subscription, as in section 5.</li>
          </ul>
        </li>
        <li>
          <b>Referral months.</b> When a firm that a Founding firm refers starts a paid subscription and tells us who referred
          it, we add 3 months to both subscriptions at no charge. For now this is arranged by email to {mail}.
        </li>
        <li>
          <b>Optional.</b> A Founding firm may agree to a 20-minute feedback call and to being named as a founding firm. Both
          are opt-in, never a condition of the plan, and can be withdrawn by email.
        </li>
      </ul>

      <h2 id="consultants">4B. Consultant seats</h2>
      <p>
        These apply to an outside compliance consultant, auditor or similar adviser (a "consultant") whom a firm invites to a
        read-only seat, and to the firm that invites them. See also <Link to="/consultants">the consultants page</Link>.
      </p>
      <ul>
        <li>
          <b>Free, and outside the firm's seats.</b> A read-only seat costs the firm and the consultant nothing and does not
          count toward the firm's five seats that can record. The consultant can see and export the firm's record and cannot
          change it.
        </li>
        <li>
          <b>The client pays Plumb directly.</b> The firm's subscription is between the firm and Plumb. Plumb never bills a
          consultant and never takes payment through one.
        </li>
        <li>
          <b>No compensation to consultants.</b> Plumb pays no referral fee, commission, discount, credit or other compensation,
          in cash or in kind, to a consultant for recommending Plumb or for a client's subscription, so the consultant's advice
          stays independent. The referral months in section 4A are for subscribing firms only.
        </li>
        <li>
          <b>Confidentiality.</b> The firm's records remain the firm's data under these terms and the DPA. A consultant may
          use what they see only for their work for that firm, must keep it confidential, and must not use the seat for any
          other firm or purpose. Each login belongs to one firm.
        </li>
        <li>
          <b>Access is logged.</b> When a consultant joins, signs in, downloads the binder or an export, or has access
          removed, an entry is written to the firm's evidence chain, where the firm's owner can see it.
        </li>
        <li>
          <b>Revocation.</b> The firm's owner can remove a consultant's access at any time from the Team page, with or without
          an active plan. Removal ends the consultant's sessions at once and is logged. Access also ends if the consultant
          asks, by writing to {mail}.
        </li>
        <li>
          <b>The consultant's own work.</b> The firm's annual review record in Plumb is an input to a consultant's own review,
          not a substitute for it. Plumb gives no advice to the firm or the consultant, and the consultant's conclusions are
          their own.
        </li>
      </ul>

      <h2>5. 30-day money-back guarantee and refunds</h2>
      <ul>
        <li>
          <b>30 days, full refund.</b> If you ask within 30 days of your first payment, we refund that payment in full to the
          card you paid with. Write to {mail}; there is no form. This applies to both plans, once per firm. Founding firms
          also have the binder guarantee in section 4A.
        </li>
        <li>
          <b>Upgrade charge.</b> If you upgrade from monthly to Founding (section 4A), the 30-day money-back guarantee also
          covers the upgrade charge: if you ask within 30 days of upgrading, we refund that charge in full to the card you
          paid with.
        </li>
        <li>
          After the first 30 days, payments are not refundable and periods are not prorated, except where the law requires
          otherwise or where these terms or the DPA say so (for example, section 4A, or if we shut the service down, section 11).
        </li>
        <li>
          A refund ends the subscription. Your records stay readable and exportable afterwards, as in section 7.
        </li>
        <li>
          Refunds usually reach the card within 5 to 10 business days, depending on the card issuer.
        </li>
      </ul>

      <h2>6. Your data</h2>
      <p>
        Your records belong to the firm. You give us permission to store, process and display them only to provide the service
        to you, as described in the <Link to="/dpa">Data Processing Addendum</Link>. We do not sell your data, we do not use it
        to advertise, and we do not use your content to train AI models.
      </p>

      <h2>7. Export, cancellation and records afterwards</h2>
      <p>
        You can export all of your records at any time as one indexed archive (a printable index, CSV files for every register,
        the review log with the content reviewed, and the evidence chain with its verification result). Reads and exports are
        never blocked because of billing status, including after you cancel. How long we keep records after cancellation, how
        we delete them and how we produce them on request are set out in the <Link to="/dpa">DPA</Link>.
      </p>

      <h2>8. Acceptable use</h2>
      <p>
        Do not use Plumb to break the law, to store data you have no right to store, to attack or overload the service, to scan
        websites you have no legitimate reason to check, or to resell the service without our written agreement. We may suspend
        an account that does these things, and we will tell you why.
      </p>

      <h2>9. Availability and changes to the service</h2>
      <p>
        We work to keep Plumb available and correct, but we do not promise uninterrupted or error-free service. We may improve or
        change features; we will not remove the export or reduce your access to your own records.
      </p>

      <h2>10. Warranty disclaimer</h2>
      <p>
        Apart from what these terms and the DPA expressly promise, the service is provided "as is" and "as available". To the
        extent the law allows, we disclaim all other warranties, express or implied, including fitness for a particular purpose,
        merchantability and that the checks will find every issue.
      </p>

      <h2>11. If Plumb shuts down</h2>
      <p>
        If we decide to stop offering Plumb, we give at least 90 days' notice by email, keep the service open for reading and
        export for that whole period, and refund the unused part of any prepaid yearly plan. The <Link to="/dpa#continuity">DPA</Link>{' '}
        sets out the full continuity commitments.
      </p>

      <h2>12. Limitation of liability</h2>
      <p>
        To the extent the law allows: (a) neither party is liable to the other for indirect, incidental, special, consequential
        or punitive damages, or for lost profits, revenue or goodwill; (b) Plumb is not liable for regulatory findings,
        deficiency letters, fines or penalties, or for the content of a firm's marketing, all of which depend on decisions the
        firm makes; and (c) each party's total liability arising out of these terms is limited to the amount the firm paid Plumb
        in the 12 months before the event giving rise to the claim. These limits do not apply to a party's fraud or wilful
        misconduct, or to amounts the firm owes for the service.
      </p>

      <h2>13. Ending the agreement</h2>
      <p>
        You can end this agreement by canceling your plan and asking us to delete your account. We can end it for a serious
        breach of these terms that is not fixed within 14 days of our notice, or as in section 11. Sections 2, 6, 7, 10, 12, 14
        and the DPA's retention, deletion and production terms survive the end of the agreement.
      </p>

      <h2>14. Governing law and disputes</h2>
      <p>
        These terms are governed by the laws of {LEGAL.governingLaw}, without regard to conflict of laws rules. Before either
        party starts a claim, it will write to the other and both will try in good faith for 30 days to resolve it.
      </p>

      <h2>15. Changes to these terms</h2>
      <p>
        We may update these terms. For a change that reduces your rights, we email the account owner at least 30 days before it
        applies; you can cancel before then and receive a prorated refund of any prepaid period. The effective date at the top
        shows the current version.
      </p>

      <h2>16. Contact</h2>
      <p>
        {LEGAL.entity}
        {LEGAL.address ? `, ${LEGAL.address}` : ''}. Email {mail}. Notices to you go to the email address of your account owner.
      </p>
    </LegalPage>
  );
}

/* ---------------------------------------------------------------- privacy */

export function Privacy() {
  return (
    <LegalPage
      slug="privacy"
      eyebrow="Privacy Policy"
      title="Privacy Policy"
      intro={
        <>
          We collect what we need to run Plumb and to answer you, nothing for advertising, and we never sell it. Plumb is built
          not to hold your clients' personal information. Ask us at {LEGAL.email} to see, correct or delete what we hold about
          you.
        </>
      }
    >
      <h2>1. Who this covers</h2>
      <p>
        This policy covers plumbcompliance.com and the Plumb app, run by {LEGAL.entity}. It describes personal information about
        visitors, people who use the free website check, people who ask for a call, and the users of firm accounts. How we handle
        a firm's records as its service provider is set out in the <Link to="/dpa">Data Processing Addendum</Link>.
      </p>

      <h2>2. What we collect</h2>
      <ul>
        <li>
          <b>Account details:</b> your name if you give it, email address, a hash of your password (never the password itself),
          and your firm's profile (name, CRD number, website and the calendar settings you choose).
        </li>
        <li>
          <b>What you put in the app:</b> marketing content you submit for review, your decisions and notes, your registers and
          calendar. This is the firm's data, handled under the DPA.
        </li>
        <li>
          <b>Free check:</b> the website address or the text you paste, and the report produced from it. An
          email address only if you ask us to email you the report link.
        </li>
        <li>
          <b>Call requests:</b> the name, firm, email, phone, preferred times and message you send us.
        </li>
        <li>
          <b>Billing:</b> Stripe handles payment. We receive your billing email, plan, payment status and the last details Stripe
          shares with merchants; we never see or store full card numbers.
        </li>
        <li>
          <b>Usage counts:</b> we record page views and steps in the signup funnel against a random per-tab id, without cookies,
          IP address or browser fingerprint. For rate limiting we store a keyed hash of the IP address, not the address itself.
          Our hosting provider keeps standard request logs, which include IP addresses, for a short period.
        </li>
        <li>
          <b>Email to us:</b> whatever you write to {mail}.
        </li>
        <li>
          <b>Business contact details from public sources:</b> we may email advisory firms at business addresses they publish on
          their own websites, about Plumb. Reply "stop" and we will not email you again.
        </li>
      </ul>

      <h2>3. Cookies</h2>
      <p>
        One cookie: the sign-in session cookie, set only when you sign in. It is httpOnly and is not used for tracking. We use
        no advertising or analytics cookies and no third-party trackers. The site may keep small things like your scroll
        position in your browser's session storage.
      </p>

      <h2>4. How we use it</h2>
      <p>
        To provide and secure the service, to take payment, to send the emails you ask for or need (password resets, report
        links, account and security notices), to reply to you, to understand in aggregate which pages help people decide, and to
        meet legal obligations. We do not sell personal information, we do not share it for cross-context advertising, and we do
        not use your content to train AI models.
      </p>

      <h2>5. Who we share it with</h2>
      <p>
        Only with the service providers that run parts of Plumb for us, listed with what each one holds in the{' '}
        <Link to="/dpa#subprocessors">subprocessor list</Link>, and where the law requires it. If Plumb's business is transferred to another company, the
        information passes to the company that continues the service, under this policy, and we tell you by email first.
      </p>

      <h2>6. Where it is stored</h2>
      <p>
        Plumb's application and database run in the United States (US East). The founder, who operates Plumb, works from outside
        the United States and reaches the systems remotely over encrypted connections; the data itself stays in the US region.
      </p>

      <h2>7. How long we keep it</h2>
      <ul>
        <li>Firm records: kept readable and exportable for at least five years after the subscription ends, unless the firm asks in writing for earlier deletion; if Plumb shuts down, the notice and final export in the DPA apply (DPA sections 9 and 10).</li>
        <li>Free check reports: kept so their links keep working; ask us and we delete a report.</li>
        <li>Call requests and email: up to 3 years after our last contact, then deleted.</li>
        <li>Rate limit entries: about 2 days. Usage counts: kept in aggregate form.</li>
        <li>Billing records: as long as tax and accounting law requires.</li>
      </ul>

      <h2>8. Your choices and rights</h2>
      <p>
        Write to {mail} to see the personal information we hold about you, to correct it, to delete it, or to object to
        how we use it. We answer within 30 days. Depending on where you live (for example California), you may have further
        rights; we honor them, and we will not treat you differently for using them.
      </p>

      <h2>9. Security</h2>
      <p>
        Encryption in transit and at rest, hashed passwords and session tokens, optional two-step sign-in, CSRF protection, rate
        limits and encrypted nightly backups. The details are
        on the <Link to="/security">security page</Link>. If a breach affects your personal information, we tell you as the law
        requires, and for firm data within 72 hours as the DPA says.
      </p>

      <h2>10. Children</h2>
      <p>Plumb is a business tool and is not meant for anyone under 18.</p>

      <h2>11. Changes</h2>
      <p>
        We update this policy when what we do changes. Material changes are emailed to account owners before they apply. The
        effective date at the top shows the current version.
      </p>
    </LegalPage>
  );
}

/* -------------------------------------------------------------------- dpa */

export function Dpa() {
  return (
    <LegalPage
      slug="dpa"
      eyebrow="Data Processing Addendum"
      title="Data Processing Addendum, including Regulation S-P service provider terms"
      intro={
        <>
          Written so your firm can file Plumb as an overseen service provider under amended Regulation S-P: we notify you within
          72 hours of a breach, list every subprocessor, give you a full indexed export at any time, produce your records on
          request even after you cancel, and keep your records reachable if Plumb shuts down.
        </>
      }
    >
      <h2>1. How this addendum works</h2>
      <p>
        This Data Processing Addendum ("DPA") forms part of the <Link to="/terms">Terms of Service</Link> between {LEGAL.entity}{' '}
        and the firm. It applies automatically to every firm account; nothing needs signing. If you need a countersigned copy for
        your files, write to {mail} and we will send one. Where this DPA and the Terms differ on how firm data is handled, this
        DPA wins.
      </p>

      <h2>2. Definitions</h2>
      <ul>
        <li>
          <b>Firm data:</b> everything the firm or its users put into Plumb, and the records Plumb generates from it.
        </li>
        <li>
          <b>Customer information:</b> has the meaning in Regulation S-P, 17 CFR 248.30, as amended in 2024: nonpublic personal
          information about the firm's customers.
        </li>
        <li>
          <b>Security incident:</b> unauthorized access to, or use of, firm data held in a system Plumb maintains.
        </li>
      </ul>

      <h2>3. Roles and scope</h2>
      <p>
        Plumb processes firm data only as the firm's service provider, to provide the service, and on the firm's instructions
        given through the app or in writing. Plumb is designed not to receive customer information: it has no fields for account
        numbers, Social Security numbers, holdings, balances or client lists, and does not connect to custodians, CRMs or email.
        Even so, these commitments apply to all firm data, including any customer information a user enters, so the firm can
        treat Plumb as a service provider under Regulation S-P without first deciding whether any customer information is
        present.
      </p>

      <h2>4. What Plumb commits to</h2>
      <ul>
        <li>Use firm data only to provide, secure and support the service for that firm, and never sell it or use it to advertise.</li>
        <li>
          Not use firm data to train AI models, and use only AI providers whose terms say API inputs are not used for training. AI
          processing (Anthropic) is off by default for new firms and runs only for firms whose owner turns it on.
        </li>
        <li>Limit access to firm data to the person who operates Plumb, only as needed to run the service or when the firm asks for help, and bind anyone given access in future to confidentiality.</li>
        <li>
          Keep the safeguards described on the <Link to="/security">security page</Link> in place: encryption in transit and at
          rest, hashed passwords and session tokens, optional two-step sign-in that the firm owner can require, CSRF protection,
          rate limits, an append-only evidence chain, and encrypted nightly backups kept for 30 days at a provider other than the
          database host. We will not reduce them in a way that lowers the protection of firm data.
        </li>
        <li>Answer the firm's reasonable written due-diligence questionnaire once a year at no charge, and more often after a security incident.</li>
      </ul>

      <h2 id="breach">5. Security incidents: notice within 72 hours</h2>
      <p>
        If Plumb becomes aware of a security incident affecting the firm's data, Plumb will notify the firm's account owner by
        email <b>as soon as possible and no later than 72 hours after becoming aware of it</b>. The notice says what happened,
        when, what data and which systems were involved, what we have done, and who to contact. We follow up as we learn more,
        and we give the firm the information it reasonably needs to assess the incident and to meet its own duty under
        Regulation S-P to notify affected individuals. Plumb does not notify the firm's customers on the firm's behalf unless the
        firm asks in writing. This commitment is a contractual term, so it can serve as the written evidence of 72-hour notice
        in the firm's service provider oversight records.
      </p>

      <h2 id="subprocessors">6. Subprocessors</h2>
      <p>
        Plumb uses the following subprocessors. Each is bound by terms that protect the data it handles. We email the account
        owner at least 14 days before adding or replacing a subprocessor that will hold firm data; if the firm objects, it can
        cancel before the change and receive a prorated refund of any prepaid period.
      </p>
      <div className="table-scroll">
        <table className="compare legal-table">
          <thead>
            <tr>
              <th>Subprocessor</th>
              <th>What it does</th>
              <th>Data it handles</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody>
            {SUBPROCESSORS.map((s) => (
              <tr key={s.name}>
                <td>
                  <a href={s.url} rel="noopener">
                    {s.name}
                  </a>
                </td>
                <td>{s.role}</td>
                <td>{s.data}</td>
                <td>{s.where}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p>
        AI processing by Anthropic is off by default for new firms. A firm's owner can turn it on in the firm settings; from then
        on, the text of each new review is sent for an AI pre-review and uploaded screenshots are sent so their text can be read.
        Anthropic does not train on API inputs by default and deletes API inputs and outputs within 30 days, keeping them longer
        only if flagged under its usage policy (up to 2 years) or where the law requires. Plumb has no zero data retention
        agreement with Anthropic. See Anthropic's{' '}
        <a href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data" rel="noopener">
          retention policy
        </a>{' '}
        (updated 1 July 2026) and{' '}
        <a href="https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training" rel="noopener">
          model training policy
        </a>{' '}
        (updated 18 August 2026).
      </p>

      <h2 id="export">7. Full indexed export, guaranteed</h2>
      <p>
        At any time, including after cancellation and whatever the billing status, the firm can download a complete export of
        its records as one ZIP: a printable index linking every item, CSV files for every register, the review log with the exact
        content reviewed and each decision, and the evidence chain with its verification result. The export uses open formats
        (HTML, CSV, JSON) that can be read without Plumb. Plumb will never withhold firm data to collect a payment.
      </p>

      <h2 id="production">8. Records produced on request, including after cancellation</h2>
      <p>
        If the firm asks in writing, including after it has canceled, Plumb will produce the firm's records as a full export
        within 5 business days, and within 2 business days when the firm says a regulator has asked for them. This holds for as
        long as Plumb holds the records under section 9.
      </p>

      <h2 id="retention">9. Retention and deletion on exit</h2>
      <ul>
        <li>
          After cancellation, Plumb keeps the firm's records readable and exportable for at least five years from the end of the
          subscription, so the firm can meet its own books and records retention period under Rule 204-2, unless the firm asks
          in writing for earlier deletion. If Plumb shuts down within that time, section 10 applies instead: notice, access for
          export and a full export sent on request. That is why the firm should also keep its own exports.
        </li>
        <li>
          On written request, Plumb deletes the firm's records within 30 days, after confirming that the firm has a final export,
          and confirms the deletion in writing. Copies in the database provider's restore history age out within that provider's
          retention window, and Plumb's encrypted nightly backups (section 4) age out within 30 days of the deletion; neither is
          restored except to recover the service. If a recovery ever brings back records the firm asked us to delete, we delete them again.
        </li>
        <li>
          Before asking for deletion, the firm should check its own retention duties: Plumb cannot recover records once they are
          deleted.
        </li>
        <li>Billing records that tax law requires us to keep are kept for that period and are not firm records.</li>
      </ul>

      <h2 id="continuity">10. Business continuity and what happens if Plumb shuts down</h2>
      <p>
        Plumb is a small company and today depends on one person. These commitments are designed so the firm's records do not
        depend on that:
      </p>
      <ul>
        <li>The firm can make a complete export at any time without asking anyone (section 7). We recommend keeping a recent export in the firm's own records, for example each quarter.</li>
        <li>The export is self-contained and readable without Plumb, and the evidence chain's method is published (each entry's hash is SHA-256 of the previous hash plus the event), so the chain can be checked independently.</li>
        <li>
          If Plumb decides to stop the service, we give at least 90 days' notice by email, keep the service open for reading and
          export throughout, send each firm that asks a full export, and refund the unused part of any prepaid yearly plan.
        </li>
        <li>
          If Plumb's business is transferred to another company, that company takes on this DPA as the continuing provider,
          and we tell every firm by email before the transfer takes effect.
        </li>
      </ul>

      <h2>11. Where data is processed</h2>
      <p>
        Firm data is stored and processed in the United States (US East). The founder, who operates Plumb, works from outside the
        United States and reaches the systems remotely over encrypted connections, without moving the stored data out of the US
        region.
      </p>

      <h2>12. Liability</h2>
      <p>The limits of liability in the Terms of Service apply to this DPA.</p>
    </LegalPage>
  );
}
