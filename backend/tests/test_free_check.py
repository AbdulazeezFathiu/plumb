"""Free check fixes from the Nov 2026 user tests: grouping by item, honest coverage, ADV link
labeling, registration-aware results, paste-text mode, "as seen in" and projected-return checks."""
import asyncio

import pytest
from fastapi.testclient import TestClient

from app import crs, netguard
from app.main import app
from app.rules import FetchResult, review_text, scan_site
from app.rules.report import group_findings, item_counts, read_coverage
from app.rules.site import _clean_title_firm, _is_adv_link, _is_crs_link


def rids(text, channel="website"):
    return [f.rule_id for f in review_text(text, channel, None, use_llm=False)]


# ------------------------------------------------------------------ grouping (item 15)

def test_two_awards_missing_the_same_disclosures_are_one_item_with_two_places():
    page = ("Investopedia 100 Top Financial Advisors 2023\n" + "We plan for young professionals. " * 20 + "\n"
            "InvestmentNews 40 Under 40 2017\n" + "Fee-only, flat-fee planning. " * 20)
    fs = [f.to_dict() for f in review_text(page, "website", {"location": "https://a.example/"}, use_llm=False)]
    tr = [f for f in fs if f["rule_id"].startswith("TR-")]
    assert len(tr) >= 4  # e.g. TR-2 + TR-4 for each award
    items = group_findings(tr)
    assert len(items) == 1
    it = items[0]
    assert len(it["findings"]) >= 2 and it["title"] == "Award or rating shown without the required disclosures"
    assert [o["excerpt"].split(" ")[0] for o in it["occurrences"]] == ["Investopedia", "InvestmentNews"]
    assert item_counts(items)["high"] == 1


def test_same_rule_on_several_pages_is_one_item_listing_the_pages():
    f = lambda ex, loc, also=(): {"rule_id": "GP-1", "severity": "medium", "title": "Superlative", "excerpt": ex,
                                  "location": loc, "also_at": list(also), "match": None}
    items = group_findings([
        f("the best financial advisor in Ohio", "https://a/", ["https://a/about", "https://a/team"]),
        f("Ohio's best wealth managers", "https://a/services"),
    ])
    assert len(items) == 1
    it = items[0]
    assert len(it["occurrences"]) == 2
    assert it["occurrences"][0]["locations"] == ["https://a/", "https://a/about", "https://a/team"]
    assert it["locations"] == ["https://a/", "https://a/about", "https://a/team", "https://a/services"]
    # a different severity or a different set of checks stays a separate item
    other = dict(f("our #1 rated planner", "https://a/x"), severity="high")
    assert len(group_findings([f("the best financial advisor", "https://a/"), other])) == 2


def test_grouping_keeps_site_level_findings_apart():
    fs = [
        {"rule_id": "RD-1", "severity": "medium", "title": "No Form CRS", "excerpt": None, "location": "https://a/"},
        {"rule_id": "RD-2", "severity": "low", "title": "No ADV", "excerpt": None, "location": "https://a/"},
        {"rule_id": "TE-1", "severity": "high", "title": "t1", "excerpt": "“Great” - Jo", "location": "https://a/t"},
        {"rule_id": "TE-2", "severity": "medium", "title": "t2", "excerpt": "“Great” - Jo", "location": "https://a/t"},
    ]
    items = group_findings(fs)
    assert [it["rule_ids"] for it in items] == [["TE-1", "TE-2"], ["RD-1"], ["RD-2"]]
    assert items[0]["severity"] == "high" and items[0]["title"] == "Testimonial without the required disclosures"


# ------------------------------------------------------------------ coverage (item 14)

