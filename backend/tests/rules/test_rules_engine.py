"""Tests for app.rules: detectors on prose, fixture sites through scan_site, false-positive guards."""
from __future__ import annotations

import asyncio
import dataclasses
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

import pytest

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))

from app.rules import RULES, FetchResult, Finding, ScanResult, review_text, scan_site  # noqa: E402
from app.rules.htmltext import extract  # noqa: E402

FX = Path(__file__).parent / "fixtures"
SPEC_IDS = {
    "GP-1", "GP-2", "GP-3", "GP-4", "TE-1", "TE-2", "TE-3", "TE-4", "TE-5",
    "TR-1", "TR-2", "TR-3", "TR-4", "PF-1", "PF-2", "PF-3", "PF-4", "PF-5", "RD-1", "RD-2",
    # added after the Nov 2026 user tests: media "as seen in" claims, projected returns
    "GP-5", "PF-6",
    # paste-check review (Nov 2026): outcome claims in testimonials, star ratings as possible ratings
    "TE-6", "TR-5",
}


def ids(findings):
    return {f.rule_id for f in findings}


def rt(text, **ctx):
    return review_text(text, "website", ctx or None, use_llm=False)


def fixture_fetch(prefix: str):
    routes = {"/": "home", "/about": "about", "/services": "services", "/disclosures": "disclosures",
              "/testimonials": "testimonials", "/performance": "performance", "/team": "team"}

    async def fetch(url: str) -> FetchResult:
        path = urlparse(url).path.rstrip("/") or "/"
        name = routes.get(path)
        f = FX / f"{prefix}_{name}.html"
        if not name or not f.exists():
            return FetchResult(url, 404, "text/html", "")
        return FetchResult(url, 200, "text/html; charset=utf-8", f.read_text())

    return fetch


# ------------------------------------------------------------------ catalog


def test_catalog_has_every_spec_rule_with_text():
    assert set(RULES) == SPEC_IDS
    for r in RULES.values():
        assert r.severity in ("high", "medium", "low")
        assert r.title and r.detail and r.fix and r.citation


def test_finding_serialises():
    f = rt("We offer guaranteed returns on every portfolio.")[0]
    d = f.to_dict()
    assert d == dataclasses.asdict(f)
    json.dumps(d)
    for k in ("rule_id", "severity", "title", "detail", "citation", "excerpt", "location"):
        assert k in d
    assert len(d["excerpt"]) <= 300


# ------------------------------------------------------------------ fixture sites


def test_bad_site_findings():
    r = asyncio.run(scan_site("https://summitpeakwealth.com", fetch=fixture_fetch("bad"), use_llm=False))
    assert isinstance(r, ScanResult)
    got = ids(r.findings)
    for rid in ("GP-1", "GP-3", "TE-1", "TE-2", "TE-3", "TE-5", "TR-1", "TR-2", "TR-4", "PF-1", "PF-2", "PF-3", "RD-1", "RD-2"):
        assert rid in got, f"{rid} missing; got {sorted(got)}"
    assert r.form_crs_link is None
    assert r.emails_found == ["mark@summitpeakwealth.com"]
    assert r.firm_name_guess == "Summit Peak Wealth"
    assert r.owner_name_guess == "Mark Jensen"
    pf1 = next(f for f in r.findings if f.rule_id == "PF-1")
    assert pf1.severity == "high" and "18.4%" in pf1.excerpt
    assert all(f.excerpt for f in r.findings if f.rule_id not in ("RD-1", "RD-2"))
    json.dumps(r.to_dict())


def test_clean_site_has_no_findings():
    r = asyncio.run(scan_site("harborlinewealth.com", fetch=fixture_fetch("clean"), use_llm=False))
    assert r.findings == [], [(f.rule_id, f.excerpt) for f in r.findings]
    assert r.form_crs_link and "crs" in r.form_crs_link
    assert r.adv_link
    assert r.firm_name_guess == "Harbor Line Wealth Partners"
    assert r.emails_found == ["hello@harborlinewealth.com"]
    assert len(r.pages) == 4


def test_scan_rejects_non_http():
    with pytest.raises(ValueError):
        asyncio.run(scan_site("ftp://example.com", fetch=fixture_fetch("clean")))
    with pytest.raises(ValueError):
        asyncio.run(scan_site("file:///etc/passwd", fetch=fixture_fetch("clean")))


