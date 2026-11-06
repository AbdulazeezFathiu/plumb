/* /vendor-review: the Reg S-P vendor due-diligence pack, prefilled, printable (save as PDF from
   the print dialog) and downloadable as text, so a firm can drop Plumb into its own vendor file. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { Wordmark } from '../components/Mark';
import { CallCta } from '../components/CallCta';
import { LEGAL } from '../legal';
import { track } from '../track';
import { VENDOR_REVIEWED, VENDOR_SECTIONS, VENDOR_SUMMARY, vendorReviewText } from '../vendorReview';
import '../styles/convert.css';

function download() {
  track('vq_download', { where: 'vendor-review' });
  const blob = new Blob([vendorReviewText()], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'plumb-vendor-due-diligence.txt';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function VendorReview() {
  useEffect(() => track('vendor_review_view', {}, true), []);
  return (
    <div className="site vendor-review">
      <Scaffold />
      <div className="no-print">
        <SiteHeader />
      </div>
      <section className="marked">
        <div className="wrap narrow">
          <div className="print-only print-head">
            <Wordmark />
            <span>plumb · vendor due-diligence pack</span>
          </div>
          <span className="eyebrow">Vendor due-diligence pack</span>
          <h1>Plumb, ready for your vendor file.</h1>
          <p className="lede">
            Under amended Regulation S-P you oversee the service providers that touch your customers' information. Here are the
            answers a small adviser's vendor questionnaire asks for, prefilled. Print it or save it as a PDF, sign the line at
            the bottom, and file it.
          </p>
          <div className="actions no-print" style={{ justifyContent: 'flex-start' }}>
            <button
              className="button"
              type="button"
              onClick={() => {
                track('vq_download', { where: 'vendor-review-print' });
                window.print();
              }}
            >
              Print or save as PDF
            </button>
            <button className="button outline" type="button" onClick={download}>
              Download as text
            </button>
          </div>
          <p className="quiet">Reviewed {VENDOR_REVIEWED}. We update this pack when anything in it changes.</p>

          <div className="frame">
            <div className="sheet">
              <ul className="ledger vr-summary">
                {VENDOR_SUMMARY.map(([k, v]) => (
                  <li key={k}>
                    {k} <b>{v}</b>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {VENDOR_SECTIONS.map((s) => (
            <div key={s.id} className="vr-section" id={`section-${s.id}`}>
              <h2>{s.title}</h2>
              <dl className="vq">
                {s.items.map((x) => (
                  <div key={x.q}>
                    <dt>{x.q}</dt>
                    <dd>{x.a}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}

          <div className="vr-sign">
            <p>For the firm's file</p>
            <div>
              <span>Reviewed by</span>
              <span>Date</span>
              <span>Next review due</span>
            </div>
          </div>

          <p className="src">
            The commitments above are contractual: see the <Link to="/dpa">Data Processing Addendum</Link> and the{' '}
            <Link to="/terms">Terms of Service</Link>. More detail on the <Link to="/security">security page</Link>. Questions,
            or your own questionnaire to fill in: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>. Plumb is a
            record-keeping tool, not legal advice.
          </p>
          <div className="no-print">
            <CallCta where="vendor-review" text="Rather talk it through? Book a 15-minute call." />
          </div>
        </div>
      </section>
      <div className="no-print">
        <SiteFooter />
      </div>
    </div>
  );
}
