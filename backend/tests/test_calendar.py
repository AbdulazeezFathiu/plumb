from datetime import date

from app.calendar import CalendarProfile, add_months, generate_calendar


def by_code(items):
    out = {}
    for i in items:
        out.setdefault(i.key.split(":")[0], []).append(i)
    return out


def dates(items, code):
    return [i.due_date for i in by_code(items).get(code, [])]


def test_december_fye_sec_retail():
    p = CalendarProfile(registration="sec", annual_review_date=date(2027, 9, 1))
    items = generate_calendar(p, today=date(2026, 11, 1))
    assert dates(items, "adv-annual") == [date(2027, 3, 31)]
    assert dates(items, "adv-2a-delivery") == [date(2027, 4, 30)]
    # quarterly code of ethics: Q3 2026 already past (Oct 30), next is Q4 -> Jan 30
    assert dates(items, "coe-transactions")[:3] == [date(2027, 1, 30), date(2027, 4, 30), date(2027, 7, 30)]
    assert dates(items, "coe-holdings") == [date(2027, 1, 30), date(2028, 1, 30)]  # 15-month horizon
    assert dates(items, "marketing-self-review")[0] == date(2027, 1, 15)
    assert dates(items, "annual-review") == [date(2027, 9, 1)]
    assert dates(items, "bcp-test") == [date(2027, 9, 1)]
    assert dates(items, "regsp-review") == [date(2027, 9, 1)]
    assert "safeguards-review" not in by_code(items)
    # 2026 cycle: FINRA's published 2027 Renewal Program dates; 2027 cycle: estimated
    assert dates(items, "iard-prelim") == [date(2026, 11, 9), date(2027, 11, 8)]
    assert dates(items, "iard-payment") == [date(2026, 12, 7), date(2027, 12, 6)]
    assert dates(items, "iard-final")[0] == date(2027, 1, 22)
    assert [i.approximate for i in by_code(items)["iard-payment"]] == [False, True]
    assert "form-13f" not in by_code(items) and "form-pf" not in by_code(items) and "iar-ce" not in by_code(items)
    crs = by_code(items)["form-crs-amend"][0]
    assert crs.standing and crs.due_date is None and items[-1].standing and items[-2].key == "form-crs-amend"
    # all within horizon and sorted, every item has a source
    dated = [i.due_date for i in items if i.due_date]
    assert dated == sorted(dated) and min(dated) >= date(2026, 11, 1) and max(dated) <= date(2028, 2, 1)
    assert all(i.source for i in items)


def test_june_fye():
    p = CalendarProfile(fiscal_year_end_month=6, fiscal_year_end_day=30, annual_review_date=date(2027, 3, 15))
    items = generate_calendar(p, today=date(2026, 7, 15))
    assert dates(items, "adv-annual") == [date(2026, 9, 28), date(2027, 9, 28)]
    assert dates(items, "adv-2a-delivery") == [date(2026, 10, 28)]  # 2027-10-28 is past the 15-month horizon
    assert items[0].title.endswith("(FY 2026)") or any("FY 2026" in i.title for i in items)


def test_13f_private_funds_custody_ce():
    p = CalendarProfile(files_13f=True, has_private_funds=True, private_fund_aum_150m=True, has_custody=True,
                        iar_ce_state=True, custody_exam_date=date(2026, 5, 20), annual_review_date=date(2027, 1, 10))
    items = generate_calendar(p, today=date(2026, 10, 1))
    assert dates(items, "form-13f") == [date(2026, 11, 14), date(2027, 2, 14), date(2027, 5, 15),
                                        date(2027, 8, 14), date(2027, 11, 14)]
    assert dates(items, "form-pf") == [date(2027, 4, 30)]
    assert dates(items, "custody-exam") == [date(2027, 5, 20)]
    assert dates(items, "iar-ce") == [date(2026, 12, 31), date(2027, 12, 31)]
    assert "custody-exam-unset" not in by_code(items)


def test_form_pf_only_from_150m_private_fund_aum():
    small = by_code(generate_calendar(CalendarProfile(has_private_funds=True), today=date(2026, 10, 1)))
    assert "form-pf" not in small and small["form-pf-threshold"][0].standing
    big = by_code(generate_calendar(CalendarProfile(has_private_funds=True, private_fund_aum_150m=True),
                                    today=date(2026, 10, 1)))
    assert "form-pf" in big and "form-pf-threshold" not in big


def test_13f_threshold_reminder_for_non_filers():
    items = by_code(generate_calendar(CalendarProfile(), today=date(2026, 10, 1)))
    t = items["form-13f-threshold"][0]
    assert t.standing and "45 days after year end" in t.description and "$100 million" in t.description
    assert "form-13f-threshold" not in by_code(generate_calendar(CalendarProfile(files_13f=True), today=date(2026, 10, 1)))


def test_sole_access_person_keeps_records_not_reports():
    items = by_code(generate_calendar(CalendarProfile(sole_access_person=True), today=date(2026, 11, 1)))
    assert "coe-transactions" not in items and "coe-holdings" not in items
    rec = items["coe-records"][0]
    assert rec.source.startswith("Rule 204A-1(d)") and "keep records" in rec.description
    normal = by_code(generate_calendar(CalendarProfile(), today=date(2026, 11, 1)))
    assert "coe-records" not in normal and "only access person" in normal["coe-transactions"][0].description