def test_unreachable_site_reports_error_not_findings():
    async def boom(url):
        raise ConnectionError("refused")

    r = asyncio.run(scan_site("https://down.example", fetch=boom, use_llm=False))
    assert r.error and not r.findings


def test_thin_js_site_does_not_get_rd1():
    async def fetch(url):
        return FetchResult(url, 200, "text/html", "<html><head><title>App</title></head><body><div id=root></div></body></html>")

    r = asyncio.run(scan_site("https://spa.example", fetch=fetch, use_llm=False))
    assert r.thin_content and not r.findings


def test_offsite_links_not_crawled():
    calls = []

    async def fetch(url):
        calls.append(url)
        html = '<a href="https://other.com/about">x</a><a href="/about">About</a><a href="https://blog.site.com/team">Team</a>'
        return FetchResult(url, 200, "text/html", html)

    asyncio.run(scan_site("https://www.site.com", fetch=fetch, use_llm=False))
    assert not any("other.com" in c for c in calls)
    assert any("blog.site.com" in c for c in calls)  # same registrable domain is allowed


# ------------------------------------------------------------------ detectors: true positives


@pytest.mark.parametrize("text,rid", [
    ("Our strategy offers guaranteed returns of 8% a year.", "GP-1"),
    ("We guarantee you will never lose money in retirement.", "GP-1"),
    ("A risk-free way to grow your retirement savings.", "GP-1"),
    ("We are the #1 financial advisor in Boise.", "GP-1"),
    ("Our disciplined process has helped our clients consistently outperform the market.", "GP-1"),
    ("Smith Wealth is an SEC-approved investment adviser.", "GP-3"),
    ("Our firm is endorsed by the SEC.", "GP-3"),
    ("John Smith, CFP®, RIA", "GP-3"),
    ("Our track record has been reviewed and approved by the SEC.", "PF-5"),
    ("Our top pick last year, XYZ Corp, soared 85% after we recommended it to clients.", "GP-4"),
    ("My track record at my previous firm returned 15% annualized over ten years.", "PF-4"),
])
def test_detects(text, rid):
    assert rid in ids(rt(text)), [(f.rule_id, f.excerpt) for f in rt(text)]


def test_testimonial_needs_client_disclosure():
    text = ("What our clients say\n"
            "“Working with Anna changed everything for us. I highly recommend her to anyone nearing retirement.”\n"
            "— Robert P.")
    got = ids(rt(text))
    assert {"TE-1", "TE-2", "TE-3"} <= got


def test_testimonial_with_full_disclosure_is_clean():
    text = ("What our clients say\n"
            "“Working with Anna changed everything for us. I highly recommend her to anyone nearing retirement.”\n"
            "— Robert P., current client. No compensation was provided for this testimonial and there are no material conflicts of interest.")
    assert not ids(rt(text)) & {"TE-1", "TE-2", "TE-3"}


def test_testimonial_disclosure_same_page_counts():
    text = ("“Working with Anna changed everything for us. I highly recommend her to anyone nearing retirement.”\n— Robert P.\n"
            + "Our team. " * 200 + "\nAll testimonials on this page were provided by current clients. No compensation was paid. No conflicts of interest exist.")
    assert not ids(rt(text)) & {"TE-1", "TE-2", "TE-3"}


def test_testimonial_disclosure_on_other_page_is_medium():
    text = "“Working with Anna changed everything for us. I highly recommend her to anyone nearing retirement.”\n— Robert P."
    other = "All testimonials on this site were provided by current clients. No compensation was paid. No conflicts of interest exist."
    got = rt(text, offsite_text=other)
    te1 = [f for f in got if f.rule_id == "TE-1"]
    assert te1 and te1[0].severity == "medium"
    assert not ids(got) & {"TE-2", "TE-3"}


def test_staff_quote_is_not_a_testimonial():
    text = ("“Money is emotional, and retirement is a big life transition. I want to help people feel calm and prepared.”\n"
            "Noah Smith, CFP®")
    assert rt(text) == []


def test_award_mention_inside_its_own_disclaimer_is_ignored():
    text = ("The inclusion of a wealth manager on the Five Star Wealth Manager list should not be construed as an "
            "endorsement of the wealth manager by Five Star Professional.")
    assert rt(text) == []