def test_coverage_levels():
    ok = {"pages": [{"status": 200}] * 6, "text_chars": 20000}
    assert read_coverage(ok)["level"] == "ok"
    thin = {"pages": [{"status": 200}], "thin_content": True, "js_rendered": True, "text_chars": 120}
    c = read_coverage(thin)
    assert c["level"] == "limited" and c["reason"] == "javascript"
    one = {"pages": [{"status": 200}], "text_chars": 900}
    assert read_coverage(one)["reason"] == "one_page"
    none = {"pages": [{"status": 403}], "error": "blocked by bot protection (HTTP 403)"}
    assert read_coverage(none) == {"pages_ok": 0, "pages_failed": 1, "chars": None, "level": "none", "reason": "blocked"}
    # older stored reports have no text_chars: judged on thin_content alone
    assert read_coverage({"pages": [{"status": 200}]})["level"] == "ok"


def _fetch(pages: dict[str, str]):
    async def fetch(url):
        from urllib.parse import urlparse

        path = urlparse(url).path.rstrip("/") or "/"
        if path in pages:
            return FetchResult(url, 200, "text/html", pages[path])
        return FetchResult(url, 404, "text/html", "not found")
    return fetch


def test_js_shell_site_is_limited_not_clean():
    html = '<html><head><title>Abundo</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>'
    res = asyncio.run(scan_site("https://jsapp.example/", fetch=_fetch({"/": html}), use_llm=False)).to_dict()
    assert res["thin_content"] and res["js_rendered"]
    assert res["findings"] == []
    assert read_coverage(res)["level"] == "limited"


# ------------------------------------------------------------------ ADV / CRS links (item 16)

SITE = {"firm.example"}


@pytest.mark.parametrize("href,text,want", [
    ("https://www.worth-winning.com/podcast/ep123/", "Listen to part 2", False),
    ("https://www.worth-winning.com/podcast/ep123/", "ADV episode", False),
    ("https://firm.example/blog/what-is-form-adv", "Form ADV explained", False),
    ("https://other.example/adv", "Form ADV", False),
    ("https://firm.example/brochure", "Download our brochure", False),
    ("https://adviserinfo.sec.gov/firm/summary/123456", "Check our background", True),
    ("https://reports.adviserinfo.sec.gov/reports/ADV/123456/PDF/123456.pdf", "Disclosures", True),
    ("https://firm.example/form-adv-part-2a", "Disclosures", True),
    ("https://cdn.example.net/ADV2A.pdf", "ADV Part 2A", True),
    ("https://firm.example/docs/brochure.pdf", "Brochure", True),
])
def test_adv_link_labeling(href, text, want):
    assert _is_adv_link(href, text, SITE) is want


def test_crs_link_labeling():
    assert _is_crs_link("https://firm.example/form-crs", "Form CRS", SITE)
    assert _is_crs_link("https://reports.adviserinfo.sec.gov/crs/crs_123.pdf", "", SITE)
    assert not _is_crs_link("https://podcasts.example/ep-12-form-crs", "Form CRS explained", SITE)


def test_scan_does_not_pick_a_podcast_as_the_adv():
    body = "<p>" + "We help young professionals plan their finances with care. " * 30 + "</p>"
    home = (f"<html><head><title>Financial Staples</title></head><body>{body}"
            '<a href="https://www.worth-winning.com/podcast/ep123/">Hear me on the podcast, part 2</a></body></html>')
    res = asyncio.run(scan_site("https://firm.example/", fetch=_fetch({"/": home}), use_llm=False)).to_dict()
    assert res["adv_link"] is None
    assert "RD-2" in [f["rule_id"] for f in res["findings"]]


# ------------------------------------------------------------------ firm name (item 17)

def test_generic_seo_title_is_not_a_firm_name():
    assert _clean_title_firm("Fee-Only Financial Advisor in Charlotte, NC", "") is None
    assert _clean_title_firm("Fee-Only Financial Advisor in Charlotte, NC | NoDa Wealth", "") == "NoDa Wealth"
    assert _clean_title_firm("Home | Harbor Ridge Wealth Partners", "") == "Harbor Ridge Wealth Partners"
    assert crs.nice_name("NODA WEALTH MANAGEMENT, LLC") == "Noda Wealth Management, LLC"


# ------------------------------------------------------------------ registration (item 17)

