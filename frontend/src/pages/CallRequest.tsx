/* /call: "Book a 15-minute call". The visitor picks one of the open 15-minute slots (loaded
   client-side from /api/call-slots, shown in the visitor's own time zone), gives a name and email,
   and gets a calendar invitation by email with a cancel link. The cancel link lands back here as
   /call?cancel=<token>. If none of the times work, the old request form is still one click away:
   the request is stored and the Plumb team replies by hand within one business day. */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type ApiError, type CallBooking } from '../api';
import { Scaffold, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { CONTACT_EMAIL } from '../contact';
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

const COMMON_ZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'Europe/London',
  'UTC',
];

function visitorZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function fmt(iso: string, tz: string, o: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(undefined, { ...o, timeZone: tz }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat(undefined, { ...o, timeZone: 'UTC' }).format(new Date(iso));
  }
}

const dayKey = (iso: string, tz: string) => fmt(iso, tz, { year: 'numeric', month: '2-digit', day: '2-digit' });
const dayShort = (iso: string, tz: string) => fmt(iso, tz, { weekday: 'short', day: 'numeric', month: 'short' });
const dayLong = (iso: string, tz: string) => fmt(iso, tz, { weekday: 'long', day: 'numeric', month: 'long' });
const clock = (iso: string, tz: string) => fmt(iso, tz, { hour: 'numeric', minute: '2-digit' });
const plus15 = (iso: string) => new Date(new Date(iso).getTime() + 15 * 60000).toISOString();

function zoneAbbr(tz: string): string {
  try {
    const p = new Intl.DateTimeFormat(undefined, { timeZone: tz, timeZoneName: 'short' })
      .formatToParts(new Date())
      .find((x) => x.type === 'timeZoneName');
    return p && p.value !== tz ? p.value : '';
  } catch {
    return '';
  }
}

const zoneLabel = (tz: string) => {
  const a = zoneAbbr(tz);
  return `${tz.replace(/_/g, ' ')}${a ? ` (${a})` : ''}`;
};

const when = (iso: string, tz: string) => `${dayLong(iso, tz)}, ${clock(iso, tz)} to ${clock(plus15(iso), tz)}`;

function problemText(err: unknown, fallback = 'That did not go through.'): string {
  const ae = err as ApiError;
  if (ae?.status === 422 && /email/i.test(ae.detail || '')) return 'Please check the email address.';
  return `${ae?.detail || fallback} You can also write to ${CONTACT_EMAIL}.`;
}

