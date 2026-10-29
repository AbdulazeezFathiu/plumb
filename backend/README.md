# Plumb backend

FastAPI + SQLAlchemy 2 + Alembic. The contract is `../SPEC.md` (with the pricing changes noted
below). Plumb is a record-keeping tool, not legal advice.

## Run locally

```bash
cd backend
uv venv && uv sync            # Python 3.12+
cp .env.example .env          # optional; defaults work for local dev
uv run uvicorn app.main:app --reload --port 8000
```

Outside production, startup applies Alembic migrations and loads the SEC roster into the
`roster` table if it is empty. API docs: http://localhost:8000/docs (hidden when `ENV=production`).

Tests: `uv run pytest -q`

## Deploy

1. Set env vars (see `.env.example`). Required in production: `ENV=production`, `SESSION_SECRET`,
   `DATABASE_URL` (Postgres; `postgres://` URLs are accepted), `APP_BASE_URL`.
2. Run migrations + roster load once per deploy: `uv run python scripts/migrate.py`
   (idempotent). Production never migrates at request time.
3. Vercel: one project serves the frontend and this API on the same origin via Vercel Services
   (`../vercel.json`, service `api`, entrypoint `app.main:app`, `/api/*` routed here). Full steps
   and the env var list: `../docs/DEPLOY.md`. On Vercel, public scans run inline in the request
   (`SCAN_MODE=inline`), client IPs come from Vercel's forwarding headers, and the roster loads
   lazily on the first `/api/firms/search`. `requirements.txt` is generated with
   `uv export --no-dev --no-hashes --format requirements-txt > requirements.txt`.
4. Stripe webhook endpoint: `POST /api/stripe/webhook`, events `checkout.session.completed`,
   `customer.subscription.created|updated|deleted`, `charge.refunded`.

## Test-only settings

- `NETGUARD_ALLOW_HOSTS` (comma list of `host` or `host:port`): lets the SSRF guard fetch these
  hosts, e.g. `127.0.0.1:8799` for the end-to-end suite's fixture website (`../e2e/`). It is
  ignored entirely when `ENV=production`. Never set it on a deployed environment.

## Conventions the frontend relies on

- Session cookie `plumb_session` (httpOnly, SameSite=Lax, Secure in production).
- Every POST/PATCH/DELETE under `/api/` must send `X-Requested-With: plumb` (403 otherwise),
  except `/api/stripe/webhook` and the public `/api/scan`.
- Errors are always `{"detail": "<string>"}`. Timestamps are ISO 8601 UTC with `Z`.
- 401 = not signed in. 402 = no active plan (writes only; reads and export always work).
  409 = conflict (decided review, duplicate, founding places taken). 429 = rate limited.
- `GET /api/auth/me` returns `{user, firm, plan, plan_status, current_period_end, can_write}`;
  route to plan selection when `can_write` is false.

## Pricing model (supersedes SPEC.md)

No free trial. A new firm has plan `none`; writes return 402 until Stripe reports the
subscription `active` or `trialing`. Plans: `monthly` ($249/mo) and `founding` ($1,990/yr,
first `FOUNDING_SEATS_LIMIT` firms). `GET /api/pricing` (public) returns
`{monthly_usd, founding_usd_per_year, founding_remaining, guarantee_days}`. The 30-day guarantee is
refunded by hand in Stripe; a full `charge.refunded` sets `plan_status=refunded` (access off).
Billing history lives in `billing_events`, never in the compliance evidence chain.

## Data integrity

- **Evidence chain** (`app/evidence.py`): every write to reviews, decisions, promoters, vendors,
  deadlines and the firm profile appends an event in the same transaction:
  `hash = sha256(prev_hash + canonical_json({firm_id, seq, kind, payload, created_at}))`,
  `canonical_json = json.dumps(sort_keys=True, separators=(",", ":"))`, genesis `prev_hash` is 64
  zeros. Appends lock the firm row; `(firm_id, seq)` is unique. The firm row stores the chain head
  so truncation is detected. `GET /api/evidence/verify` recomputes the chain and cross-checks live
  review content and decisions against it: `{ok, length, head, broken_at?, reason?, mismatches}`.
- Evidence rows are append-only in the ORM and, on Postgres, by a database trigger.
- A decided review can never change (409; also enforced by an ORM guard and a conditional
  UPDATE so concurrent decisions cannot both win). A new version is a new review with
  `supersedes_id`. Promoters and vendors are archived, never deleted.
- The export ZIP includes `verify_chain.py`, a standard-library verifier an examiner can run.

## Cost and abuse guards

- Public scan: 5/hour/IP, `PUBLIC_SCAN_DAILY_CAP` per UTC day, never uses the LLM unless
  `ENABLE_LLM_PUBLIC_SCAN=true`.
- In-app reviews use the LLM only with `ANTHROPIC_API_KEY`, at most `LLM_REVIEWS_PER_FIRM_MONTH`
  per firm per month, then deterministic-only.
- SSRF (`app/netguard.py`): scheme/port/credential checks, every resolved IP must be public, and
  the crawler's fetch re-checks every request and redirect hop.
- Login: 10 failures per email / 30 per IP per 15 min. Password reset tokens: 1 hour, single use,
  stored as HMACs; reset signs out all sessions.

## Layout

```
app/main.py            app factory, CSRF + error handling, CORS
app/routers/           auth, public (health, pricing, roster search, scan), records, billing
app/models.py          ORM models + immutability guards
app/evidence.py        hash chain append/verify
app/calendar.py        pure deadline generation
app/export.py          exam binder ZIP
app/netguard.py        SSRF guard
app/review_adapter.py  thin adapter over app/rules (rules engine, separate package)
app/extract.py         PDF/DOCX/image/HTML text extraction
app/roster.py          SEC roster load + search
alembic/               migrations (0001 = full schema)
scripts/               build_roster.py, migrate.py
```
