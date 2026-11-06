import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, CHANNELS, fmtDate, fmtDateTime, isPlanActive } from '../../api';
import { FirstRun } from './FirstRun';
import { ReadinessList } from './Program';
import { dueLabel, ErrorLine, LoadError, PageHead, Skeleton, useLoad, useSession } from './ui';

export default function Dashboard() {
  const { me, refresh } = useSession();
  const [params] = useSearchParams();
  const cal = useLoad(() => api.calendar());
  const rev = useLoad(() => api.reviews());
  const ver = useLoad(() => api.verify());
  const vend = useLoad(() => api.vendors());
  const prom = useLoad(() => api.promoters());

  const upcoming = (cal.data ?? [])
    .filter((c) => !c.completed_at && !c.standing)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 5);
  const open = (rev.data ?? []).filter((r) => r.status === 'pending');
  const vendorsDue = (vend.data ?? []).filter((v) => v.next_review_date && dueLabel(v.next_review_date).tone === 'late').length;
  const promoterGaps = (prom.data ?? []).filter((p) => p.compensated && (p.compensation_12m_usd ?? 0) > 1000 && !p.agreement_on_file).length;
  const decided90 = (rev.data ?? []).filter((r) => r.decided_at && Date.now() - new Date(r.decided_at).getTime() < 90 * 86_400_000).length;

  const firm = me.firm;
  const active = isPlanActive(firm);
  const justPaid = params.get('checkout') === 'success';
  const [waited, setWaited] = useState(0);

  // Back from Stripe Checkout: the plan turns on when Stripe's webhook arrives, usually within
  // seconds. Poll /me until it does (for about a minute), then say so plainly.
  useEffect(() => {
    if (!justPaid || active || waited >= 30) return;
    const t = setTimeout(async () => {
      await refresh();
      setWaited((n) => n + 1);
    }, 2000);
    return () => clearTimeout(t);
  }, [justPaid, active, waited, refresh]);
  useEffect(() => {
    if (justPaid && active) {
      cal.reload();
      rev.reload();
      refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justPaid, active]);

  return (
    <>
      <PageHead eyebrow="Dashboard" title={firm.name}>
        <Link className="button small" to="/app/reviews/new">
          New review
        </Link>
      </PageHead>

      {justPaid && !active && (
        <div className="notice" role="status">
          {waited < 30 ? (
            <>
              <span className="spinner" /> Payment received. Waiting for Stripe to confirm it, which usually takes a few seconds.
            </>
          ) : (
            <>
              Stripe has not confirmed the payment yet. Nothing is lost: refresh this page in a minute, or see{' '}
              <Link to="/app/billing">Plan &amp; billing</Link>.
            </>
          )}
        </div>
      )}
      {justPaid && active && (
        <div className="notice ok">
          Your {firm.plan === 'founding' ? 'Founding' : 'Monthly'} plan is active. Everything you record from here on is added to the evidence chain.
        </div>
      )}
      {justPaid && active && (
        <div className="notice next-steps" role="note">
          <b>What happens next.</b>{' '}
          {firm.plan === 'founding' ? (
            <>
              We email you within one business day to schedule your setup call. In week one, send us your website and up to 25
              social posts or ads and we log them as your first reviews, load your calendar and vendor list, and draft your
              compliance manual from your answers. Start now with the <Link to="/app/policies">setup questionnaire</Link>; the 14-day binder
              guarantee runs from when you finish it and send your materials.
            </>
          ) : (
            <>
              Start with the <Link to="/app/policies">policies questionnaire</Link> and your firm profile, then review your home
              page. The checklist below walks you through it.
            </>
          )}
        </div>
      )}

      {active && <FirstRun firm={firm} reviews={rev.data} promoters={prom.data} vendors={vend.data} calendar={cal.data} />}

      <div className="plan-strip">
        <span>
          <span className="label">Plan</span>
          {firm.plan === 'none' ? (
            <Link to="/app/billing">None yet · choose one</Link>
          ) : (
            <>
              {firm.plan === 'founding' ? 'Founding, $1,990 a year, price locked' : 'Monthly, $249 a month'}
              {firm.plan_renews_at && <span className="muted"> · renews {fmtDate(firm.plan_renews_at)}</span>}
            </>
          )}
        </span>
        <span>
          <span className="label">Registration</span>
          {firm.registration === 'sec' ? 'SEC' : 'State'}
          {firm.crd ? <span className="muted"> · CRD {firm.crd}</span> : null}
        </span>
        <span>
          <span className="label">Fiscal year end</span>
          {fmtDate(`2026-${firm.fiscal_year_end}`, { day: 'numeric', month: 'short' })}
        </span>
      </div>

      <div className="stat-row">
        <Link to="/app/reviews" className="stat">
          <span className="n">{rev.data ? open.length : '·'}</span>
          <span className="label">Reviews awaiting a decision</span>
        </Link>
        <Link to="/app/reviews" className="stat">
          <span className="n">{rev.data ? decided90 : '·'}</span>
          <span className="label">Decided in the last 90 days</span>
        </Link>
        <Link to="/app/promoters" className={'stat' + (promoterGaps ? ' alarm' : '')}>
          <span className="n">{prom.data ? promoterGaps : '·'}</span>
          <span className="label">Paid promoters without an agreement</span>
        </Link>
        <Link to="/app/vendors" className="stat">
          <span className="n">{vend.data ? vendorsDue : '·'}</span>
          <span className="label">Vendor reviews overdue</span>
        </Link>
      </div>

      <div className="dash-grid">
        <section className="panel">
          <header className="panel-head">
            <h2>Next deadlines</h2>
            <Link to="/app/calendar">Calendar</Link>
          </header>
          {cal.loading && !cal.data ? (
            <Skeleton rows={5} />
          ) : (
            <>
              <LoadError error={cal.error} status={cal.status} onRetry={cal.reload} what="deadlines" />
              {upcoming.length === 0 && !cal.error && (
                <p className="muted pad">
                  Nothing outstanding. If that looks wrong, check the <Link to="/app/settings">firm profile</Link>: the calendar is built from it.
                </p>
              )}
              <ul className="rows">
                {upcoming.map((c) => {
                  const due = dueLabel(c.due_date);
                  return (
                    <li key={c.id}>
                      <span className="date-col">{fmtDate(c.due_date, { day: 'numeric', month: 'short' })}</span>
                      <span className="grow">
                        {c.title}
                        {c.approximate && <span className="tag" style={{ marginLeft: 8 }}>approx.</span>}
                      </span>
                      <span className={'due ' + due.tone}>{due.text}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <section className="panel">
          <header className="panel-head">
            <h2>Open reviews</h2>
            <Link to="/app/reviews">All reviews</Link>
          </header>
          {rev.loading && !rev.data ? (
            <Skeleton rows={3} />
          ) : (
            <>
              <LoadError error={rev.error} status={rev.status} onRetry={rev.reload} what="reviews" />
              {open.length === 0 && !rev.error && (
                <p className="muted pad">
                  Nothing waiting. <Link to="/app/reviews/new">Start a review</Link> before the next piece of marketing goes out.
                </p>
              )}
              <ul className="rows">
                {open.slice(0, 6).map((r) => {
                  const high = r.findings.filter((f) => f.severity === 'high').length;
                  return (
                    <li key={r.id}>
                      <Link className="grow row-link" to={`/app/reviews/${r.id}`}>
                        {r.title}
                        <small>
                          {CHANNELS.find((c) => c.value === r.channel)?.label} · opened {fmtDate(r.created_at, { day: 'numeric', month: 'short' })}
                        </small>
                      </Link>
                      {high > 0 ? <span className="sev high">{high} high</span> : <span className="tag">{r.findings.length} findings</span>}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <section className="panel chain-panel">
          <header className="panel-head">
            <h2>Evidence chain</h2>
            <Link to="/app/evidence">Open</Link>
          </header>
          {ver.loading && !ver.data ? (
            <p className="loading" role="status">
              <span className="spinner" aria-hidden="true" /> Checking every link in the chain
            </p>
          ) : ver.data ? (
            <div className={'chain-status ' + (ver.data.ok ? 'ok' : 'bad')}>
              <span className="chain-mark" aria-hidden="true">{ver.data.ok ? '✓' : '!'}</span>
              <div>
                <b>{ver.data.ok ? 'Intact' : `Broken at event ${ver.data.broken_at}`}</b>
                <span>
                  {ver.data.length} events, each linked to the one before. Checked {fmtDateTime(new Date().toISOString())}.
                </span>
              </div>
              <button className="button small outline" onClick={ver.reload} disabled={ver.loading}>
                {ver.loading ? 'Checking…' : 'Verify again'}
              </button>
            </div>
          ) : (
            <ErrorLine>{ver.error}</ErrorLine>
          )}
          <p className="muted pad small">
            Changing or back-dating any record would break every link after it. The exam binder carries this result.
          </p>
        </section>

        <section className="panel chain-panel">
          <header className="panel-head">
            <h2>Exam readiness</h2>
            <Link to="/app/export">Exam binder</Link>
          </header>
          <p className="muted small" style={{ margin: '0 0 6px' }}>
            What a typical first document request would find in Plumb today. Gaps first.
          </p>
          <ReadinessList compact />
        </section>
      </div>
    </>
  );
}
