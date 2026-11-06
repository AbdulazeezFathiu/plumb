"""Rule catalog: every stable rule id with plain-English text, checked against primary sources.

See SOURCES.md for the URLs and for where this wording deliberately differs from SPEC.md.
Plumb never says something is "compliant"; the details below describe what the rule asks for and
what to add, and the CCO decides.
"""
from __future__ import annotations

from dataclasses import dataclass

from .models import Finding

MR = "Rule 206(4)-1"  # SEC Marketing Rule, 17 CFR 275.206(4)-1
RA_2025 = "Risk Alert 16 Dec 2025"
RA_2024 = "Risk Alert 17 Apr 2024"
BR = "Rule 204-2"  # Books and records rule, 17 CFR 275.204-2


@dataclass(frozen=True)
class Rule:
    id: str
    severity: str
    title: str
    citation: str
    detail: str  # what the rule requires, plain English
    fix: str  # what to add / change
    group: str


# The fix in one line, for compact (phone) views. Plain English, no rule numbers.
SHORT_FIX: dict[str, str] = {
    "GP-1": "Remove the claim or keep proof of it on file.",
    "GP-2": "Add the main risks next to the benefit.",
    "GP-3": "Drop any SEC-approval wording and \"RIA\" after names.",
    "GP-4": "Show or offer the full portfolio's results.",
    "GP-5": "Keep each article on file; say if any placement was paid.",
    "TE-1": "Say in the post whether the person is a current client.",
    "TE-2": "Say whether anything was given for the testimonial.",
    "TE-3": "Add a one-line conflicts statement, or note there is none.",
    "TE-4": "Sign a written agreement with each paid promoter.",
    "TE-5": "Add client-status, compensation and conflicts disclosures by the reviews.",
    "TE-6": "Remove the outcome, or add that results vary and the risks.",
    "TR-1": "Add the date the award was given.",
    "TR-2": "Add the period the award was based on.",
    "TR-3": "Name who gave the award, in text.",
    "TR-4": "Say whether a fee was paid for the award or its use.",
    "TR-5": "Name the platform, the date, the period and any payment.",
    "PF-1": "Show net-of-fee returns, as prominent as any gross figure.",
    "PF-2": "Add 1, 5 and 10-year returns through the last year-end.",
    "PF-3": "Take hypothetical or backtested results off public pages.",
    "PF-4": "Say the results were achieved at another firm.",
    "PF-5": "Remove any wording linking the SEC to your returns.",
    "PF-6": "Have the CCO decide if this is hypothetical; label assumptions.",
    "RD-1": "Add a \"Form CRS\" link to the footer or main menu.",
    "RD-2": "Link your ADV Part 2A or adviserinfo.sec.gov page.",
}