def test_declared_registration_ranks_below_roster_above_site(db):
    res = {"url": "https://unknown-firm.example/", "registration_hint": "sec"}
    assert crs.known_registration(db, res, res["url"], "state") == ("state", "declared")
    assert crs.known_registration(db, res, res["url"], None) == ("sec", "site")
    assert crs.known_registration(db, {"url": res["url"]}, res["url"], None) == (None, None)


def test_scan_with_declared_state_drops_form_crs(rules, monkeypatch):
    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34"])
    with TestClient(app) as anon:
        sid = anon.post("/api/scan", json={"url": "adviser.example", "registration": "state"}).json()["id"]
        res = anon.get(f"/api/scan/{sid}").json()["result"]
    assert res["registration"] == "state" and res["registration_source"] == "declared"
    assert res["registration_declared"] == "state"
    assert not [f for f in res["findings"] if f["rule_id"] == "RD-1"]
    assert res["items"] == [] and res["coverage"]["level"] in ("ok", "limited")


def test_scan_rejects_unknown_registration_value(rules, monkeypatch):
    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34"])
    with TestClient(app) as anon:
        assert anon.post("/api/scan", json={"url": "a.example", "registration": "finra"}).status_code == 422


def test_bare_domain_without_an_address_falls_back_to_www(rules, monkeypatch, db):
    from app.models import Scan

    def resolve(host):
        if host == "www.bare.example":
            return ["93.184.216.34"]
        if host == "www.private.example":
            return ["10.0.0.7"]
        raise netguard.UnsafeURLError("hostname does not resolve")

    monkeypatch.setattr(netguard, "resolve", resolve)
    with TestClient(app) as anon:
        r = anon.post("/api/scan", json={"url": "bare.example"})
        assert r.status_code == 202, r.text
        assert db.get(Scan, r.json()["id"]).url == "https://www.bare.example/"
        # the www. host still has to pass the SSRF guard
        assert anon.post("/api/scan", json={"url": "private.example"}).status_code == 422
        assert anon.post("/api/scan", json={"url": "nowhere.example"}).status_code == 422


# ------------------------------------------------------------------ paste-text mode (item 14, 19)

@pytest.fixture
def web():
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as c:
        yield c


def test_text_check_social_shoutout(web):
    r = web.post("/api/scan/text", json={
        "text": "Client shout-out! \"Marcus changed my life and my budget, I finally feel in control of my money.\" Thank you!",
        "channel": "social",
    })
    assert r.status_code == 200, r.text
    d = r.json()
    ids = [f["rule_id"] for f in d["findings"]]
    assert "TE-1" in ids and "TE-2" in ids
    assert len(d["items"]) == 1 and d["counts"]["medium"] + d["counts"]["high"] == 1
    assert all(f["location"] == "pasted text" for f in d["findings"])


def test_text_check_clean_and_never_site_level(web):
    d = web.post("/api/scan/text", json={"text": "Markets were busy this week. Here is what we are reading.", "channel": "social"}).json()
    assert d["findings"] == [] and d["items"] == []


def test_text_check_needs_csrf_header_and_limits(rules):
    with TestClient(app) as anon:
        assert anon.post("/api/scan/text", json={"text": "x" * 40}).status_code == 403
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as c:
        assert c.post("/api/scan/text", json={"text": "too short"}).status_code == 422
        assert c.post("/api/scan/text", json={"text": "x" * 20_001}).status_code == 422
        assert c.post("/api/scan/text", json={"text": "hello " * 10, "channel": "tiktok"}).status_code == 422
        for _ in range(30):
            assert c.post("/api/scan/text", json={"text": "A calm note about markets this week."}).status_code == 200
        r = c.post("/api/scan/text", json={"text": "A calm note about markets this week."})
        assert r.status_code == 429


def test_text_check_does_not_use_site_scan_quota(web, monkeypatch, rules):
    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34"])
    for _ in range(3):
        web.post("/api/scan/text", json={"text": "A calm note about markets this week."})
    with TestClient(app) as anon:
        for i in range(5):
            assert anon.post("/api/scan", json={"url": f"s{i}.example"}).status_code == 202


# ------------------------------------------------------------------ new rules (item 18)

