/* /call: "Book a 15-minute call". A plain request form, no calendar account: the request is
   stored and the founder is emailed, then replies by hand within one business day. */
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type ApiError } from '../api';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CONTACT_EMAIL } from '../contact';
import { LEGAL } from '../legal';
import { track } from '../track';
import '../styles/convert.css';

const TOPICS = [
  'Whether Plumb fits my firm',
  'A finding in my website check',
  'Getting ready for a first SEC exam',
  'Reg S-P vendor due diligence on Plumb',
  'Pricing or the founding offer',
  'Something else',
];

export default function CallRequest() {
  const [params] = useSearchParams();
  const from = params.get('from') || '';
  const [f, setF] = useState({ name: '', firm: '', email: '', phone: '', times: '', timezone: '', topic: TOPICS[0], detail: '', website: '' });
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    track('call_view', { from }, true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) setF((x) => (x.timezone ? x : { ...x, timezone: tz }));
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (state === 'busy') return;
    if (!f.name.trim() || !f.email.trim()) return setProblem('Please give your name and email so we can reply.');
    setState('busy');
    setProblem('');
    try {
      await api.callRequest({
        name: f.name.trim(),
        firm: f.firm.trim(),
        email: f.email.trim(),
        phone: f.phone.trim(),
        times: f.times.trim(),
        timezone: f.timezone.trim(),
        topic: [f.topic, f.detail.trim()].filter(Boolean).join('\n\n'),
        source: from,
        website: f.website,
      });
      setState('done');
      window.scrollTo(0, 0);
    } catch (err) {
      setState('idle');
      const ae = err as ApiError;
      setProblem(
        ae.status === 422
          ? 'Please check the email address.'
          : `${ae.detail || 'That did not go through.'} You can also write to ${CONTACT_EMAIL}.`,
      );
    }
  }

  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">Book a 15-minute call</span>
          {state === 'done' ? (
            <>
              <h1>Thank you. You will hear back within one business day.</h1>
              <p className="lede" role="status">
                {LEGAL.founder}, Plumb's founder, will reply to {f.email} to confirm a time from the ones you gave, or suggest
                one. If it is urgent, write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
              </p>
              <div className="actions" style={{ justifyContent: 'flex-start' }}>
                <Link className="button outline" to="/demo">
                  See a sample record meanwhile
                </Link>
                <Link className="button link" to="/vendor-review">
                  Vendor due-diligence pack
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1>Talk to the founder before you decide.</h1>
              <p className="lede">
                Fifteen minutes by phone or video with {LEGAL.founder}, who built Plumb. Ask whether it fits your firm, walk through
                your website check, or go over the vendor questions. No sales script, and no obligation. Tell us when suits you and
                we reply within one business day to confirm.
              </p>
              <div className="frame">
                <form className="sheet call-form" onSubmit={submit} noValidate>
                  <div className="call-grid">
                    <label className="field">
                      <span>Your name</span>
                      <input value={f.name} onChange={set('name')} autoComplete="name" required maxLength={120} />
                    </label>
                    <label className="field">
                      <span>Firm</span>
                      <input value={f.firm} onChange={set('firm')} autoComplete="organization" maxLength={200} />
                    </label>
                    <label className="field">
                      <span>Email</span>
                      <input type="email" value={f.email} onChange={set('email')} autoComplete="email" required maxLength={320} />
                    </label>
                    <label className="field">
                      <span>Phone (optional)</span>
                      <input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" maxLength={40} />
                    </label>
                  </div>
                  <label className="field">
                    <span>Times that suit you</span>
                    <textarea
                      rows={2}
                      value={f.times}
                      onChange={set('times')}
                      maxLength={500}
                      placeholder="For example: Tuesday or Wednesday afternoon, or any morning next week"
                    />
                  </label>
                  <label className="field">
                    <span>Your time zone</span>
                    <input value={f.timezone} onChange={set('timezone')} maxLength={64} placeholder="America/New_York" />
                  </label>
                  <label className="field">
                    <span>What would you like help with?</span>
                    <select value={f.topic} onChange={set('topic')}>
                      {TOPICS.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Anything we should know first (optional)</span>
                    <textarea rows={3} value={f.detail} onChange={set('detail')} maxLength={1500} />
                  </label>
                  <label className="hp" aria-hidden="true">
                    Leave this empty
                    <input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
                  </label>
                  <div className="check-actions">
                    <button className="button" type="submit" disabled={state === 'busy'}>
                      {state === 'busy' ? 'Sending' : 'Request the call'}
                    </button>
                    <span className="note">A reply within one business day. Your details are used only to arrange the call.</span>
                  </div>
                  {problem && (
                    <p className="problem" role="alert">
                      {problem}
                    </p>
                  )}
                </form>
              </div>
              <p className="src">
                Prefer email? Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. How we handle what you send is in
                the <Link to="/privacy">Privacy Policy</Link>.
              </p>
            </>
          )}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