_RULES: list[Rule] = [
    # ---- General prohibitions, Rule 206(4)-1(a) ----
    Rule(
        "GP-1", "medium", "Claim that may not be substantiated",
        f"{MR}(a)(1)-(2); {RA_2024}",
        "An advertisement may not make a material statement of fact that the firm could not "
        "substantiate on demand. Words like \"guaranteed returns\", \"risk-free\", \"#1\" or "
        "\"best advisor\" are statements an examiner will ask you to prove.",
        "Remove the claim, or keep the evidence that proves it in your file and state the basis "
        "next to it. No adviser can promise returns or the absence of risk.",
        "General prohibitions",
    ),
    Rule(
        "GP-2", "medium", "Benefits without balanced risks",
        f"{MR}(a)(4); {RA_2024}",
        "When an advertisement discusses potential benefits of your services it must give fair "
        "and balanced treatment of the material risks or limitations that come with them.",
        "Add a plain statement of the main risks and limits (for example that investing involves "
        "risk, including loss of principal) close to the benefit claim.",
        "General prohibitions",
    ),
    Rule(
        "GP-3", "high", "Implies the SEC approved you, or misuses \"RIA\"",
        f"{MR}(a)(3); Advisers Act s.208(a); SEC staff letter Dennis B. Mandell (1997)",
        "Registration does not mean the SEC approved, endorsed or vetted the firm, and the "
        "initials \"RIA\" after a person's name are misleading because they look like a "
        "credential. Only the firm is registered; individuals are investment adviser representatives.",
        "Delete any \"SEC approved/endorsed/certified\" wording and drop \"RIA\" after names. If you "
        "say you are a registered investment adviser, add that registration does not imply a "
        "certain level of skill or training.",
        "General prohibitions",
    ),
    Rule(
        "GP-4", "medium", "Selected results without the full picture",
        f"{MR}(a)(5)-(6), (d)(5); {RA_2024}",
        "Showing individual winning picks or a slice of a portfolio's results is not fair and "
        "balanced unless the full results are given, and extracted performance needs the total "
        "portfolio's results provided or offered promptly.",
        "Show or offer the full portfolio's results alongside any selected holding or period, "
        "and present specific recommendations in a fair and balanced way.",
        "General prohibitions",
    ),
    # ---- Testimonials and endorsements, Rule 206(4)-1(b) ----
    Rule(
        "TE-1", "high", "Testimonial without saying whether the person is a client",
        f"{MR}(b)(1)(i)(A); {RA_2025}",
        "A testimonial or endorsement must say, clearly and prominently and at the point it is "
        "shown, whether the person is a current client (testimonial) or not (endorsement). The "
        "Dec 2025 risk alert names missing or hyperlinked disclosures as the most common failure.",
        "Put the disclosure inside or right next to each testimonial, at least as prominent as the "
        "quote itself, for example \"Jane D. is a current client.\" A link to a disclosures page is "
        "not enough.",
        "Testimonials and endorsements",
    ),
    Rule(
        "TE-2", "medium", "No statement about compensation for the testimonial",
        f"{MR}(b)(1)(i)(B), (b)(1)(ii); {BR}(a)(15)(i); {RA_2025}",
        "If any cash or non-cash compensation (gift cards, fee discounts, referral fees) was given "
        "for a testimonial or endorsement, that must be disclosed clearly and prominently, with the "
        "material terms. We could not find any statement either way.",
        "State next to the testimonial whether it was paid for, and if so what was given, for "
        "example \"No compensation was provided for this testimonial.\"",
        "Testimonials and endorsements",
    ),
    Rule(
        "TE-3", "medium", "No statement of material conflicts for the testimonial",
        f"{MR}(b)(1)(i)(C), (b)(1)(iii); {BR}(a)(15)(i); {RA_2025}",
        "If the person giving a testimonial or endorsement has a material conflict of interest "
        "from their relationship with the firm (for example they are a client with a reason to "
        "speak well of you, or they get referral payments), a brief statement of it must be shown "
        "clearly and prominently.",
        "Add a one-line conflicts statement to each testimonial, or confirm in your file that no "
        "material conflict exists.",
        "Testimonials and endorsements",
    ),
    Rule(
        "TE-4", "high", "Paid promoter with no written agreement",
        f"{MR}(b)(2)(ii), (b)(4)(i), (e)(2); {RA_2025}",
        "Anyone paid more than $1,000 in total (cash or non-cash) in the preceding 12 months for "
        "testimonials or endorsements needs a written agreement describing the activities and the "
        "compensation. The risk alert notes firms splitting payments under $1,000 that add up to more.",
        "Sign a written agreement with each paid promoter (scope and compensation terms) and keep "
        "it on file; track cumulative payments over rolling 12 months.",
        "Testimonials and endorsements",
    ),
    Rule(
        "TE-5", "medium", "Third-party reviews shown on your site without disclosures",
        f"{MR}(b)(1); Adopting Release IA-5653 (adoption and entanglement); {RA_2025}",
        "Reviews pulled in from Google, Yelp or similar sites and shown on your own site become "
        "your testimonials. The risk alert cites firms that imported client reviews without the "
        "client/non-client disclosure, and firms that gave gift cards for reviews.",
        "Next to the review feed, disclose whether reviewers are current clients, whether anything "
        "was given for reviews, and any conflicts; do not hand-pick only favorable reviews.",
        "Testimonials and endorsements",
    ),
    # ---- Third-party ratings, Rule 206(4)-1(c) ----
    Rule(
        "TR-1", "high", "Award or rating shown without the date it was given",
        f"{MR}(c)(2)(i); {RA_2025}",
        "A third-party rating or award must clearly and prominently show the date the rating was "
        "given. The risk alert also flags year ranges that include years the firm did not win.",
        "Add the exact year (or date) of each award next to its name or logo, only for years it "
        "was actually received.",
        "Third-party ratings",
    ),
    Rule(
        "TR-2", "high", "Award or rating shown without the period it was based on",
        f"{MR}(c)(2)(i); {RA_2025}",
        "Besides the date, the rule requires the period of time the rating was based on (for "
        "example the research or evaluation period).",
        "Add the period the award was based on, for example \"based on data from 1 Jan to 30 Jun 2024\", "
        "next to the award.",
        "Third-party ratings",
    ),
    Rule(
        "TR-3", "high", "Award or rating that does not name who gave it",
        f"{MR}(c)(2)(ii); {RA_2025}",
        "The advertisement must clearly identify the third party that created and tabulated the "
        "rating. The risk alert cites award logos that did not identify the provider.",
        "Name the organization that created the rating next to the award, in text and not only in a logo.",
        "Third-party ratings",
    ),
    Rule(
        "TR-4", "high", "Award or rating with no statement about fees paid",
        f"{MR}(c)(2)(iii), (c)(1); {BR}(a)(15)(ii); {RA_2025}",
        "If the firm paid anything in connection with obtaining or using a rating (nomination or "
        "application fees, logo or reprint licenses, advertising or profile upgrades), that must be "
        "disclosed clearly and prominently. Many award programs charge for using the logo.",
        "State next to the award whether a fee was paid to be considered for it or to use or "
        "promote it, for example \"A fee was paid to use this award in marketing.\" Also keep your "
        "due diligence on how the rating's survey was designed.",
        "Third-party ratings",
    ),
    Rule(
        "TE-6", "medium", "Testimonial describes an outcome or result",
        f"{MR}(a)(3)-(4), (a)(6)",
        "A client's account of the result they got (\"helped me retire early\", \"doubled my money\") can "
        "imply that others will get the same outcome. The general prohibitions apply to testimonials too: "
        "no misleading implication, benefits only with fair and balanced treatment of the risks, and any "
        "performance result presented fairly.",
        "Take the outcome out of the quote, or keep it with context next to it: that this is one client's "
        "experience, that results vary and are not guaranteed, and the main risks. Keep a note of how you "
        "checked the claim.",
        "Testimonials and endorsements",
    ),
    Rule(
        "TR-5", "medium", "Star rating or review score: possibly a third-party rating",
        f"{MR}(c)(1)-(2), (e)(18); {BR}(a)(15)(ii); {RA_2025}",
        "A star rating from a review platform (Google, Yelp, Wealthtender and similar) that rates advisers "
        "in the ordinary course of its business may be a third-party rating. A rating can only be shown with "
        "the date it was given and the period it is based on, who created it, and whether anything was paid "
        "in connection with it, and after checking that the platform makes it as easy to leave an "
        "unfavorable review as a favorable one. The review itself is also a testimonial.",
        "Name the platform, the date of the rating and the period it covers, and say whether anything was "
        "paid to the platform or to reviewers. Keep your notes on how the platform collects ratings.",
        "Third-party ratings",
    ),
    # ---- Performance, Rule 206(4)-1(d) ----
    Rule(
        "PF-1", "high", "Performance without net-of-fee results",
        f"{MR}(d)(1); {BR}(a)(16)",
        "Gross performance may only be shown together with net performance (after fees), with at "
        "least equal prominence, over the same period and using the same method.",
        "Show net-of-fee returns next to every gross figure, same size, same periods, and label "
        "each clearly as gross or net.",
        "Performance",
    ),
    Rule(
        "PF-2", "high", "Performance without 1, 5 and 10-year periods",
        f"{MR}(d)(2), (a)(6); {BR}(a)(16); {RA_2024}",
        "Portfolio performance (other than a private fund's) must include 1, 5 and 10-year periods, "
        "each with equal prominence and ending no earlier than the most recent calendar year-end. "
        "If the portfolio is younger than a period, its life is substituted for that period.",
        "Add 1, 5 and 10-year (or since-inception where shorter) returns through the latest year-end, "
        "presented with equal prominence.",
        "Performance",
    ),
    Rule(
        "PF-3", "high", "Hypothetical or backtested performance on a public page",
        f"{MR}(d)(6), (e)(8); Adopting Release IA-5653 s.II.E.7",
        "Hypothetical performance (model, backtested, simulated or projected returns) requires "
        "policies showing it is relevant to the intended audience's situation. The SEC said advisers "
        "generally will not be able to show it in advertisements to a mass audience, such as a "
        "public website.",
        "Take hypothetical or backtested results off public pages; if used with a vetted audience, "
        "give the criteria, assumptions, risks and limitations.",
        "Performance",
    ),
    Rule(
        "PF-4", "medium", "Track record from a previous firm without required disclosures",
        f"{MR}(d)(7)",
        "Performance achieved at a predecessor firm may only be used if the people responsible "
        "now manage accounts at your firm, the accounts are sufficiently similar, all similar "
        "accounts are included, and the ad clearly says the results come from another entity.",
        "State clearly that the results were achieved at another firm and keep the records "
        "showing the predecessor conditions are met.",
        "Performance",
    ),
    Rule(
        "PF-5", "high", "Implies the SEC reviewed or approved performance",
        f"{MR}(d)(3)",
        "An advertisement may not state or imply that the SEC approved or reviewed how performance "
        "was calculated or presented.",
        "Remove any wording that links the SEC to your performance figures.",
        "Performance",
    ),
    Rule(
        "PF-6", "medium", "Projected or assumed returns: check whether this is hypothetical performance",
        f"{MR}(d)(6), (e)(8); Adopting Release IA-5653 s.II.E.7",
        "The rule's definition of hypothetical performance covers projected returns of a portfolio, so a "
        "case study or illustration that projects an outcome or assumes a rate of return may fall under "
        "it. Whether it does depends on how it is presented; an examiner will want to see that someone "
        "reviewed it.",
        "Have the CCO decide whether this is hypothetical performance. If it is, keep it off public pages "
        "or meet the (d)(6) conditions. If it is a generic planning illustration, label it clearly as "
        "hypothetical, state the assumptions, and say that actual results will differ.",
        "Performance",
    ),
    # ---- Media mentions ----
    Rule(
        "GP-5", "medium", "\"As seen in\" media claim to substantiate",
        f"{MR}(a)(1)-(3); {RA_2024}",
        "An \"As seen in\" or \"Featured in\" line with media names or logos implies independent "
        "recognition. The April 2024 risk alert cites \"seen on\" claims where the appearance was in fact "
        "a paid advertisement or placement. A media mention is not a third-party rating, but it is still "
        "a statement the firm must be able to substantiate.",
        "Keep a copy of each article or appearance in your file. If any placement was paid or sponsored, "
        "say so next to the logo or remove it, and drop outlets you cannot document.",
        "General prohibitions",
    ),
    # ---- Retail disclosures ----
    Rule(
        "RD-1", "medium", "No Form CRS link found on the website",
        "Rule 204-5(b)(3); Form CRS General Instruction 10.A",
        "An SEC-registered adviser with retail investors must post its current Form CRS "
        "(client relationship summary) prominently on its public website, in a location and format "
        "easily accessible to retail investors. We did not find a link to it on the pages we checked.",
        "Add a clearly labeled \"Form CRS\" (Client Relationship Summary) link to your homepage "
        "footer or main menu, pointing at your current filing.",
        "Retail disclosures",
    ),
    Rule(
        "RD-2", "low", "No link to Form ADV Part 2 or adviserinfo.sec.gov",
        "Best practice, not a website requirement; brochure delivery is Rule 204-3",
        "Not required on the website, but linking to your Form ADV Part 2A brochure or your "
        "adviserinfo.sec.gov record helps prospects and examiners check who you are.",
        "Add a link to your ADV Part 2A brochure or your firm's page on adviserinfo.sec.gov.",
        "Retail disclosures",
    ),
]