@pytest.mark.parametrize("text", [
    "As Seen in Leading Articles in the Financial Industry\n[image: forbes logo]",
    "As featured on CNBC and in Kiplinger.",
    "Featured in\nForbes\nThe Wall Street Journal",
])
def test_as_seen_in_is_flagged(text):
    assert "GP-5" in rids(text)


@pytest.mark.parametrize("text", [
    "Our webinar was featured in our newsletter last week.",
    "We have never been featured in any magazine.",
    "As seen in Forbes (a paid advertisement).",
    "Our guide to Roth conversions was featured in the client portal.",
])
def test_as_seen_in_negatives(text):
    assert "GP-5" not in rids(text)


@pytest.mark.parametrize("text", [
    "Hypothetical Financial Planning Case Studies\nThe Smiths could reach their goal in about 15 years, assuming a 5% average annual return.",
    "Case study: Dana's portfolio is projected to grow to $1.2 million by age 65.",
    "Our projected annual return for this plan is 9%.",
])
def test_projected_returns_flagged(text):
    got = rids(text)
    assert "PF-6" in got
    assert "PF-1" not in got  # a projection is not reported as actual performance


@pytest.mark.parametrize("text", [
    "The S&P 500 has averaged about 10% annual returns historically.",
    "Projected returns are hypothetical and not a guarantee of future results.",
    "Past performance does not guarantee future results; projected figures are not indicative of actual results.",
    "Our advisory fee is 1% a year.",
    "We do not show projected returns on this website.",
])
def test_projected_returns_negatives(text):
    assert "PF-6" not in rids(text)


def test_social_shoutout_not_flagged_on_website_channel_or_with_disclosures():
    assert rids("Client love from Jen.", "website") == []
    assert rids("Client love from Jen, a current client. No compensation was paid. No material conflicts.", "social") == []


@pytest.mark.parametrize("text", [
    "So grateful for clients like Jenna, who said working with us changed her retirement plans!",
    "Huge thanks to our client Mike for the kind words: \"Best advice I ever got.\"",
    "Thank you to our amazing client Priya for the five-star review!",
])
def test_social_shoutout_phrasings_flagged(text):
    """Each names the person as the adviser's client, so client status is stated (no TE-1); the
    compensation and conflicts statements are still missing."""
    from app.rules.text import review_text
    ids = {f.rule_id for f in review_text(text, "paste")}
    assert {"TE-2", "TE-3"} <= ids
    assert "TE-1" not in ids


@pytest.mark.parametrize("text", [
    "Kind words from Sam: working with this team changed everything for us!",
    "Client shout-out! \"Marcus changed my life and my budget, I finally feel in control of my money.\"",
])
def test_social_shoutout_without_client_status_still_flagged(text):
    from app.rules.text import review_text
    assert "TE-1" in {f.rule_id for f in review_text(text, "paste")}


# ------------------------------------------------------------------ paste check, Nov 2026 review

TEST_POST = ("Huge thanks to my client Jordan for the 5-star review! 'Marcus helped me retire 5 years early.' "
             "Up 22% this year with our growth portfolio 🚀")


def test_the_reference_post_comes_out_right():
    fs = review_text(TEST_POST, "paste", {"location": "pasted text"}, use_llm=False)
    got = {f.rule_id: f for f in fs}
    assert "TE-1" not in got  # "my client Jordan" states client status
    assert got["TE-6"].match == "helped me retire 5 years early"
    assert got["TR-5"].match == "5-star review"
    pf2 = got["PF-2"]
    assert "year-to-date" in pf2.title.lower() and "Missing: 1-year, 5-year, 10-year." in pf2.detail
    assert "PF-1" in got and "net" in got["PF-1"].title.lower()


@pytest.mark.parametrize("text,period", [
    ("Our growth portfolio returned 8% in the 1-year period. Several clients retired 5 years early.", "5-year"),
    ("Our composite returned 9% over the 1-year period, and our team has 10 years of experience.", "10-year"),
])
def test_non_performance_years_are_not_periods(text, period):
    pf2 = [f for f in review_text(text, "social", None, use_llm=False) if f.rule_id == "PF-2"]
    assert pf2 and period in pf2[0].detail