def test_award_without_disclosures():
    got = rt("2023 Five Star Wealth Manager award winner.")
    assert {"TR-2", "TR-4"} <= ids(got)
    assert "TR-1" not in ids(got)  # the year is there


def test_award_with_full_disclosure_is_clean():
    text = ("Named a 2024 Five Star Wealth Manager. Award based on 10 objective criteria. The research period "
            "was April 1, 2023 to October 31, 2023 and the award was issued by Five Star Professional on "
            "December 1, 2023. Wealth managers do not pay a fee to be considered; award winners may purchase "
            "advertising.")
    assert not ids(rt(text)) & {"TR-1", "TR-2", "TR-3", "TR-4"}


def test_generic_award_without_provider_gets_tr3():
    got = rt("In 2022 we were named one of the top financial advisors in Texas.")
    assert "TR-3" in ids(got)


def test_gross_only_performance():
    got = rt("Our Balanced Composite returned 11.2% in 2024 (gross of fees).")
    pf1 = [f for f in got if f.rule_id == "PF-1"]
    assert pf1 and pf1[0].severity == "high"
    assert "PF-2" in ids(got)


def test_net_and_periods_present_is_clean():
    text = ("Balanced Composite annualized returns through 12/31/2025, net of all fees: 1-year 9.1%, "
            "5-year 7.4%, 10-year 6.8%. Gross of fees: 1-year 10.1%, 5-year 8.4%, 10-year 7.8%.")
    assert not ids(rt(text)) & {"PF-1", "PF-2"}


def test_backtested_performance():
    assert "PF-3" in ids(rt("Our backtested tactical model returned 19% a year since 2000."))
    deck = review_text("Our backtested tactical model returned 19% a year since 2000.", "deck", None, use_llm=False)
    assert next(f for f in deck if f.rule_id == "PF-3").severity == "medium"


def test_location_defaults_to_paragraph():
    f = rt("Intro line.\nWe offer guaranteed returns.")[0]
    assert f.location == "paragraph 2"


# ------------------------------------------------------------------ detectors: false-positive guards


@pytest.mark.parametrize("text", [
    "We never guarantee returns.",
    "Past performance is no guarantee of future results.",
    "There are no guarantees in investing, and diversification does not guarantee a profit.",
    "Fixed annuities can provide guaranteed lifetime income backed by the insurance company.",
    "Treasury bonds are guaranteed by the U.S. government.",
    "No investment is risk-free.",
    "Schedule a no-risk, no-obligation consultation.",
    "We compare your portfolio to the risk-free rate.",
    "How to choose the best financial advisor for your family.",
    "We act in your best interest at all times.",
    "We don't try to beat the market.",
    "Most active managers fail to beat the market over long periods.",
    "This is not a testimonial.",
    "The SEC has not approved or endorsed this firm.",
    "Registration with the SEC does not imply that the SEC has endorsed or approved our qualifications.",
    "Smith Capital Management, RIA is a fee-only firm.",
    "As featured in Forbes, Barron's and The Wall Street Journal. Paid placement.",
    "We do not use testimonials or client reviews on this website.",
    "Historically, the S&P 500 has returned about 10% per year.",
    "Our advisory fee is 1% of assets under management.",
    "Using the 4% rule, a $1M portfolio supports $40,000 of withdrawals.",
    "A hypothetical example: $10,000 growing at 7% doubles in about ten years.",
    "90% of our clients have been with us for more than ten years.",
    "“The stock market is a device for transferring money from the impatient to the patient.” — Warren Buffett",
    "“We believe great planning starts with listening to our clients and their goals.” — Sarah Lee, CFP®, Founder",
    "© 2024 Smith Wealth. All rights reserved.",
    # paraphrased from live false positives found during calibration
    "This is why no reasonable investor can expect to receive double-digit returns year after year with no risk.",
    "By working with a professional, shouldn't we expect to beat the market?",
    "Your investment strategy shouldn’t emphasize “beating the market.”",
    "Or, paper trade your strategies in a safe and risk-free environment.",
    "I Bonds: How to Get an Almost Guaranteed 7.12% Return",
    "It's an easy choice for us to partner with the number one firm known for low cost brokerage and security.",
    "Greg Webster has joined M Financial Group as Vice President, RIA Channel Development.",
    "Qualified clients may pay a 20% performance fee instead of the typical 1% annual management fee.",
    "Keep more of your return with index funds with an average fund expense of 0.07%.",
    "According to Modern Portfolio Theory, asset allocation accounts for over 90% of portfolio performance.",
    "In this backtest, front-loading beat equal paycheck contributions in every year since 2010.",
    "“What are your legal obligations to me when providing recommendations? What conflicts of interest do you have?”",
    "“I was always taught that you only have one chance to make a good first impression.” Going above and beyond comes naturally for Jeremy.",
])
def test_no_false_positive(text):
    got = rt(text)
    assert got == [], [(f.rule_id, f.excerpt) for f in got]


