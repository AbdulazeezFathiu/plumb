/* First-run checklist, shown on the dashboard once a plan is active. Each step ticks
   itself off from the firm's real records, so it never asks for something already done:
     1. firm profile saved             (firm.profile_updated_at)
     2. a website review opened        (a review on the "website" channel)
     3. awards/testimonials registered (a promoter entry, or "we use none")
     4. vendors added                  (a vendor entry)
     5. calendar checked               (calendar opened, or an item completed)
   "We use none" and "calendar opened" are per-browser notes (localStorage); the rest is data. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { CalendarItem, Firm, Promoter, Review, Vendor } from '../../api';

const key = (firm: Firm, what: string) => `plumb-${what}-${firm.id}`;
function getFlag(k: string): boolean {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
}
function setFlag(k: string) {
  try {
    localStorage.setItem(k, '1');
  } catch {
    /* storage blocked: the step just stays open */
  }
}

/** Called by the calendar page so step 5 ticks when the calendar has been looked at. */
export function markCalendarSeen(firm: Firm) {
  setFlag(key(firm, 'cal-seen'));
}

interface Props {
  firm: Firm;
  reviews: Review[] | null;
  promoters: Promoter[] | null;
  vendors: Vendor[] | null;
  calendar: CalendarItem[] | null;
}

export function FirstRun({ firm, reviews, promoters, vendors, calendar }: Props) {
  const [noPromoters, setNoPromoters] = useState(() => getFlag(key(firm, 'no-promoters')));
  const [hidden, setHidden] = useState(() => getFlag(key(firm, 'first-run-hidden')));
  if (hidden || getFlag(key(firm, 'first-run-complete'))) return null;
  if (!reviews || !promoters || !vendors || !calendar) {
    // Hold the list's space while the records load, so the dashboard does not jump.
    return <section className="first-run first-run-loading" aria-busy="true" aria-label="Loading your checklist" />;
  }

  const steps = [
    {
      id: 'profile',
      done: !!firm.profile_updated_at,
      title: 'Check your firm profile',
      why: 'Registration, fiscal year end and a few yes/no questions decide which deadlines you get.',
      action: <Link className="button small" to="/app/settings">Open profile</Link>,
    },
    {
      id: 'website',
      done: reviews.some((r) => r.channel === 'website'),
      title: 'Review your website home page',
      why: 'It is the first thing an examiner reads. Paste its address; Plumb keeps exactly what it read.',
      action: <Link className="button small" to="/app/reviews/new?source=url">Review home page</Link>,
    },
    {
      id: 'promoters',
      done: promoters.length > 0 || noPromoters,
      title: 'Add any awards, ratings or testimonials',
      why: 'Anything your marketing quotes or shows goes in the register, with what was paid and the disclosure.',
      action: (
        <>
          <Link className="button small" to="/app/promoters">Open register</Link>
          <button
            className="button link"
            type="button"
            onClick={() => {
              setFlag(key(firm, 'no-promoters'));
              setNoPromoters(true);
            }}
          >
            We use none
          </button>
        </>
      ),
    },
    {
      id: 'vendors',
      done: vendors.length > 0,
      title: 'Add the vendors that hold client information',
      why: 'Custodian, CRM, email and archiving first. Reg S-P asks how each will tell you of a breach.',
      action: <Link className="button small" to="/app/vendors">Add vendors</Link>,
    },
    {
      id: 'calendar',
      done: getFlag(key(firm, 'cal-seen')) || calendar.some((c) => !!c.completed_at),
      title: 'Look over your compliance calendar',
      why: 'Built from your profile for the next 15 months. Complete each item with a note when it is done.',
      action: <Link className="button small" to="/app/calendar">Open calendar</Link>,
    },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) {
    setFlag(key(firm, 'first-run-complete'));
    return null;
  }

  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <div className="first-run-head">
        <h2 id="first-run-title">Get your record started</h2>
        <span className="count">
          {done} of {steps.length} done
        </span>
      </div>
      <p className="first-run-lede">Five short steps. Each one ticks itself off when it is done; about 20 minutes in all.</p>
      <ol>
        {steps.map((s, i) => (
          <li key={s.id} className={s.done ? 'done' : ''}>
            <span className="tick" aria-hidden="true">
              {s.done ? '✓' : i + 1}
            </span>
            <div>
              <span className="fr-title">
                {s.title}
                {s.done && <span className="sr-only"> (done)</span>}
              </span>
              {!s.done && <span className="fr-why">{s.why}</span>}
            </div>
            {!s.done && <div className="fr-act">{s.action}</div>}
          </li>
        ))}
      </ol>
      <div className="first-run-foot">
        <button
          className="button link"
          type="button"
          onClick={() => {
            setFlag(key(firm, 'first-run-hidden'));
            setHidden(true);
          }}
        >
          Hide this list
        </button>
      </div>
    </section>
  );
}