export default function CallRequest() {
  const [params, setParams] = useSearchParams();
  const from = params.get('from') || '';
  const [tz, setTz] = useState('UTC');
  const [home, setHome] = useState('UTC');
  const [cancelToken, setCancelToken] = useState<string | null>(null);

  useEffect(() => {
    const z = visitorZone();
    setTz(z);
    setHome(z);
    const t = params.get('cancel');
    if (t) setCancelToken(t);
    else track('call_view', { from }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function leaveCancel() {
    setCancelToken(null);
    setParams({}, { replace: true });
  }

  return (
    <div className="site">
      <Scaffold />
      <SiteHeader />
      <main id="main">
      <section className="marked">
        <div className="wrap narrow">
          <span className="eyebrow">Book a 15-minute call</span>
          {cancelToken ? (
            <CancelBooking token={cancelToken} tz={tz} onDone={leaveCancel} />
          ) : (
            <Booker tz={tz} home={home} setTz={setTz} from={from} />
          )}
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ pick a slot */

function Booker({ tz, home, setTz, from }: { tz: string; home: string; setTz: (z: string) => void; from: string }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', firm: '', email: '', note: '', website: '' });
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [booked, setBooked] = useState<CallBooking | null>(null);
  const [problem, setProblem] = useState('');
  const [fallback, setFallback] = useState(false);

  function load() {
    setLoadFailed(false);
    api
      .callSlots()
      .then((r) => setSlots(r.slots || []))
      .catch(() => {
        setSlots([]);
        setLoadFailed(true);
      });
  }
  useEffect(load, []);

  const days = useMemo(() => {
    const out: { key: string; first: string; slots: string[] }[] = [];
    for (const s of slots || []) {
      const k = dayKey(s, tz);
      const last = out[out.length - 1];
      if (last && last.key === k) last.slots.push(s);
      else out.push({ key: k, first: s, slots: [s] });
    }
    return out;
  }, [slots, tz]);

  const current = days.find((d) => d.key === day) || days[0];
  const zones = useMemo(() => Array.from(new Set([home, tz, ...COMMON_ZONES])), [home, tz]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const none = slots !== null && slots.length === 0;
  const showFallback = fallback || none;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (state === 'busy' || !chosen) return;
    if (!f.name.trim() || !f.email.trim()) return setProblem('Please give your name and email so we can send the invitation.');
    setState('busy');
    setProblem('');
    try {
      const r = await api.bookCall({
        start: chosen,
        name: f.name.trim(),
        firm: f.firm.trim(),
        email: f.email.trim(),
        note: f.note.trim(),
        timezone: tz,
        source: from,
        website: f.website,
      });
      setBooked(r);
      setState('done');
      window.scrollTo(0, 0);
    } catch (err) {
      setState('idle');
      const ae = err as ApiError;
      if (ae.status === 409 && /just booked/.test(ae.detail || '')) {
        setSlots((x) => (x || []).filter((s) => s !== chosen));
        setChosen(null);
        setProblem('Someone booked that time a moment ago. Please pick another.');
        return;
      }
      if (ae.status === 422 && /no longer offered/.test(ae.detail || '')) {
        setChosen(null);
        load();
        setProblem('That time is no longer open. The list is refreshed, please pick another.');
        return;
      }
      setProblem(problemText(err));
    }
  }

  if (state === 'done' && chosen) {
    return (
      <>
        <h1>Booked: {when(chosen, tz)}.</h1>
        <p className="lede" role="status">
          The calendar invitation is on its way to {booked?.email || f.email}, with a link to cancel if plans change. We will
          email the video link before the call. Times are in {zoneLabel(tz)}.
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
    );
  }

  return (
    <>
      <h1>Talk to the founder before you decide.</h1>
      <p className="lede">
        Fifteen minutes by video with the founder. Ask whether Plumb fits your firm, walk through your website check, or go over the vendor
        questions. No sales script and no obligation. Pick a time below and the invitation arrives by email straight away.
      </p>
      <div className="frame">
        <div className="sheet slot-picker" aria-busy={slots === null}>
          <div className="slot-zone">
            <label className="field">
              <span>Times shown in</span>
              <select value={tz} onChange={(e) => setTz(e.target.value)} aria-label="Time zone">
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {/* the abbreviation depends on today's date, so it is left out of the prerendered HTML */}
                    {slots === null ? z.replace(/_/g, ' ') : zoneLabel(z)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {slots === null ? (
            <p className="note slot-loading">Loading the open times&hellip;</p>
          ) : none ? (
            <p className="note" role="status">
              {loadFailed
                ? 'We could not load the open times just now. Tell us what suits you below and we will reply within one business day.'
                : 'There are no open times in the next few weeks. Tell us what suits you below and we will reply within one business day.'}
            </p>
          ) : (
            <>
              <div className="slot-days" role="group" aria-label="Day">
                {days.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    className={`slot-day${current && current.key === d.key ? ' on' : ''}`}
                    aria-pressed={current?.key === d.key}
                    onClick={() => {
                      setDay(d.key);
                      setChosen(null);
                    }}
                  >
                    {dayShort(d.first, tz)}
                  </button>
                ))}
              </div>
              {current && (
                <div className="slot-times" role="group" aria-label={`Times on ${dayLong(current.first, tz)}`}>
                  {current.slots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`slot-time${chosen === s ? ' on' : ''}`}
                      aria-pressed={chosen === s}
                      onClick={() => {
                        setChosen(s);
                        setProblem('');
                      }}
                    >
                      {clock(s, tz)}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {chosen && (
            <form className="call-form slot-form" onSubmit={submit} noValidate>
              <p className="slot-chosen">
                <b>{when(chosen, tz)}</b> <span className="note">({zoneLabel(tz)})</span>
              </p>
              <div className="call-grid">
                <label className="field">
                  <span>Your name</span>
                  <input value={f.name} onChange={set('name')} autoComplete="name" required maxLength={120} />
                </label>
                <label className="field">
                  <span>Firm</span>
                  <input value={f.firm} onChange={set('firm')} autoComplete="organization" maxLength={200} />
                </label>
              </div>
              <label className="field">
                <span>Email</span>
                <input type="email" value={f.email} onChange={set('email')} autoComplete="email" required maxLength={320} />
              </label>
              <label className="field">
                <span>Anything we should know first (optional)</span>
                <textarea rows={3} value={f.note} onChange={set('note')} maxLength={2000} />
              </label>
              <label className="hp" aria-hidden="true">
                Leave this empty
                <input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
              </label>
              <div className="check-actions">
                <button className="button" type="submit" disabled={state === 'busy'}>
                  {state === 'busy' ? 'Booking' : 'Book this time'}
                </button>
                <span className="note">The invitation and a cancel link go to this email. Used only to arrange the call.</span>
              </div>
            </form>
          )}
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
        </div>
      </div>
      <ul className="slot-how">
        <li>Each call is 15 minutes, by video. The link comes by email before the call.</li>
        <li>Times open from one business day ahead, for the next three weeks.</li>
        <li>Need to move it? Cancel from the email and pick another time here.</li>
      </ul>
      {!none && !fallback && (
        <p className="slot-fallback">
          <button type="button" className="button link" onClick={() => setFallback(true)}>
            None of these times work?
          </button>{' '}
          Tell us what suits you and we reply within one business day.
        </p>
      )}
      {showFallback && <RequestForm from={from} tz={tz} />}
      <p className="src">
        Prefer email? Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. How we handle what you send is in the{' '}
        <Link to="/privacy">Privacy Policy</Link>.
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ fallback: free-text request */

function RequestForm({ from, tz }: { from: string; tz: string }) {
  const [f, setF] = useState({ name: '', firm: '', email: '', phone: '', times: '', timezone: '', topic: TOPICS[0], detail: '', website: '' });
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [problem, setProblem] = useState('');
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
        timezone: (f.timezone || tz).trim(),
        topic: [f.topic, f.detail.trim()].filter(Boolean).join('\n\n'),
        source: from,
        website: f.website,
      });
      setState('done');
    } catch (err) {
      setState('idle');
      setProblem(problemText(err));
    }
  }

  if (state === 'done') {
    return (
      <div className="frame request-fallback">
        <div className="sheet" role="status">
          <h2>Thank you. You will hear back within one business day.</h2>
          <p>
            We will reply to {f.email} to confirm a time from the ones you gave, or suggest one. If it is urgent, write to{' '}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="frame request-fallback">
      <form className="sheet call-form" onSubmit={submit} noValidate>
        <h2>Tell us what suits you</h2>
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
          <input value={f.timezone} onChange={set('timezone')} maxLength={64} placeholder={tz} />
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
  );
}

/* ------------------------------------------------------------------ cancel link */

function CancelBooking({ token, tz, onDone }: { token: string; tz: string; onDone: () => void }) {
  const [b, setB] = useState<CallBooking | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'busy' | 'done' | 'missing'>('loading');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    api
      .getCallBooking(token)
      .then((r) => {
        setB(r);
        setState(r.status === 'cancelled' ? 'done' : 'ready');
      })
      .catch(() => setState('missing'));
  }, [token]);

  async function cancel() {
    setState('busy');
    setProblem('');
    try {
      setB(await api.cancelCall(token));
      setState('done');
    } catch (err) {
      setState('ready');
      setProblem(problemText(err, 'That did not cancel.'));
    }
  }

  if (state === 'missing') {
    return (
      <>
        <h1>We could not find that booking.</h1>
        <p className="lede">
          The link may be incomplete. Copy the whole cancel link from the email, or write to{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we will cancel it for you.
        </p>
        <button type="button" className="button outline" onClick={onDone}>
          See the open times
        </button>
      </>
    );
  }
  if (state === 'done') {
    return (
      <>
        <h1>Your call is cancelled.</h1>
        <p className="lede" role="status">
          {b ? `The call on ${when(b.start, tz)} (${zoneLabel(tz)}) is cancelled and the time is free again. ` : ''}
          An email with a calendar update is on its way. Want another time?
        </p>
        <button type="button" className="button" onClick={onDone}>
          Pick another time
        </button>
      </>
    );
  }
  return (
    <>
      <h1>Cancel your call?</h1>
      <p className="lede">
        {b ? (
          <>
            Your 15-minute call with Plumb is booked for <b>{when(b.start, tz)}</b> ({zoneLabel(tz)}).
          </>
        ) : (
          'Loading your booking…'
        )}
      </p>
      <div className="check-actions">
        <button type="button" className="button" onClick={cancel} disabled={state !== 'ready'}>
          {state === 'busy' ? 'Cancelling' : 'Cancel this call'}
        </button>
        <button type="button" className="button link" onClick={onDone}>
          Keep it and go back
        </button>
      </div>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
