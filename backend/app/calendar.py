"""Compliance calendar generation. Pure functions: profile + today -> deadline items.

Dates are the regulatory due dates themselves. Where a deadline lands on a weekend or federal
holiday the SEC generally accepts the next business day; we deliberately do NOT roll forward,
so a generated date is never later than the real one.
"""
from __future__ import annotations

import calendar as _cal
from dataclasses import asdict, dataclass
from datetime import date, timedelta

HORIZON_MONTHS = 15


@dataclass(frozen=True)
class CalendarProfile:
    registration: str = "sec"  # "sec" | "state"
    fiscal_year_end_month: int = 12
    fiscal_year_end_day: int = 31
    has_retail_clients: bool = True
    files_13f: bool = False
    has_private_funds: bool = False
    has_custody: bool = False
    iar_ce_state: bool = False
    private_fund_aum_150m: bool = False  # Form PF threshold (Rule 204(b)-1)
    sole_access_person: bool = False  # Rule 204A-1(d): the owner is the only access person
    annual_review_date: date | None = None  # anchor for annual program review, BCP, Reg S-P
    custody_exam_date: date | None = None


@dataclass(frozen=True)
class DeadlineItem:
    key: str
    title: str
    due_date: date | None
    source: str
    approximate: bool = False
    standing: bool = False
    description: str = ""

    def as_dict(self) -> dict:
        d = asdict(self)
        d["due_date"] = self.due_date.isoformat() if self.due_date else None
        return d


def add_months(d: date, months: int) -> date:
    m = d.month - 1 + months
    y = d.year + m // 12
    m = m % 12 + 1
    return date(y, m, min(d.day, _cal.monthrange(y, m)[1]))


def safe_date(year: int, month: int, day: int) -> date:
    """date() that clamps the day to the month length (e.g. FYE 2/29 in a non-leap year)."""
    return date(year, month, min(day, _cal.monthrange(year, month)[1]))


# FINRA publishes each renewal cycle's calendar (IARD/CRD Renewal Program). Years listed here use
# the published dates; other years are estimated and marked approximate.
# 2027 Renewal Program calendar (published Aug 2026):
# https://iard.com/sites/iard/files/2026-08/2027-renewal-program-calendar.pdf
IARD_PUBLISHED: dict[int, dict[str, date]] = {
    2026: {
        "prelim": date(2026, 11, 9),     # Preliminary Statements available through E-Bill
        "payment": date(2026, 12, 7),    # deadline for receipt of Preliminary Statement payments
        "final": date(2027, 1, 22),      # deadline for receipt of Final Statement payments
    },
}
IARD_SOURCE = "FINRA IARD/CRD Renewal Program calendar"


def nth_weekday(year: int, month: int, weekday: int, n: int) -> date:
    """The n-th given weekday (Mon=0) of a month."""
    first = date(year, month, 1)
    return first + timedelta(days=(weekday - first.weekday()) % 7 + 7 * (n - 1))


def iard_dates(year: int) -> tuple[dict[str, date], bool]:
    """Renewal dates for the cycle run in `year`, and whether they are FINRA's published ones."""
    if year in IARD_PUBLISHED:
        return IARD_PUBLISHED[year], True
    # Estimate from the recent pattern: statements on the second Monday of November, payment
    # due the first Monday of December, final statement balance due about the fourth week of January.
    return {
        "prelim": nth_weekday(year, 11, 0, 2),
        "payment": nth_weekday(year, 12, 0, 1),
        "final": nth_weekday(year + 1, 1, 4, 4),
    }, False


def default_annual_review_date(onboarded: date) -> date:
    return add_months(onboarded, 11)


def fiscal_year_ends(profile: CalendarProfile, start: date, end: date) -> list[date]:
    """Every FYE whose deadlines (up to 120 days later) could fall within [start, end]."""
    out = []
    for y in range(start.year - 1, end.year + 1):
        fye = safe_date(y, profile.fiscal_year_end_month, profile.fiscal_year_end_day)
        if fye + timedelta(days=120) >= start and fye <= end:
            out.append(fye)
    return out


def quarter_ends(start: date, end: date) -> list[date]:
    out = []
    for y in range(start.year - 1, end.year + 1):
        for m in (3, 6, 9, 12):
            out.append(date(y, m, _cal.monthrange(y, m)[1]))
    return out


