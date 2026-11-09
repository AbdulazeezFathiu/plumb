import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { track } from '../track';
import '../styles/convert.css';
import { CompareSection, Faq, PricingSection } from '../components/Sections';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CallLink } from '../components/CallCta';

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
            Everything in Plumb, for one firm, on either plan. Monthly has no contract. Founding is prepaid for the year, for the
            first 20 firms until 30 November 2026, with the price locked and setup done with us in week one. Both come with 30
            days money back. Not sure yet? Look at a <Link to="/demo">sample record</Link> or a{' '}
            <a href="/sample-binder.pdf" target="_blank" rel="noopener">sample exam binder</a>, or{' '}
            <CallLink where="pricing-hero" className="inline-link">book a 15-minute call</CallLink> before you decide.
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