def test_real_periods_still_count():
    text = "Our growth composite returned 9% (1-year), 7% (5-year) and 8% (10-year), net of fees, through 12/31/2025."
    assert not {"PF-1", "PF-2"} & set(rids(text, "social"))


@pytest.mark.parametrize("text", [
    "\"Working with Dana helped me retire early and sleep at night.\" - Chris, client since 2019",
    "Client shout-out: they doubled my money in three years!",
    "Thank you Sam for the review! 'My portfolio is up 40% since we started.'",
])
def test_outcome_claims_in_testimonials(text):
    assert "TE-6" in rids(text, "social")


@pytest.mark.parametrize("text", [
    "Want to retire 5 years early? Here are three habits that help.",
    "We cannot promise you will double your money, and nobody honest can.",
    "Our guide: how a Roth conversion helped one hypothetical saver plan for taxes.",
])
def test_outcome_negatives(text):
    assert "TE-6" not in rids(text, "social")


@pytest.mark.parametrize("text", [
    "Thank you for the 5-star review, Ana!",
    "Rated 4.9 out of 5 by our clients",
    "★★★★★ from another happy family",
])
def test_star_ratings_are_possible_third_party_ratings(text):
    assert "TR-5" in rids(text, "social")


@pytest.mark.parametrize("text", [
    "Named a 2024 Five Star Wealth Manager.",
    "Thank you for the 5-star review on Google (rating as of June 2025, based on reviews from January 2024 to June 2025). No fee was paid for this rating.",
])
def test_star_rating_negatives(text):
    assert "TR-5" not in rids(text, "social")


def test_star_rating_not_raised_on_website_channel():
    assert "TR-5" not in rids("Thank you for the 5-star review, Ana!", "website")


@pytest.mark.parametrize("text", [
    "Clients like Jenna and Tom often ask about Roth conversions. Here is how it works.",
    "Our client Mike asked a great question about RMDs this week.",
])
def test_social_shoutout_phrasings_not_flagged(text):
    from app.rules.text import review_text
    assert not {f.rule_id for f in review_text(text, "paste")} & {"TE-1", "TE-2", "TE-3"}


# ------------------------------------------------------------------ registration from the CRD / ADV link

def test_firm_crds_from_sec_links_not_people():
    from app.rules.site import firm_crds
    links = [
        ("https://adviserinfo.sec.gov/firm/summary/38", "Our firm on the SEC site", "p"),
        ("https://adviserinfo.sec.gov/individual/summary/7654321", "Advisor record", "p"),
        ("https://reports.adviserinfo.sec.gov/crs/crs_38.pdf", "Form CRS", "p"),
        ("https://reports.adviserinfo.sec.gov/reports/ADV/999001/PDF/999001.pdf", "ADV", "p"),
    ]
    firm, text = firm_crds(links, "Jane Doe, CRD# 7654321. Firm CRD Number: 38")
    assert firm == ["38", "999001"]
    assert text == ["7654321"]


def test_registration_settled_by_crd_on_the_sec_roster(db):
    from app import roster
    roster.ensure_loaded(db)
    res = {"url": "https://not-the-roster-domain.example/", "firm_crds": ["38"]}
    assert crs.known_registration(db, res, res["url"]) == ("sec", "roster_crd")
    out = crs.annotate_registration(db, res, res["url"])
    assert out["registration_crd"] == "38" and out["crd_on_sec_roster"] is True
    assert out["registration_firm"] == "American Investors Co"
    # a firm record the site links to that is not on the SEC roster: a hint, not a verdict
    res2 = {"url": "https://small-state-ria.example/", "firm_crds": ["99999999"]}
    assert crs.known_registration(db, res2, res2["url"]) == (None, None)
    out2 = crs.annotate_registration(db, res2, res2["url"])
    assert out2["crd_on_sec_roster"] is False and out2["registration_crd"] == "99999999"
    # a Form CRS filed on the SEC's adviser site means SEC registration
    res3 = {"url": "https://x.example/", "form_crs_link": "https://reports.adviserinfo.sec.gov/crs/crs_123.pdf"}
    assert crs.known_registration(db, res3, res3["url"]) == ("sec", "crs_filing")


