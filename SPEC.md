# Plumb — spec

Domain: plumbcompliance.com (bought by Subomi 30 Oct; useplumb.io dropped). App + API on the same origin (Vercel), mail from a subdomain.

Plumb keeps the compliance record for the one-to-five person SEC- or state-registered investment
adviser (RIA), where the owner is also the Chief Compliance Officer. Plumb means true, exactly
vertical: the record is straight, dated and checkable.

Source research: `~/Desktop/research/reports/B2B niche search 2026.md`.

## Who it is for

- Owner-adviser who is also CCO, 1 to 5 staff, retail clients, usually not in XY Planning Network.
- New SEC registrants (about 120 a month) building a compliance programme from scratch, who are
  examined early.
- They pay today: consultants $8k to $15k/yr, RIA in a Box $350 to $900/mo, Smartria $200 to $500/mo.

## What they buy (the product)

Not a website scanner (ChatGPT does that free). The product is the **system of record** an examiner
asks for:

1. **Marketing review log.** Every ad (website page, social post, newsletter, pitch deck, email) gets
   a pre-review against the SEC Marketing Rule (206(4)-1) checklist, then a human decision
   (approve / approve with changes / reject) with notes. Each decision is stored with the exact
   content reviewed (sha256), reviewer, timestamp. Immutable.
2. **Evidence chain.** Every record-changing event is appended to a per-firm hash chain
   (`prev_hash`, `hash = sha256(prev_hash + canonical_json(event))`). The export verifies the chain,
   so the binder proves nothing was back-dated. This is the moat story: "your record, provably
   unedited".
3. **Promoters and ratings register.** Testimonials, endorsements, third-party ratings: who, paid or
   not, written agreement on file and date, disclosure text used, rating date / provider / period.
4. **Compliance calendar.** Generated from firm profile (fiscal year end, SEC vs state, has private
   funds, 13F filer, custody). Each deadline can be completed with an evidence note. Items below.
5. **Vendor register (Reg S-P, in force for small advisers since 3 Jun 2026).** Service providers that
   touch customer info: due diligence date, evidence the provider will notify the firm within 72 hours
   of a breach (`notice_72h_evidence`: contract / vendor terms / attestation / none; 17 CFR
   248.30(a)(5)(i)(B) requires oversight, not a contract), next review date.
6. **Exam binder export.** One ZIP: index.html (printable), CSVs of every register, the review log
   with contents, the hash chain plus a verification result.
7. **Free public website check** (lead magnet and the cold-email hook): paste a URL, Plumb crawls up
   to 8 pages of the adviser's site and reports findings against the 16 Dec 2025 SEC risk alert
   checklist. Shareable result URL.

Pricing (revised 2026-10-29, see docs/unit-economics.md): **no free trial**. The free thing is the
website check. **Founding $1,990/yr prepaid** (first 50 firms, price locked while subscribed) or
**$249/mo**, both paid at signup via Stripe Checkout, with a 30-day money-back guarantee (manual refund).
Cost guards: no LLM on public scans by default, global daily scan cap, per-firm monthly LLM cap.

Disclaimer everywhere it matters: Plumb is a record-keeping tool, not legal advice, and the CCO makes
every decision.

## Rule checklist (rule ids are stable; content lives in backend/app/rules/catalog.py)

Citations: Rule 206(4)-1 (Marketing Rule), SEC Division of Examinations Risk Alert 16 Dec 2025,
Form CRS instructions (Rule 204-5), Rule 204-2 books and records.

General prohibitions:
- `GP-1` untrue statement of material fact / unsubstantiated material claims ("best", "top-rated",
  "#1", "guaranteed", "risk-free", "no risk", "beat the market") with no substantiation.
- `GP-2` benefits without fair and balanced treatment of material risks.
- `GP-3` misleading implication, e.g. "SEC approved/endorsed", "RIA" used after an individual's name,
  implying registration means skill.
- `GP-4` cherry-picked or extracted results without offering full results.

Testimonials and endorsements:
- `TE-1` testimonial/endorsement without clear and prominent disclosure that the person is or is not
  a client.
- `TE-2` no disclosure whether cash or non-cash compensation was paid.
- `TE-3` no disclosure of material conflicts.
- `TE-4` paid promoter (> $1,000 in 12 months) with no written agreement on file (register check).
- `TE-5` client reviews / star ratings embedded from third-party sites (Google, Yelp, Wealthtender,
  etc.) without disclosures, or adoption/entanglement of third-party content.

