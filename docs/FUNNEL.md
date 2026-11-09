# Plumb funnel and conversion tracking

First-party and privacy-respecting. There are no cookies and no third-party scripts. IP addresses
and user agents are not stored, and nothing typed into a form is sent. Browsers with Do Not Track
or Global Privacy Control turned on send nothing.

## How it works

- **Browser:** `frontend/src/track.ts` sends `track(name, props)` as a `POST /api/events`
  (`fetch` with `keepalive` and the CSRF header).
  - `visit` is a random id kept in `sessionStorage`. It ends when the tab closes.
  - `src` is the campaign tag. It is taken from `?src=` (plus `&t=` for the email touch, giving
    for example `email.t2`) or from `?utm_source=`, and kept for that tab.
  - Only the path is sent, never the query string. Only the referrer's host is stored.
- **Server:** `backend/app/funnel.py` holds `record()` for server-side events.
  - Events go to the `funnel_events` table (migration `0002`).
  - Unknown event names are dropped. Props are allowlisted (`ALLOWED_PROPS`) and clipped.
  - The endpoint is rate limited to 300 events an hour per hashed IP.
- **Report emails:** "Email me this report" requests go to `report_requests`, which holds the
  scan id, the email address and whether the email was sent. This is the only funnel table that
  holds personal data, and it exists because the person asked for the email.
- **Reading the funnel:**
  - `cd backend && uv run python scripts/funnel.py 30` runs locally.
  - Run it with `DATABASE_URL=<prod url>` for production.

## Events

| Event | Where | Props | Meaning |
|---|---|---|---|
| `landing_view` | client, `/` | | Front page viewed |
| `pricing_view` | client, `/pricing` | | Pricing page viewed |
| `guide_view` | client, `/guides`, `/guides/:slug` | `where`: `guides` or `guide:<slug>` | Guide index or a guide viewed (`ref` shows the search engine) |
| `check_view` | client, `/check` | `from`: prefilled or blank | Check page opened (prefilled = link from an email or audit) |
| `check_started` | client | `from`: link or form | A check was started |
| `scan_created` | server | `scan` | Backend accepted a scan |
| `scan_finished` | server | `scan`, `findings`, `high`, `crs` | Scan done. `crs` = Form CRS link found |
| `report_viewed` | client, `/r/:id` | `scan`, `findings`, `high`, `medium`, `low`, `crs` | Finished report seen |
| `report_cta` | client | `cta`: signup, founding, call, pricing, demo, ask, checklist, social, binder, signup_bottom, call_bottom, social_bottom, binder_bottom, security, print, paste_fix_copy, hero_demo, demo_signup, demo_check, demo_ask | Which next step was clicked. Call links on the report also send `call_cta` |
| `report_emailed` | client and server | `scan`, `ok` | "Email me this report" used. Server `ok` = mail actually sent |
| `demo_view` | client, `/demo` | `from` | Sample record viewed |
| `security_view` | client, `/security` | | Security page viewed |
| `vq_download` | client | | Vendor due-diligence answers downloaded |
| `contact_click` | client | `where` | A mailto link was clicked (pricing, landing, security) |
| `plan_click` | client | `plan`, `where` | A plan button was clicked on a pricing section |
| `signup_started` | client, `/signup` | `plan`, `from`, `scan` | Signup form shown. `from=report` plus `scan` ties it to a report |
| `signup_completed` | client | `plan`, `from`, `scan`, `firm` | Account created (browser side) |
| `account_created` | server | `from`: roster or typed (`firm_id` column) | Account created (server side) |
| `plan_view` | client, `/app/billing` | `plan` | Plan picker shown to an unpaid firm |
| `checkout_started` | client | `plan` | A pay button was clicked |
| `checkout_created` | server | `plan` | Stripe Checkout session created |
| `checkout_returned` | client | `status=cancel` | Came back from Stripe without paying |
| `paid` | server (Stripe webhook) | `plan` | `checkout.session.completed` with payment |
| `refunded` / `canceled` | server (webhook) | `plan` | Full refund or subscription ended |

## The funnel to watch

```
email sent (count from the sending tool, by touch)
  -> check_view{src=email.t2} / demo_view{src=email.t3}
  -> scan_finished -> report_viewed -> report_cta{signup}
  -> signup_started -> account_created -> plan_view -> checkout_started -> paid
```

The admin endpoint also drops every event from a browser tab that signed up an internal firm
(`smoke+`, `livecheck+`, `sample+`), so a walk-through on production does not count as a visitor
(`excluded_internal_visits`).

Joins:
- A report and a signup join on `scan`.
- A signup and a payment join on `firm_id`.
- One tab's steps join on `visit`.

Campaign links use `src=email&t=<touch>` for emails and `src=audit` for the one-page audits, so
`scripts/funnel.py` can split results by touch.

## What to decide from it

- **Check to report.** If `check_started` is much higher than `scan_finished`, scans are failing
  (sites blocking the reader, or timeouts).
- **Report to signup.** Compare `report_cta` and `signup_started` between reports with findings
  and reports without. About 2 in 3 reports have no finding, so the no-finding version of the
  next step is the one to iterate on.
- **Signup to paid.** If `plan_view` is well above `checkout_started`, the price or the
  no-trial rule is the blocker. Look at `checkout_returned{cancel}`.
- **Sample record.** Watch `demo_view` against `signup_started` with `from=demo`.