def test_footer_badge_on_every_page_is_one_item_listing_every_page():
    body = "<p>" + "We help families plan retirement with care and patience. " * 25 + "</p>"
    badge = "<p>We are the best financial advisor in Ohio.</p>"
    nav = '<a href="/about">About</a><a href="/services">Services</a>'
    page = lambda t: f"<html><head><title>{t} | Acme Wealth</title></head><body>{nav}{body}{badge}</body></html>"
    pages = {"/": page("Home"), "/about": page("About"), "/services": page("Services")}
    res = asyncio.run(scan_site("https://firm.example/", fetch=_fetch(pages), use_llm=False)).to_dict()
    gp = [f for f in res["findings"] if f["rule_id"] == "GP-1"]
    assert len(gp) == 1 and len(gp[0]["also_at"]) == 2
    items = [it for it in group_findings(res["findings"]) if it["rule_ids"] == ["GP-1"]]
    assert len(items) == 1 and len(items[0]["locations"]) == 3


# ------------------------------------------------------------------ the reference post, end to end through the API

def test_reference_post_through_the_api(web, tmp_path):
    import json
    import os

    r = web.post("/api/scan/text", json={"text": TEST_POST, "channel": "social"})
    assert r.status_code == 200, r.text
    d = r.json()
    if os.environ.get("PLUMB_DUMP_POST"):
        with open(os.environ["PLUMB_DUMP_POST"], "w") as f:
            json.dump(d, f, indent=1, ensure_ascii=False)
    rules = {f["rule_id"] for f in d["findings"]}
    assert "TE-1" not in rules
    assert {"TE-2", "TE-3", "TE-6", "TR-5", "PF-1", "PF-2"} <= rules
    pf2 = next(f for f in d["findings"] if f["rule_id"] == "PF-2")
    assert "year-to-date" in pf2["detail"] and "Missing: 1-year, 5-year, 10-year." in pf2["detail"]
    assert not any("5 years" in (f.get("match") or "") and f["rule_id"].startswith("PF") for f in d["findings"])
    # three things to fix: the review (testimonial + star rating), the outcome quote, the 22% figure
    assert len(d["items"]) == 3
    assert all(f.get("short_fix") for f in d["findings"])
    s = d["suggested"]
    assert "22% [net of fees, year-to-date through [MM/DD/YYYY]]" in s["text"]
    assert "1 year [__]%, 5 years [__]%, 10 years [__]%" in s["text"]
    assert "[Platform] rating as of [date]" in s["text"]
    assert "current client of" not in s["text"]  # client status is already stated
    assert "CCO decides" in s["note"]
    assert "—" not in json.dumps(s)  # no em dashes in the suggested copy


def test_clean_post_has_no_suggestion(web):
    d = web.post("/api/scan/text", json={"text": "Markets were busy this week. Here is what we are reading.", "channel": "social"}).json()
    assert d["suggested"] is None


def test_suggestion_marks_claims_that_cannot_be_disclosed_away():
    from app.rules import fixpost
    fs = [f.to_dict() for f in review_text("We guarantee returns of 12% a year for every client.", "social", None, use_llm=False)]
    s = fixpost.suggest("We guarantee returns of 12% a year for every client.", fs)
    assert s and "[remove, or keep proof on file: “guarantee”]" in s["text"]


def test_every_rule_has_a_one_line_fix_and_a_real_source():
    from app.rules.catalog import RULES, SHORT_FIX
    for rid, r in RULES.items():
        assert SHORT_FIX.get(rid), rid
        assert len(SHORT_FIX[rid]) <= 80, rid
        assert r.citation.startswith(("Rule ", "Best practice")), rid
        for txt in (r.title, r.detail, r.fix, SHORT_FIX[rid]):
            assert "—" not in txt and " - " not in txt, rid