Third-party ratings:
- `TR-1` rating/award ("Five Star Wealth Manager", "Forbes Best-in-State", "Barron's Top") without
  the date of the rating.
- `TR-2` without the period the rating is based on.
- `TR-3` without the identity of the third party that created it.
- `TR-4` without disclosure of compensation paid to obtain or use it.

Performance:
- `PF-1` gross performance without net performance shown with at least equal prominence.
- `PF-2` portfolio performance without 1, 5 and 10-year periods (or since inception).
- `PF-3` hypothetical / model / backtested performance on a public (mass) website.
- `PF-4` predecessor performance without required disclosures.
- `PF-5` implies the SEC reviewed or approved performance.

Retail disclosures:
- `RD-1` retail-facing firm's website has no prominent link to Form CRS. Applies only to
  SEC-registered advisers: the public check words it as conditional unless the SEC roster (by the
  site's domain) or the site's own text shows SEC registration, and drops it when the site says
  state-registered; in-app URL reviews drop it for firms whose profile says `state`
  (`backend/app/crs.py`).
- `RD-2` no link to Form ADV Part 2 / adviserinfo.sec.gov (best practice, severity low).

Severity: `high` (common deficiency in the Dec 2025 alert), `medium`, `low` (best practice).

## Rules engine interface (backend/app/rules/)

```python
@dataclass
class Finding:
    rule_id: str          # e.g. "TR-1"
    severity: str         # "high" | "medium" | "low"
    title: str            # short plain-English headline
    detail: str           # what is wrong and what to add, 1-3 sentences
    citation: str         # e.g. "Rule 206(4)-1(b)(3); Risk Alert 16 Dec 2025"
    excerpt: str | None   # the offending text, <= 300 chars
    location: str | None  # URL or "paragraph 3"

def review_text(text: str, channel: str = "website", context: dict | None = None) -> list[Finding]
async def scan_site(url: str, max_pages: int = 8) -> ScanResult
# ScanResult: url, pages: list[{url, title, status}], findings: list[Finding],
#             firm_name_guess, emails_found: list[str], form_crs_link: str | None, scanned_at
```

Deterministic first (regex + HTML structure: link text, nearby disclosure text within N chars of the
claim), with an optional LLM pass when `ANTHROPIC_API_KEY` is set (model `claude-haiku-4-5-20251001`
for the scan, `claude-sonnet-5-5` for in-app review) that may add findings or drop false positives,
but deterministic findings never silently disappear: LLM verdicts are labelled. Must run with no key.
Never claims a site is "compliant": the best result reads "no issues found by these checks".

## Compliance calendar (backend/app/calendar.py)

Generated per firm for the next 15 months from: `registration` (sec|state), `fiscal_year_end`
(month/day, default 12-31), `has_retail_clients`, `files_13f`, `has_private_funds`,
`private_fund_aum_150m`, `sole_access_person`, `has_custody`, `iar_ce_state` (bool).

- Annual updating amendment to Form ADV: 90 days after FYE (Rule 204-1).
- Deliver or offer Form ADV Part 2A brochure summary of material changes: 120 days after FYE, if
  the brochure changed materially (Rule 204-3(b)(2)).
- Form CRS (SEC-registered with retail clients only): amend within 30 days of a material
  inaccuracy, and communicate the changes to existing retail clients within 60 days (General
  Instructions 8.A and 8.B). Standing item.
- Annual compliance programme review, Rule 206(4)-7(b): at least annually (default 11 months after
  onboarding, editable). No written report is mandated; records documenting the review are kept
  under Rule 204-2(a)(17)(ii), and a written summary is recommended.
- Code of ethics: quarterly transaction reports due 30 days after quarter end; annual holdings
  reports. If `sole_access_person`, Rule 204A-1(d) replaces the reports with keeping records of the
  owner's own holdings and transactions (quarterly reminder instead).
- Form 13F: 45 days after each calendar quarter end, if `files_13f`. Otherwise a standing reminder:
  crossing $100M of 13(f) securities at any month end makes the first 13F due 45 days after 31 Dec
  (Rule 13f-1(a)(1); SEC 13F FAQ).
- Form PF: only if `has_private_funds` and `private_fund_aum_150m` (Rule 204(b)-1; annual, 120 days
  after FYE for smaller filers). Below $150M a standing note says it does not apply.
- Custody surprise examination: if `has_custody` (annual, date set by user).
- IARD renewal: FINRA's published Renewal Program dates where known (2026 cycle: Preliminary
  Statements 9 Nov 2026, payment received by 7 Dec 2026, Final Statement balance by 22 Jan 2027);
  other years estimated from the pattern and marked approximate (`IARD_PUBLISHED` in calendar.py).
