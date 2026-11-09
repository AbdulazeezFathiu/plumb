# Deploying Plumb (Vercel, one project, same origin)

Live at https://plumbcompliance.com. This is the procedure for each deploy.

**Migration `0007`** (6 Nov 2026, trust and security): two-step sign-in columns on `users`
(`mfa_secret`, `mfa_pending_secret`, `mfa_enabled_at`, `mfa_last_step`), table `mfa_recovery_codes`; firm settings
`require_mfa`, `fingerprint_email`, `fingerprint_last_seq`, `fingerprint_last_sent_at`; tables `fingerprint_emails` and
`cron_runs`; `firms.ai_prereview` server default becomes false (new firms start with AI processing off; existing firms keep
their value). Additive: run it before promoting the release that needs it. New Production env vars, already set on the
project: `CRON_SECRET`, `BACKUP_ENCRYPTION_KEY` (both sensitive) and `BLOB_READ_WRITE_TOKEN` (from the connected private Blob
store `plumb-backups`). The daily cron (`vercel.json`, `0 7 * * *`) calls `GET /api/cron/daily`: nightly encrypted backup
and the daily fingerprint email. See docs/BACKUP.md. Operator copy of the secrets: `~/.config/plumb/backup.env`.

**Book a call, slot picker** (6 Nov 2026, migration `0008`, table `call_bookings`, additive): /call lists open
15-minute slots from `CALL_AVAILABILITY` (default `Mon-Thu 15:00-19:00 Africa/Lagos`; windows separated by `;`, e.g.
`Mon,Wed 09:00-11:00 Europe/London; Fri 14:00-16:00 America/New_York`), from `CALL_LEAD_BUSINESS_DAYS` (1) business
days ahead for `CALL_HORIZON_DAYS` (21). The visitor and `CALL_ALERT_EMAILS` get an `.ics` invitation (organizer
hello@plumbcompliance.com) and a cancel link (`/call?cancel=<token>`); cancelling sends a CANCEL invite and frees the
slot. Failed alerts are retried on the next booking or request and by `app.booking.run_call_digest(db)` (daily job),
which also emails hello@ a digest of anything still unalerted and the calls in the next 24 hours. A booking with
TEST in the name or email is marked `is_test` and left out of the funnel; remove it after a live check with
`curl -X POST https://plumbcompliance.com/api/admin/call-bookings/delete-test -H "Authorization: Bearer $ADMIN_FUNNEL_TOKEN" -H "X-Requested-With: plumb" -H "Content-Type: application/json" -d '{"email":"<the address used>"}'`
(only TEST rows are ever deleted). An unreadable `CALL_AVAILABILITY` is logged and the page offers only the request form.

**Migration `0006`** (6 Nov 2026): `firms.ai_prereview` (boolean, default true), the per-firm switch for the optional AI
pre-review of in-app reviews; additive, applied by AUTO_MIGRATE.

**Admin funnel** (6 Nov 2026): `GET /api/admin/funnel?days=N` with `Authorization: Bearer $ADMIN_FUNNEL_TOKEN` returns
the counts from `scripts/funnel.py` (no personal data; smoke+/livecheck+ firms and TEST call requests excluded). The token
is a Production env var on Vercel; the operator's copy lives outside the repo. Unset = endpoint off (404).

**Sample exam binder**: `frontend/public/sample-binder.pdf` (served at /sample-binder.pdf) and
`frontend/src/content/sample-record.json` (what /demo and the landing chain log show) are rebuilt together for a fictional
firm with `cd backend && uv run python scripts/sample_binder.py` (six months of history on a simulated clock, fixed dates,
deterministic); rerun it when the binder layout or copy changes and commit both files. `tests/test_sample_record.py`
fails if they disagree.

**Migration `0004`** (6 Nov 2026): `call_requests` table for the Book-a-call form; additive, applied by AUTO_MIGRATE.

**Legal entity:** the contracting party, address and governing law on /terms, /privacy, /dpa, /vendor-review and /about live in `frontend/src/legal.ts` (placeholders until incorporation).

