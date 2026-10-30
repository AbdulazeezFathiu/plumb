# Rule sources and wording changes vs SPEC

Checked 29-30 Oct 2026 against primary sources.

| Source | URL |
|---|---|
| Marketing Rule, 17 CFR 275.206(4)-1 (eCFR, current) | https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1 |
| Adopting release IA-5653 (Dec 2020) | https://www.sec.gov/rules/final/2020/ia-5653.pdf |
| Marketing Compliance FAQ (updated 15 Jan 2026) | https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions |
| Risk Alert, 16 Dec 2025 (testimonials, endorsements, third-party ratings) | https://www.sec.gov/files/exams-riskalert-mrkt-rule-2512-508.pdf |
| Risk Alert, 17 Apr 2024 (general prohibitions; referenced by the 2025 alert) | https://www.sec.gov/files/exams-risk-alert-marketing-observation-2024.pdf |
| Rule 204-5 (Form CRS delivery and posting) | https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-5 |
| Form CRS instructions (General Instruction 10.A) | https://www.sec.gov/files/formcrs.pdf |
| Form ADV Part 2 instructions (registration "does not imply a certain level of skill or training") | https://www.sec.gov/about/forms/formadv-part2.pdf |
| Advisers Act s.208(a) (no implied SEC sponsorship or approval) | https://www.law.cornell.edu/uscode/text/15/80b-8 |
| SEC staff letter, Dennis B. Mandell (1997): "RIA" after a name is misleading | https://www.sec.gov/divisions/investment/noaction/mandell052197.htm |

## Where the catalog differs from SPEC.md

1. **Citations for GP-1..GP-4.** The 16 Dec 2025 alert covers only testimonials, endorsements and
   third-party ratings (rule paragraphs (b) and (c)). The general prohibitions were covered by the
   **17 Apr 2024** alert, so GP items cite that one instead.
2. **TE-2 and TE-3 are conditional.** (b)(1)(i)(B) requires the compensation disclosure only "if
   applicable", and (b)(1)(i)(C) asks for a statement of *any* material conflicts. A missing statement is
   therefore not a violation by itself. Both are medium severity and worded "we found no statement either
   way". Only TE-1 (client or non-client status) is unconditional, so only TE-1 is high.
3. **TE-1 placement.** The adopting release (p. 90) and the 2025 alert say the disclosure must sit
   *within* the testimonial and be at least as prominent. A hyperlinked or separated disclosure does not
   count. The engine reports these as medium, with that explanation.
4. **TE-4.** The written-agreement requirement applies when total compensation is **more than $1,000
   (cash or non-cash) in the preceding 12 months** ((e)(2) de minimis means $1,000 or less). The alert
   adds that firms splitting payments under $1,000 still cross the threshold once the total exceeds it.
   This is a register check only; it can't be seen on a website.
5. **TE-5.** There is no stand-alone rule for review widgets. Imported reviews become the adviser's
   testimonials under the adoption and entanglement doctrine (adopting release s.II.A.2.a), so they need
   the (b)(1) disclosures. The alert specifically cites imported third-party reviews with no client-status
   disclosure, and gift cards given for reviews.
6. **TR-1/TR-2.** (c)(2)(i) asks for both "the date on which the rating was given **and** the period of
   time upon which the rating was based". The alert also flags year ranges ("annually since 2019") that
   cover years the firm did not win.
7. **TR-4** applies only "if applicable" (where compensation was provided). The alert lists what counts:
   nomination and consideration fees, logo or reprint licences, priority placement and referral links.
   Separately, (c)(1) requires due diligence on the survey design. A website can't show that, so it is
   named in the "how to fix" text.
8. **PF-2.** The periods are 1, 5 and 10 years, each with equal prominence and ending no earlier than
   the most recent calendar year-end. "Since inception" replaces a period **only if the portfolio did not
   exist for that period**; it does not replace the 1/5/10-year set generally. Private funds are exempt.
   The FAQ allows interim figures for about a month after year-end.
9. **PF-3.** The rule doesn't ban hypothetical performance outright. It requires policies that make it
   relevant to the intended audience, plus disclosure of criteria, assumptions, risks and limitations.
   The adopting release (p. 220) says advisers "generally would not be able to" show it to a mass
   audience. So the finding is high on public channels (website, social, newsletter) and medium for
   one-to-one channels (deck, email).
10. **GP-4** combines (a)(5) (specific advice presented unfairly) and (d)(5) (extracted performance needs
    the total portfolio's results provided or offered). The 2025 FAQ also covers gross-only extracts
    shown next to the total portfolio's gross and net figures.
11. **GP-3 "RIA" after a name.** Authority for this is the 1997 Mandell staff letter, together with
    s.208(a) and (a)(3). Spelling out "registered investment adviser" is fine, but Form ADV Part 2
    then calls for the statement that registration does not imply skill or training.
12. **RD-1** cites **Rule 204-5(b)(3)** and **Form CRS General Instruction 10.A** ("post the current
    version ... prominently on your public website, if you have one, in a location and format that is
    easily accessible for retail investors"). It applies to SEC-registered advisers with retail
    investors. It is medium severity because it is not part of the Dec 2025 alert, and because a crawl
    of up to 8 pages can't prove a negative. The engine says nothing when a disclosures or compliance
    page couldn't be read. Form CRS is only for SEC-registered advisers (Form ADV General Instructions:
    Part 3 applies to advisers "registered or applying for registration with the SEC"; Rule 204-5(a)
    "If you are registered under the Act"), so `app/crs.py` adjusts RD-1 after the scan: kept when the
    SEC roster lists the site's domain, dropped when the site says it is state-registered, and worded
    "if you are SEC-registered" otherwise. In-app reviews use the firm profile's registration.
13. **Award lexicon.** NAPFA (in SPEC's list) is a membership, not a third-party rating, so it is
    **not** flagged. "As seen in Forbes/Barron's" media logos are not ratings either and are excluded.
    Only named rankings (Forbes Best-in-State, Barron's Top, Five Star Wealth Manager, and similar)
    are flagged.
14. The Marketing Rule applies to SEC-registered advisers. State-registered advisers fall under
    similar state rules (NASAA model rule), but the citations here are federal.
