# Plumb unit economics (2026-10-29, estimates; confirm vendor prices before relying on them)

## Revenue per customer
- Founding $1,990/yr prepaid. Stripe ~2.9% + $0.30 plus ~1.5% international card and possible
  currency conversion for a Nigeria-based account: assume ~5% all-in = ~$100/yr. Net ~$1,890/yr.
- Monthly $249: ~5% fees = ~$12.50/mo. Net ~$236/mo (~$2,836/yr).

## Variable cost per customer (per month)
- Database rows + storage: cents. Text only, no files beyond small uploads.
- LLM review (optional): capped at 200 reviews/firm/month; realistic use is 5-20 reviews a month.
  Cost is small (cents to low dollars per firm per month at Haiku/Sonnet rates; confirm current
  pricing before enabling). Deterministic checks cost nothing.
- Email (password reset, reminders): free tier covers early volume.
- => gross margin ~95% before fees, ~90% after.

## Fixed monthly cost (early stage)
- Hosting: Vercel Pro ~$20 (Hobby plan is non-commercial), Postgres ~$0-20.
- Domain ~$1-2/mo amortised. Sending domain + mailbox ~$7-10. Optional deliverability/warmup tool ~$30-50.
- Total ~$60-110/mo. Break-even = 1 customer.

## Costs that actually matter
1. Customer acquisition: Subomi's time + cold email infrastructure. Free scans are the bait and must be
   cheap: deterministic by default, no LLM on public scans, global daily cap.
2. Trust: vendor due-diligence questionnaires (Reg S-P), possibly cyber/E&O insurance later (~$1-2k/yr,
   unquoted). SOC 2 is a $10-30k+ cost only worth paying when larger firms ask.
3. Refunds under the 30-day guarantee.

## Why no free trial
- The value (calendar, evidence over time) shows up over months, not 14 days, so a trial mostly
  produces signups that never convert, plus support load.
- The free website check already delivers the "try it" moment with no account.
- Paid-at-signup with a 30-day money-back guarantee gives cash upfront and filters tire-kickers;
  annual prepay cuts churn and payment fees.

## Path to $250k/yr
- All founding: 50 x $1,990 = $99,500. Remaining ~$150k needs ~53 monthly customers at $249
  (or founding renewals at list). Roughly 100 customers total.