**Earlier migration:** `0003` (vendor 72-hour notice evidence; firm `private_fund_aum_150m`,
`sole_access_person`, `profile_updated_at`). It is additive: run it before promoting the release
that needs it, and the release before it keeps working on the migrated database. After deploying,
firms' calendars pick up the corrected IARD dates and Form PF / code of ethics rules the next time
their profile is saved or "Regenerate calendar" is pressed; to refresh every firm at once run
`DATABASE_URL=<unpooled> uv run python -c "from app.db import SessionLocal; from app.models import Firm; from app.services import regenerate_calendar; s=SessionLocal(); [regenerate_calendar(s, f, actor='system') for f in s.query(Firm).all()]; s.commit()"`
from `backend/` (each regeneration is recorded in that firm's evidence chain).

## Shape

One Vercel project, built from the repo root, using **Vercel Services** (`vercel.json` at the
root):

| Service | Root        | What it is                                  | Public routes |
|---------|-------------|---------------------------------------------|---------------|
| `web`   | `frontend/` | Vite + React static build (`dist/`), SPA    | everything not under `/api/` |
| `api`   | `backend/`  | FastAPI (`app.main:app`), one Python function on Fluid compute | `/api/*` |

The browser only ever talks to one origin (`https://plumbcompliance.com`), so the session cookie
(`plumb_session`, httpOnly, SameSite=Lax, Secure in production) and the CSRF header
(`X-Requested-With: plumb`) work without CORS. The backend receives the full path (`/api/...`);
its routes already carry the `/api` prefix, so no path stripping is configured.

`backend/api/index.py`, `backend/vercel.json` and `frontend/vercel.json` from the first build are
superseded by the root `vercel.json` and were removed.

Production database: Postgres (Neon via the Vercel Marketplace). Local dev and the e2e suite use
sqlite; the e2e suite has also been run green against Postgres 16 (`E2E_DATABASE_URL`).

## One-time setup

1. **Create the project.** Import the Git repository in Vercel (or `vercel link` from the repo
   root). Leave Root Directory as the repo root and Framework Preset as "Services" / Other: the
   root `vercel.json` owns the build. Python 3.12 comes from `backend/.python-version`;
   dependencies from `backend/pyproject.toml` + `uv.lock` (`requirements.txt` is kept in sync).
2. **Database.** Vercel dashboard > Storage > Marketplace > **Neon** > connect to this project
   (or `vercel integration add neon`). It injects `DATABASE_URL` (pooled, `-pooler` host) and
   `DATABASE_URL_UNPOOLED`. Enable Neon preview branches so Preview deployments get their own
   database branch, never production's. The app accepts `postgres://` / `postgresql://` URLs and
   turns off psycopg prepared statements, so the pooled URL is safe to use at runtime.
3. **Environment variables** (Production; set Preview separately, see below):

   | Variable | Value | Notes |
   |----------|-------|-------|
   | `ENV` | `production` | Hides `/docs`, turns on Secure cookies, disables test settings. |
   | `APP_BASE_URL` | `https://plumbcompliance.com` | Used for Stripe return URLs, reset links, CORS. No trailing slash. |
   | `SESSION_SECRET` | 64+ random chars (`openssl rand -hex 32`) | Required; the app refuses to start without it in production. |
   | `DATABASE_URL` | from the Neon integration | Pooled endpoint. |
   | `STRIPE_SECRET_KEY` | `sk_live_...` (or the sandbox `sk_test_...` until launch) | |
   | `STRIPE_PRICE_MONTHLY` | `price_...` ($249/month recurring) | |
   | `STRIPE_PRICE_FOUNDING` | `price_...` ($1,990/year recurring) | |
   | `STRIPE_WEBHOOK_SECRET` | `whsec_...` from step 5 | Without it the webhook answers 503 and plans never activate. |
   | `FOUNDING_SEATS_LIMIT` | `20` | Default 20 (founding offer: first 20 firms). |
   | `FOUNDING_CLOSES` | `2026-11-30` | Last day (US Eastern) of founding pricing; default 2026-11-30, empty = no deadline. Keep `SITE.foundingCloses` in `frontend/src/seo.ts` in step. |
   | `CALL_ALERT_EMAILS` | comma list | Who gets "Book a call" alerts. Default hello@ plus the founder's Gmail. |
   | `RESEND_API_KEY` | `re_...` | Password-reset mail. Without it, mail is only logged. |
   | `MAIL_FROM` | `Plumb <noreply@mail.plumbcompliance.com>` | Must be a verified Resend sending domain. |
   | `ANTHROPIC_API_KEY` | optional | Enables the labelled LLM pass on in-app reviews. Deterministic checks work without it. |
   | `LLM_REVIEWS_PER_FIRM_MONTH` | `200` | Per-firm monthly LLM cap. |
   | `ENABLE_LLM_PUBLIC_SCAN` | `false` | Keep false: the free check stays free to run. |
   | `PUBLIC_SCAN_DAILY_CAP` | `300` | Global free-check cap per UTC day. |
   | `CALL_AVAILABILITY` | `Mon-Thu 15:00-19:00 Africa/Lagos` | Weekly bookable times on /call (see "Book a call" above). Optional. |
   | `CALL_HORIZON_DAYS` / `CALL_LEAD_BUSINESS_DAYS` | `21` / `1` | How far ahead slots are shown; minimum notice. Optional. |
   | `ADMIN_FUNNEL_TOKEN` | 64 random hex chars | Bearer token for `GET /api/admin/funnel`. Never commit it. |
   | `SCAN_RATE_PER_HOUR` | `5` | Per-IP free-check limit. |
   | `CRON_SECRET` | 64 random hex chars | Vercel Cron sends it as `Authorization: Bearer`. Unset = `/api/cron/daily` is 404. |
   | `BACKUP_ENCRYPTION_KEY` | base64 of 32 random bytes | Nightly backup encryption key (docs/BACKUP.md). Operator keeps a copy offline. |
   | `BLOB_READ_WRITE_TOKEN` | from the Blob store | Injected when the private store `plumb-backups` is connected to the project. |

   Set automatically on Vercel, do not set by hand: `VERCEL` (makes scans run inline and trusts
   Vercel's forwarded client IP), `AUTO_MIGRATE` (defaults to off on Vercel).

   **Never set** `NETGUARD_ALLOW_HOSTS` on any deployed environment. It is a test-only SSRF
   allowance for the local e2e fixture site and is ignored when `ENV=production`, but Preview
   deployments do not run with `ENV=production` unless you set it, so leave it unset everywhere.

   Preview environment: same list with `ENV=production`, Stripe **sandbox** keys and prices, a
   separate `SESSION_SECRET`, a separate Stripe webhook secret, and `APP_BASE_URL` set to the
   stable preview alias you use for testing (Stripe return URLs need a real host).

4. **Migrate the database** (once now, then whenever `backend/alembic/versions/` changes; it is
   idempotent and also loads the 17k-row SEC roster):

   ```bash
   cd backend
   vercel env pull .env.production --environment=production   # or export the URL by hand
   DATABASE_URL="$DATABASE_URL_UNPOOLED" uv run python scripts/migrate.py
   rm .env.production
   ```

   Use the **unpooled** URL for migrations (DDL and the append-only trigger on
   `evidence_events`). Production never migrates at request time. Run it before promoting a
   deployment whose code needs the new schema.

5. **Stripe webhook.** Stripe Dashboard > Developers > Webhooks > Add endpoint:
   `https://plumbcompliance.com/api/stripe/webhook`, events:
   `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`.
   Copy its signing secret into `STRIPE_WEBHOOK_SECRET` and redeploy. The endpoint is exempt from
   the CSRF header and verifies the `Stripe-Signature` header instead.
   Also enable the Customer Portal (Settings > Billing > Customer portal) so "Manage billing"
   works, with cancellation allowed.
6. **Domain.** Add `plumbcompliance.com` (and `www` redirecting to it with 308, set 6 Nov 2026) to the project. Mail is
   sent from a subdomain (`mail.plumbcompliance.com`) set up in Resend, not from the apex.

## Each deploy

```bash
# from the repo root
cd backend && uv run pytest -q && cd ..
cd frontend && npx tsc --noEmit && npm run build && cd ..
cd e2e && npm install && npx playwright test && cd ..   # real stack, Stripe sandbox
# if there is a new migration:
#   (cd backend && DATABASE_URL=<unpooled> uv run python scripts/migrate.py)
git push            # Git integration builds a Preview; promote it, or:
vercel --prod       # CLI deploy from the repo root
# after production is live: tell IndexNow (Bing etc.) the pages changed
cd frontend && node scripts/indexnow.mjs && cd ..   # --dry-run to preview; or pass paths
```

The frontend build fails if any page's meta description is over 155 characters, if a home-page guide link points
at a missing guide, or if `vercel.json` stops covering a route in `src/App.tsx` (`scripts/check-routes.mjs`, also
runnable alone). Search Console and Bing setup: `docs/SEARCH_CONSOLE.md`.

## Smoke test after deploying

1. `GET https://plumbcompliance.com/api/health` returns `{"ok": true, ...}`.
2. `GET /api/pricing` shows `founding_remaining`.
3. `/` loads, deep links such as `/app/reviews` load (SPA rewrite), `/docs` is 404 (production).
   Unknown paths are a real 404: `curl -s -o /dev/null -w '%{http_code}' https://plumbcompliance.com/nonexistent`
   prints `404` (dist/404.html; only the routes listed in `vercel.json` get `spa.html`), and
   `https://www.plumbcompliance.com/` answers `308` to the apex (a Vercel domain setting, not vercel.json).
4. Run a free check on a real adviser site; the report opens at `/r/<id>`.
5. Sign up, choose a plan, pay with the real card (or the sandbox in Preview), confirm the
   dashboard goes from "Waiting for Stripe to confirm" to "plan is active" within seconds (the
   webhook). In Stripe, check the webhook delivery returned 200.
6. Create a review, decide it, verify the chain, download the binder and run
   `python3 verify_chain.py` in the unzipped folder.
7. Refund that test payment in Stripe (`charge.refunded` sets `plan_status=refunded`).

## Region and latency

Checked 30 Oct 2026 through the Vercel API: the project's function region is **iad1**
(`resourceConfig.functionDefaultRegions = ["iad1"]`, Washington, D.C.) and the Neon store for this
project (`neon-cyan-flame`) is also **iad1** (AWS us-east-1). They match, so each database query is
an in-region hop; keep them together if either is ever moved (Vercel: Project Settings > Functions >
Region; Neon: the region is fixed when the database is created). `vercel.json` does not pin a
region, so the project setting is the source of truth.

Measured from Europe (edge fra1 to function iad1): warm API calls about 0.55 s end to end, the first
call after idle about 5 s. Most of that cold start is the Python function booting plus Neon's
Free plan scaling the database to zero after 5 minutes idle; importing the app itself takes about
0.5 s. To remove it: on a paid Neon plan turn off scale to zero for the production branch, or keep it
warm with a Vercel cron hitting `/api/health` every few minutes (needs a plan with sub-daily crons).
The project is on the Hobby plan (daily crons only), and an always-warm database would also use up
Neon Free's compute hours, so instead the browser wakes the API: every public page calls
`/api/health` once on arrival (`frontend/src/warm.ts`, at most every 4 minutes per tab), and the
visitor is reading while the function and the database wake.

Every authenticated request reads session, user, membership and firm in one joined query
(`app/deps.py`), so a page's API calls each pay one database round trip for auth, not four.

## Fonts and caching

Michroma is self-hosted at `/fonts/michroma-latin.woff2` (OFL), preloaded from `index.html`, with a
metric-matched fallback in `styles/base.css`; there are no Google Fonts requests. `/fonts/*` is
cached for a year; hashed `/assets/*` are immutable.

## Limits worth knowing

- The API is one function with `maxDuration: 180` s; a public scan of 8 pages runs inline and is
  capped at 120 s by the app.
- Uploads: the app allows 10 MB (`MAX_UPLOAD_BYTES`), but Vercel's request body limit for
  functions is about 4.5 MB (check the current limit), so the frontend refuses files over 4 MB
  with a plain message. If advisers need bigger uploads, move them to Vercel Blob client uploads.
- The roster file `backend/app/data/roster.csv.gz` is bundled via `includeFiles`.