- IAR continuing education (NASAA, 12 credits) by 31 December, if `iar_ce_state`.
- Business continuity plan test: annually.
- Reg S-P: annual review of incident response programme and vendor oversight.
- Marketing review log check: quarterly self-review.

Each generated item carries `source` (rule cite) and `approximate: bool`. Custom items allowed.

## API (FastAPI, prefix /api, JSON, cookie session `plumb_session`, httpOnly, SameSite=Lax)

Auth:
- `POST /api/auth/signup {email, password, firm_name, crd?}` -> user + firm with plan "none" (pays at Checkout next)
- `POST /api/auth/login {email, password}`; `POST /api/auth/logout`; `GET /api/auth/me`
- `POST /api/auth/forgot {email}`; `POST /api/auth/reset {token, password}` (mail via Resend when
  `RESEND_API_KEY` set, else logged)
- Two-step sign-in (TOTP, `backend/app/mfa.py`): login returns `{mfa_required: true}` when the user has
  it on, then `POST /api/auth/login/mfa {code}` (authenticator or one-time recovery code; 5 wrong
  codes per user per 15 min). `GET /api/auth/mfa`, `POST /api/auth/mfa/setup` (secret, otpauth URI,
  QR SVG), `/mfa/enable {code}` (returns 10 recovery codes once), `/mfa/disable {code}`,
  `/mfa/recovery-codes {code}`. Owner: `PATCH /api/firm/security {require_mfa?, fingerprint_email?}`;
  with `require_mfa`, users without it get 403 on everything but `/api/auth/me` and `/api/auth/mfa*`
  until they enrol. Enable, disable, recovery-code use and setting changes go into the evidence chain.

Cron: `GET /api/cron/daily` (Bearer `CRON_SECRET`), one daily dispatcher: nightly encrypted backup to
private Vercel Blob (docs/BACKUP.md) and the daily fingerprint email (`backend/app/fingerprint.py`;
`GET /api/fingerprints`, `POST /api/fingerprint/unsubscribe`).

Public:
- `POST /api/scan {url}` -> `{id}` (rate limit 5/hour/IP); `GET /api/scan/{id}` -> ScanResult
- `GET /api/firms/search?q=` -> up to 10 SEC roster matches `{crd, name, city, state, website,
  employees}` (from the bundled roster table, see Data)
- `GET /api/health`

Firm (auth):
- `GET/PATCH /api/firm` profile incl. calendar inputs
- Marketing: `GET /api/reviews`, `POST /api/reviews {title, channel, content_text?, url?}` (runs
  review_text, or scan of a single URL), `GET /api/reviews/{id}`,
  `POST /api/reviews/{id}/decision {decision: approved|approved_with_changes|rejected, notes}`
  (immutable once decided; a new version is a new review linked by `supersedes_id`),
  `POST /api/reviews/{id}/upload` (pdf/docx/png text-extracted; pdf via pypdf),
  `POST /api/reviews/file` (multipart title, channel, supersedes_id?, file: extracts first and opens
  the review only if the file could be read, so a failed upload never leaves an empty review)
- Promoters: CRUD `/api/promoters`
- Vendors: CRUD `/api/vendors`
- Calendar: `GET /api/calendar`, `POST /api/calendar` (custom), `POST /api/calendar/{id}/complete
  {note}`, `POST /api/calendar/regenerate`
- Evidence: `GET /api/evidence` (chain events, paged), `GET /api/evidence/verify` -> `{ok, length,
  broken_at?}`
- Export: `GET /api/export` -> zip (binder.pdf, document_request_index.csv, policies/, annual_reviews/,
  register CSVs, reviews/, evidence chain + verifier); `GET /api/export/pdf` -> the indexed binder PDF
  alone; `GET /api/readiness` -> the document request index, live (held | partial | gap | keep)
