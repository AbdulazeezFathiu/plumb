import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { track } from '../track';
import '../styles/convert.css';
import { CompareSection, Faq, PricingSection } from '../components/Sections';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CallLink } from '../components/CallCta';
import { AFTER_CLOSE, MONEY_BACK, OFFER_SUMMARY } from '../offer';

export default function PricingPage() {
  useEffect(() => track('pricing_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked" style={{ paddingBottom: 72 }}>
        <div className="wrap">
          <span className="eyebrow">Pricing</span>
          <h1>$249 a month for any firm. $1,990 a year for the first 20 founding firms.</h1>
          <p className="lede" style={{ marginBottom: 0 }}>
            {OFFER_SUMMARY} {MONEY_BACK} {AFTER_CLOSE} The
            website check stays free and needs no account, you can look around a <Link to="/demo">sample record</Link> or a{' '}
            <a href="/sample-binder.pdf" target="_blank" rel="noopener">sample exam binder</a>, and you
            can <CallLink where="pricing-hero" className="inline-link">book a 15-minute call</CallLink> with the founder before you
            decide.
          </p>
        </div>
      </section>
      <PricingSection eyebrow="The plans" into={{ top: '#f5f4f2', bottom: '#f5f4f2' }} />
      <CompareSection />
      <section id="faq" className="marked" style={{ paddingTop: 0 }}>
        <div className="wrap narrow">
          <span className="eyebrow">Questions</span>
          <Faq />
          <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 40 }}>
            <Link className="button" to="/signup">Create an account</Link>
            <CallLink where="pricing-faq" />
            <Link className="button link" to="/check">Check your website free</Link>
          </div>
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}