RULES: dict[str, Rule] = {r.id: r for r in _RULES}
SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2}


def make_finding(
    rule_id: str,
    excerpt: str | None = None,
    location: str | None = None,
    *,
    severity: str | None = None,
    detail: str | None = None,
    title: str | None = None,
    note: str | None = None,
    source: str = "deterministic",
    match: str | None = None,
) -> Finding:
    """Build a Finding from the catalog. `note` is appended to the catalog detail."""
    r = RULES[rule_id]
    d = detail or r.detail
    if note:
        d = f"{d} {note}"
    if excerpt is not None:
        excerpt = " ".join(excerpt.split())
        if len(excerpt) > 300:
            excerpt = excerpt[:299].rstrip() + "…"
    if match is not None:
        match = " ".join(match.split())
        if not match or excerpt is None or match not in excerpt:
            match = None  # the UI highlights match inside excerpt, so it must be a substring
    return Finding(
        rule_id=r.id,
        severity=severity or r.severity,
        title=title or r.title,
        detail=d,
        citation=r.citation,
        excerpt=excerpt,
        location=location,
        fix=r.fix,
        short_fix=SHORT_FIX.get(r.id),
        source=source,
        match=match,
    )


def sort_findings(findings: list[Finding]) -> list[Finding]:
    return sorted(findings, key=lambda f: (SEVERITY_ORDER.get(f.severity, 9), f.rule_id))
