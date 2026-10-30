import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { track } from '../track';
import '../styles/convert.css';
import { CompareSection, Faq, PricingSection } from '../components/Sections';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';

export default function PricingPage() {
  useEffect(() => track('pricing_view', {}, true), []);
  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <section className="marked" style={{ paddingBottom: 72 }}>
        <div className="wrap">
          <span className="eyebrow">Pricing</span>
          <h1>$249 a month, or $1,990 a year for the first 50 firms.</h1>
          <p className="lede" style={{ marginBottom: 0 }}>
            One firm, everything included, paid at signup with 30 days money back. The website check stays free and needs no
            account, and you can look around a <Link to="/demo">sample record</Link> before you decide.
          </p>
        </div>
      </section>
      <PricingSection eyebrow="The plans" into={{ top: '#f5f4f2', bottom: '#f5f4f2' }} />
      <CompareSection eyebrow="What this replaces" />
      <section className="marked" style={{ paddingTop: 0 }}>
        <div className="wrap narrow">
          <span className="eyebrow">Questions</span>
          <Faq />
          <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 40 }}>
            <Link className="button" to="/signup">Create an account</Link>
            <Link className="button outline" to="/check">Check your website free</Link>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