# ------------------------------------------------------------------ html extraction


def test_extract_strips_nav_script_and_keeps_footer():
    html = ("<html><head><title>T</title><script>var guaranteed='returns'</script></head><body>"
            "<nav><a href='/a'>Best financial advisors</a></nav><main><p>Hello</p></main>"
            "<footer><p>Footer text</p></footer></body></html>")
    ex = extract(html, "https://x.com/")
    assert "guaranteed" not in ex.text and "Best financial" not in ex.text
    assert "Hello" in ex.text and "Footer text" in ex.text
    assert any(l.href == "https://x.com/a" for l in ex.links)  # nav links still collected


def test_extract_award_image_and_widget():
    html = ('<img src="/uploads/forbes-best-in-state-wealth-advisors-2024.png" alt="">'
            '<img src="/img/logo.png" alt="Smith Wealth logo">'
            '<script src="https://static.elfsight.com/platform/platform.js"></script>')
    ex = extract(html, "https://x.com/")
    assert "[image: forbes best in state wealth advisors 2024]" in ex.text
    assert "logo" not in ex.text
    assert ex.widgets == ["Elfsight reviews"]


def test_llm_module_is_optional(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    from app.rules import llm

    assert llm.available() is False
    f = rt("We offer guaranteed returns.")
    assert llm.review_sync("We offer guaranteed returns.", f) == f


def test_llm_apply_labels_and_verbatim_only():
    from app.rules import llm

    pages = [("https://x.com", "We offer guaranteed returns.\nOur clients love us and you will too.")]
    base = rt("We offer guaranteed returns.")
    data = {
        "verdicts": [{"index": 0, "verdict": "dispute", "reason": "test"}],
        "additional": [
            {"rule_id": "GP-2", "excerpt": "Our clients love us and you will too.", "explanation": "x"},
            {"rule_id": "GP-1", "excerpt": "This text is not on the page at all.", "explanation": "x"},
        ],
    }
    out = llm._apply(data, base, pages)
    assert len(out) == 2  # deterministic kept (labelled), one verbatim addition, invented one dropped
    det = next(f for f in out if f.source == "deterministic")
    assert det.llm_disputed and det.llm_note == "test"
    add = next(f for f in out if f.source == "llm")
    assert add.rule_id == "GP-2" and add.location == "https://x.com"


def test_excerpt_is_centred_on_trigger_with_match():
    lead = "Harborline Wealth Partners is Portland's trusted family office, " + "serving retirees and families across the region with care, " * 6
    text = lead + "and we are a proud 2023 Five Star Wealth Manager award winner, " + "with offices downtown and in the suburbs " * 6 + "."
    f = next(f for f in rt(text) if f.rule_id == "TR-2")
    assert f.match and f.match in f.excerpt and "Five Star Wealth Manager" in f.match
    assert f.excerpt.startswith("…") and f.excerpt.endswith("…")
    assert len(f.excerpt) <= 300
    i = f.excerpt.index(f.match)
    assert 80 <= i <= 140  # roughly 120 chars of context before the trigger


def test_every_finding_match_is_in_excerpt():
    r = asyncio.run(scan_site("https://summitpeakwealth.com", fetch=fixture_fetch("bad"), use_llm=False))
    for f in r.findings:
        if f.excerpt and f.rule_id not in ("RD-1", "RD-2"):
            assert f.match and f.match in f.excerpt, (f.rule_id, f.match, f.excerpt)