def test_wording_matches_the_rules():
    items = by_code(generate_calendar(CalendarProfile(annual_review_date=date(2027, 9, 1)), today=date(2026, 11, 1)))
    review = items["annual-review"][0]
    assert "204-2(a)(17)(ii)" in review.source and "does not require a written report" in review.description
    crs = items["form-crs-amend"][0].description
    assert "30 days" in crs and "within 60 days" in crs and "existing retail clients" in crs
    assert "material" in items["adv-2a-delivery"][0].description


def test_iard_estimate_pattern_matches_published_year():
    from app.calendar import IARD_PUBLISHED, nth_weekday

    pub = IARD_PUBLISHED[2026]
    assert nth_weekday(2026, 11, 0, 2) == pub["prelim"] and nth_weekday(2026, 12, 0, 1) == pub["payment"]
    assert nth_weekday(2027, 1, 4, 4) == pub["final"]


def test_custody_without_date_is_standing_prompt():
    items = generate_calendar(CalendarProfile(has_custody=True), today=date(2026, 10, 1))
    assert by_code(items)["custody-exam-unset"][0].standing


def test_state_registered_differences():
    p = CalendarProfile(registration="state", has_private_funds=True, annual_review_date=date(2027, 2, 1))
    items = by_code(generate_calendar(p, today=date(2026, 10, 1)))
    assert "form-crs-amend" not in items  # Form CRS is for SEC-registered advisers
    assert "form-pf" not in items
    assert "regsp-review" not in items and "safeguards-review" in items
    assert "adv-annual" in items


def test_no_retail_no_crs():
    items = by_code(generate_calendar(CalendarProfile(has_retail_clients=False), today=date(2026, 10, 1)))
    assert "form-crs-amend" not in items


def test_leap_day_fye_and_month_math():
    p = CalendarProfile(fiscal_year_end_month=2, fiscal_year_end_day=29)
    # 2027 has no Feb 29: FYE clamps to Feb 28, +90 days = May 29
    assert dates(generate_calendar(p, today=date(2027, 1, 1)), "adv-annual") == [date(2027, 5, 29)]
    # 2028 is a leap year: Feb 29 + 90 days = May 29
    assert dates(generate_calendar(p, today=date(2028, 3, 1)), "adv-annual") == [date(2028, 5, 29), date(2029, 5, 29)]
    assert add_months(date(2026, 1, 31), 1) == date(2026, 2, 28)
    assert add_months(date(2026, 12, 15), 11) == date(2027, 11, 15)


def test_keys_unique_and_stable():
    p = CalendarProfile(files_13f=True)
    a = generate_calendar(p, today=date(2026, 10, 1))
    b = generate_calendar(p, today=date(2026, 10, 1))
    assert [i.key for i in a] == [i.key for i in b]
    assert len({i.key for i in a}) == len(a)


# --- API -----------------------------------------------------------------------------------


def test_calendar_api_complete_custom_regenerate(client, paid):
    cal = client.get("/api/calendar").json()
    assert cal and all("source" in c and "approximate" in c for c in cal)
    first = next(c for c in cal if c["due_date"])
    r = client.post(f"/api/calendar/{first['id']}/complete", json={"note": "Filed via IARD, confirmation #123"})
    assert r.status_code == 200 and r.json()["completed"] and r.json()["completed_by"] == "cco@example.com"
    assert client.post(f"/api/calendar/{first['id']}/complete", json={"note": "again"}).status_code == 409

    c = client.post("/api/calendar", json={"title": "Renew E&O insurance", "due_date": "2027-02-01"})
    assert c.status_code == 201 and c.json()["custom"] is True

    # turn on 13F: regenerate adds 13F items, keeps completed and custom items
    client.patch("/api/firm", json={"files_13f": True})
    cal2 = client.get("/api/calendar").json()
    assert any(i["key"].startswith("form-13f:") for i in cal2)
    assert any(i["id"] == first["id"] and i["completed"] for i in cal2)
    assert any(i["title"] == "Renew E&O insurance" for i in cal2)
    client.patch("/api/firm", json={"files_13f": False})
    cal3 = client.get("/api/calendar").json()
    assert not any(i["key"].startswith("form-13f:") for i in cal3)
    assert client.post("/api/calendar/regenerate").json() == {"added": 0, "removed": 0}

    assert client.get("/api/calendar?include_completed=false").json() == [i for i in cal3 if not i["completed"]]


def test_firm_patch_validation(client, paid):
    assert client.patch("/api/firm", json={"fiscal_year_end_month": 2, "fiscal_year_end_day": 30}).status_code == 422
    assert client.patch("/api/firm", json={"registration": "federal"}).status_code == 422
    r = client.patch("/api/firm", json={"fiscal_year_end_month": 6, "fiscal_year_end_day": 30})
    assert r.status_code == 200 and r.json()["fiscal_year_end_month"] == 6
    assert any(i["key"].startswith("adv-annual:") and i["due_date"].endswith("-09-28")
               for i in client.get("/api/calendar").json())