- Policies and procedures (Rule 206(4)-7, `backend/app/policies.py`, deterministic templates, no LLM):
  `GET /api/policies` (versions, current, draft, questionnaire defaults), `POST /api/policies/generate
  {answers}` (writes or rewrites the one open draft), `GET/PATCH /api/policies/{id}` (draft text only),
  `POST /api/policies/{id}/adopt {signed_name, signed_title, effective_date, confirm}` (frozen after),
  `POST /api/policies/{id}/revise` (new draft from an adopted version), `GET /api/policies/{id}/pdf`
- Annual review (Rule 206(4)-7(b), `backend/app/annual_review.py`): `GET/POST /api/annual-reviews`,
  `GET/PATCH /api/annual-reviews/{id}` (answers ok|issue|na + note, summary, actions; drafts are not
  chained), `POST /api/annual-reviews/{id}/complete {signed_name, signed_title, confirm}` (freezes a facts
  snapshot from the record, report SHA-256 into the chain, ticks the calendar's annual review item),
  `GET /api/annual-reviews/{id}/pdf`
- Form CRS delivery log (Rule 204-2(a)(14)): `GET/POST /api/crs-deliveries` (dates, occasion, method,
  count, optional reference; no client names; append-only)
- Team: `GET /api/team`, `POST /api/team/invites {email, role: member|viewer}` and `DELETE
  /api/team/invites/{id}`, `DELETE /api/team/members/{user_id}` (owner only); public `GET
  /api/invites/{token}`, `POST /api/invites/{token}/accept {password}`. `SEATS_PER_FIRM` (5) counts members
  and pending invites. Viewers get 403 on every write.
- Chain verification also checks adopted manuals and signed annual review reports against what the
  chain recorded.
- Billing: `POST /api/billing/checkout {plan: monthly|founding}` -> `{url}`; `POST
  /api/billing/portal` -> `{url}`; `POST /api/stripe/webhook` (verifies signature). Env:
  `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_FOUNDING`.
  Without keys, checkout returns 503 `{detail: "billing not configured"}`.
- Access: plan active, else 402 on write endpoints (reads and export always allowed:
  never hold a firm's own records hostage).

Errors: `{detail: str}`. All timestamps ISO 8601 UTC.

## Data

- `backend/app/data/roster.csv.gz`: slim SEC roster (CRD, name, city, state, phone, website,
  employees, status, effective date) built from `data/ia100226/ia09012026.csv` by
  `backend/scripts/build_roster.py`. Loaded into a `roster` table on startup if empty.
- DB: SQLAlchemy 2.x + Alembic. `DATABASE_URL` (Postgres in prod, `sqlite:///./plumb.db` local).

## Frontend (React + Vite + TypeScript, react-router)

Design is Kiitan's, see `~/Kiitan/control/app/templates/landing.html`: paper `#f5f4f2`, ink
`#121213`, Michroma display face, system mono for bracketed eyebrows `[ 01 / RECORD ]`, ruler ticks
and crosshairs in margins, hatched dashed frames around visuals, notched buttons, alternating invert
(dark) band, grey band `#eceae6`, slate `#3b3846` with pale lime figures. Alarm red `#b82e29`
reserved for high-severity findings. Light only is fine for the app but tokens on `:root`.

Routes: `/` landing, `/check` free website check, `/r/:id` scan report (shareable, printable),
`/pricing`, `/signup`, `/login`, `/forgot`, `/reset`, `/app` dashboard (next deadlines, open
reviews, chain status), `/app/reviews`, `/app/reviews/new`, `/app/reviews/:id`, `/app/promoters`,
`/app/vendors`, `/app/calendar`, `/app/evidence`, `/app/export`, `/app/billing`, `/app/settings`.
Dev proxy `/api` -> `http://localhost:8000`.

## Outreach (outreach/, nothing is ever sent by code)

- `enrich.py`: from `prospects_small_retail.csv`, fetch each website (polite: 1 req/s, robots.txt,
  UA "PlumbBot/0.1 (+https://plumb...)"), extract contact emails and owner name, run scan_site,
  write `outreach/out/prospects_enriched.csv` and per-firm JSON.
- `audit_page.py`: per firm one-page printable audit HTML (top 3 findings, plain English).
- `draft_emails.py`: first-touch email drafts (short, specific, no hype, one finding in subject),
  CAN-SPAM compliant footer, written to `outreach/out/drafts/`. Sending is Subomi's decision.

## Non-goals for v1

No client data, no PHI, no SSNs, no trading data (keeps Reg S-P scope small). No mobile app.