def anniversaries(anchor: date, start: date, end: date) -> list[date]:
    out = []
    for y in range(start.year - 1, end.year + 2):
        d = safe_date(y, anchor.month, anchor.day)
        if start <= d <= end:
            out.append(d)
    return out


def generate_calendar(profile: CalendarProfile, today: date, horizon_months: int = HORIZON_MONTHS) -> list[DeadlineItem]:
    """All generated deadlines with due dates in [today, today + horizon], plus standing items,
    sorted by date (standing items last)."""
    end = add_months(today, horizon_months)
    items: list[DeadlineItem] = []

    def add(code: str, title: str, due: date, source: str, approximate: bool = False, description: str = ""):
        if today <= due <= end:
            items.append(DeadlineItem(f"{code}:{due.isoformat()}", title, due, source, approximate, False, description))

    sec = profile.registration == "sec"

    # Fiscal-year driven
    for fye in fiscal_year_ends(profile, today, end):
        fy = fye.year
        add("adv-annual", f"Form ADV annual updating amendment (FY {fy})", fye + timedelta(days=90),
            "Rule 204-1(a)(1); Form ADV General Instruction 4",
            description="File the annual updating amendment through IARD within 90 days of fiscal year end.")
        add("adv-2a-delivery", f"Deliver Form ADV Part 2A summary of material changes (FY {fy})",
            fye + timedelta(days=120), "Rule 204-3(b)(2)",
            description="If the brochure changed materially since the last annual amendment, deliver the updated brochure, or a summary of the material changes with an offer to deliver it, to each client within 120 days of fiscal year end.")
        if profile.has_private_funds and profile.private_fund_aum_150m and sec:
            add("form-pf", f"Form PF annual filing (FY {fy})", fye + timedelta(days=120),
                "Rule 204(b)-1; Form PF General Instructions",
                description="SEC-registered advisers with $150 million or more in private fund assets at fiscal year end file Form PF. Smaller private fund advisers file annually, within 120 days of fiscal year end.")

    # Calendar-quarter driven
    for qe in quarter_ends(today, end):
        q = (qe.month - 1) // 3 + 1
        label = f"Q{q} {qe.year}"
        if profile.sole_access_person:
            add("coe-records", f"Personal trading records, sole access person ({label})", qe + timedelta(days=30),
                "Rule 204A-1(d); Rule 204-2(a)(13)",
                description="You are the only access person, so you do not submit reports to yourself. The exception holds only if you keep records of all your holdings and transactions: file this quarter's brokerage statements or confirmations.")
        else:
            add("coe-transactions", f"Code of ethics quarterly transaction reports ({label})", qe + timedelta(days=30),
                "Rule 204A-1(b)(2)",
                description="Access persons submit quarterly securities transaction reports within 30 days of quarter end. If you are the only access person, say so in the firm profile: Rule 204A-1(d) then replaces the reports with keeping your own records.")
        add("marketing-self-review", f"Marketing review log quarterly self-review ({label})", qe + timedelta(days=15),
            "Rule 206(4)-1; Rule 204-2(a)(11); internal control",
            description="Check every advertisement used this quarter has a recorded review and decision.")
        if profile.files_13f:
            add("form-13f", f"Form 13F holdings report ({label})", qe + timedelta(days=45),
                "Rule 13f-1(a)(1); Form 13F General Instructions",
                description="File Form 13F within 45 days after the end of the calendar quarter. If the date falls on a weekend or holiday, the SEC accepts the next business day.")
        if qe.month == 12 and not profile.sole_access_person:
            add("coe-holdings", f"Code of ethics annual holdings reports ({qe.year})", qe + timedelta(days=30),
                "Rule 204A-1(b)(1)", approximate=True,
                description="Access persons submit holdings reports at least once each 12 months (information current within 45 days). Scheduled with the Q4 transaction reports; adjust if your code of ethics says otherwise.")

    # Annual anchor (program review, BCP test, Reg S-P review)
    anchor = profile.annual_review_date or default_annual_review_date(today)
    # The anchor is the next due date: no anniversary before it (a review just completed sets it 12 months out).
    for d in anniversaries(anchor, max(today, anchor), end):
        add("annual-review", f"Annual compliance program review ({d.year})", d, "Rule 206(4)-7(b); Rule 204-2(a)(17)(ii)",
            description="Review, at least once a year, whether your policies and procedures are adequate and working. The rule does not require a written report, but you must keep any records that document the review, and a short written summary is the evidence examiners usually ask for.")
        add("bcp-test", f"Business continuity plan test ({d.year})", d, "Rule 206(4)-7 (best practice)",
            description="Test the business continuity and succession plan and record the result.")
        if sec:
            add("regsp-review", f"Reg S-P annual review: incident response program and vendor oversight ({d.year})", d,
                "Regulation S-P, 17 CFR 248.30 (as amended 2024)",
                description="Review the incident response program and service-provider oversight, including the evidence that each provider will notify you within 72 hours of a breach.")
        else:
            add("safeguards-review", f"Customer information safeguards annual review ({d.year})", d,
                "FTC Safeguards Rule 16 CFR 314 / state rules",
                description="Review the information security program and service-provider oversight.")

    # Custody surprise examination
    if profile.has_custody and profile.custody_exam_date:
        for d in anniversaries(profile.custody_exam_date, today, end):
            add("custody-exam", f"Custody surprise examination ({d.year})", d, "Rule 206(4)-2(a)(4)",
                description="Independent public accountant surprise examination, at a time chosen by the accountant without notice.")

    # IARD renewal (FINRA publishes each cycle's dates) and IAR CE
    for y in range(today.year - 1, end.year + 1):
        d, published = iard_dates(y)
        approx = not published
        src = IARD_SOURCE + (f" ({y + 1} renewal)" if published else " (dates published yearly)")
        check = "" if published else " Estimated: check FINRA's published calendar."
        add("iard-prelim", f"IARD renewal: preliminary statement available ({y})", d["prelim"], src, approx,
            description="FINRA posts the renewal Preliminary Statement in E-Bill (FINRA Gateway). It lists registration fees for the coming year." + check)
        add("iard-payment", f"IARD renewal: preliminary statement payment due ({y})", d["payment"], src, approx,
            description="FINRA must receive full payment of the Preliminary Statement by this date. Fund it a few days early so it arrives in time." + check)
        add("iard-final", f"IARD renewal: final statement balance due ({y + 1} renewal)", d["final"], src, approx,
            description="Final Statements appear in E-Bill in early January. Pay any balance by this date." + check)
        if profile.iar_ce_state and y >= today.year:
            add("iar-ce", f"IAR continuing education, 12 credits per IAR, adopting states only ({y})", date(y, 12, 31),
                "NASAA IAR Continuing Education Model Rule (states that adopted it)",
                description="An individual obligation of each investment adviser representative, not a firm filing, and it "
                            "applies only in states that have adopted the NASAA IAR Continuing Education Model Rule. "
                            "There, each IAR completes 12 CE credits (6 products and practice, 6 ethics) by 31 December.")

    items.sort(key=lambda i: (i.due_date, i.key))

    # Standing (event-driven) items
    if sec and profile.has_retail_clients:
        items.append(DeadlineItem("form-crs-amend", "Form CRS: amend within 30 days of any material change", None,
                                  "Rule 204-5; Form CRS General Instructions 8.A and 8.B", False, True,
                                  "File the amended Form CRS within 30 days of any information in it becoming materially inaccurate. Then tell existing retail clients about the changes within 60 days after the update was required, by delivering the amended Form CRS or another disclosure."))
    if not profile.files_13f:
        items.append(DeadlineItem("form-13f-threshold", "Form 13F: watch the $100 million threshold", None,
                                  "Rule 13f-1(a)(1); SEC Form 13F FAQ", False, True,
                                  "If the 13(f) securities you manage reach $100 million on the last trading day of any month this year, your first Form 13F (holdings at 31 December) is due 45 days after year end, about 14 February, and then for each of the next three quarters."))
    if profile.has_private_funds and not profile.private_fund_aum_150m and sec:
        items.append(DeadlineItem("form-pf-threshold", "Form PF: not required below $150 million in private fund assets", None,
                                  "Rule 204(b)-1", False, True,
                                  "Form PF applies once private fund assets under management reach $150 million at fiscal year end. Tick it in the firm profile if you reach it, and the filing date is added."))
    if profile.has_custody and not profile.custody_exam_date:
        items.append(DeadlineItem("custody-exam-unset", "Custody surprise examination: set the examination date", None,
                                  "Rule 206(4)-2(a)(4)", False, True,
                                  "Add the date agreed with your accountant in Settings to schedule it."))
    return items
