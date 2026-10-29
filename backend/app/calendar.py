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
    annual_review_date: date | None = None  # anchor for annual programme review, BCP, Reg S-P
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
            description="Deliver the updated brochure or a summary of material changes with an offer to deliver it, within 120 days of fiscal year end.")
        if profile.has_private_funds and sec:
            add("form-pf", f"Form PF annual filing (FY {fy})", fye + timedelta(days=120),
                "Rule 204(b)-1; Form PF General Instruction 3",
                description="Smaller private fund advisers file Form PF annually within 120 days of fiscal year end.")

    # Calendar-quarter driven
    for qe in quarter_ends(today, end):
        q = (qe.month - 1) // 3 + 1
        label = f"Q{q} {qe.year}"
        add("coe-transactions", f"Code of ethics quarterly transaction reports ({label})", qe + timedelta(days=30),
            "Rule 204A-1(b)(2)",
            description="Access persons submit quarterly securities transaction reports within 30 days of quarter end.")
        add("marketing-self-review", f"Marketing review log quarterly self-review ({label})", qe + timedelta(days=15),
            "Rule 206(4)-1; Rule 204-2(a)(11); internal control",
            description="Check every advertisement used this quarter has a recorded review and decision.")
        if profile.files_13f:
            add("form-13f", f"Form 13F holdings report ({label})", qe + timedelta(days=45),
                "Rule 13f-1; Form 13F General Instruction 2",
                description="File Form 13F within 45 days after the end of the calendar quarter.")
        if qe.month == 12:
            add("coe-holdings", f"Code of ethics annual holdings reports ({qe.year})", qe + timedelta(days=30),
                "Rule 204A-1(b)(1)", approximate=True,
                description="Access persons submit holdings reports at least once each 12 months (information current within 45 days). Scheduled with the Q4 transaction reports; adjust if your code of ethics says otherwise.")

    # Annual anchor (programme review, BCP test, Reg S-P review)
    anchor = profile.annual_review_date or default_annual_review_date(today)
    for d in anniversaries(anchor, today, end):
        add("annual-review", f"Annual compliance programme review ({d.year})", d, "Rule 206(4)-7(b)",
            description="Review the adequacy and effectiveness of policies and procedures, at least annually. Document the review.")
        add("bcp-test", f"Business continuity plan test ({d.year})", d, "Rule 206(4)-7 (best practice)",
            description="Test the business continuity and succession plan and record the result.")
        if sec:
            add("regsp-review", f"Reg S-P annual review: incident response programme and vendor oversight ({d.year})", d,
                "Regulation S-P, 17 CFR 248.30 (as amended 2024)",
                description="Review the incident response programme and service-provider oversight, including 72-hour breach notice terms.")
        else:
            add("safeguards-review", f"Customer information safeguards annual review ({d.year})", d,
                "FTC Safeguards Rule 16 CFR 314 / state rules",
                description="Review the information security programme and service-provider oversight.")

    # Custody surprise examination
    if profile.has_custody and profile.custody_exam_date:
        for d in anniversaries(profile.custody_exam_date, today, end):
            add("custody-exam", f"Custody surprise examination ({d.year})", d, "Rule 206(4)-2(a)(4)",
                description="Independent public accountant surprise examination, at a time chosen by the accountant without notice.")

    # IARD renewal (FINRA publishes dates yearly) and IAR CE
    for y in range(today.year, end.year + 1):
        add("iard-prelim", f"IARD renewal: preliminary statement issued ({y})", date(y, 11, 15),
            "FINRA IARD annual renewal programme (dates published yearly)", approximate=True,
            description="FINRA issues renewal preliminary statements around mid November. Check the published date.")
        add("iard-payment", f"IARD renewal: payment due ({y})", date(y, 12, 15),
            "FINRA IARD annual renewal programme (dates published yearly)", approximate=True,
            description="Renewal fees are due around mid December. Check the published date.")
        if profile.iar_ce_state:
            add("iar-ce", f"IAR continuing education, 12 credits ({y})", date(y, 12, 31),
                "NASAA IAR Continuing Education Model Rule",
                description="Each IAR completes 12 CE credits (6 products and practice, 6 ethics) by 31 December.")

    items.sort(key=lambda i: (i.due_date, i.key))

    # Standing (event-driven) items
    if sec and profile.has_retail_clients:
        items.append(DeadlineItem("form-crs-amend", "Form CRS: amend within 30 days of any material change", None,
                                  "Rule 204-5; Form CRS General Instruction 8", False, True,
                                  "File the amended Form CRS within 30 days of the information becoming materially inaccurate, and communicate changes to retail investors within 60 days."))
    if profile.has_custody and not profile.custody_exam_date:
        items.append(DeadlineItem("custody-exam-unset", "Custody surprise examination: set the examination date", None,
                                  "Rule 206(4)-2(a)(4)", False, True,
                                  "Add the date agreed with your accountant in Settings to schedule it."))
    return items
