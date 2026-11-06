"""Deterministic Marketing Rule detectors over plain text.

Design goal: a finding is only raised with an evidence excerpt, and every detector errs towards
silence. The cold email and the public check both live or die on findings being right, so a missed
issue is cheaper than a wrong one.

Text conventions (produced by htmltext.extract for web pages, but plain prose works too):
- one block (paragraph, heading, list item, table cell) per line;
- quoted blocks (<blockquote>, <q>) arrive wrapped in curly quotes;
- images with meaningful alt text or filenames arrive as "[image: ...]".
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass

from .catalog import make_finding, sort_findings
from .models import Finding

# --------------------------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------------------------

_SENT_END = re.compile(r"[.!?]['\"”’)]*(?=\s|$)|\n")
_NEG = re.compile(
    r"\b(?:not|never|no|without|cannot|nor|nothing|none|neither|isn't|aren't|don't|doesn't|didn't|"
    r"can't|won't|wouldn't|shouldn't|couldn't|unable|impossible)\b|n't\b",
    re.I,
)
_YEAR = re.compile(r"(?<![\d©$,.])(?:19[89]\d|20[0-3]\d)(?![\d%,])")
_COPYRIGHT = re.compile(r"(?:©|\(c\)|copyright)\s*(?:\d{4}\s*[-–]\s*)?$", re.I)


def _sentence_bounds(t: str, s: int, e: int) -> tuple[int, int]:
    a = max(t.rfind(".", 0, s), t.rfind("!", 0, s), t.rfind("?", 0, s), t.rfind("\n", 0, s))
    # a "." inside a number like 12.5% or an initial is not a sentence end: step back once
    while a > 0 and a + 1 < len(t) and t[a] == "." and t[a + 1].isdigit():
        a = max(t.rfind(".", 0, a), t.rfind("!", 0, a), t.rfind("?", 0, a), t.rfind("\n", 0, a))
    start = a + 1
    m = _SENT_END.search(t, e)
    while m and m.group(0) == "." and m.start() + 1 < len(t) and t[m.start() + 1].isdigit():
        m = _SENT_END.search(t, m.end())
    end = m.end() if m else len(t)
    return start, end


def _sentence(t: str, s: int, e: int) -> str:
    a, b = _sentence_bounds(t, s, e)
    return t[a:b]


def _excerpt(t: str, s: int, e: int, side: int = 120, limit: int = 300) -> str:
    """The sentence around t[s:e], centred on the match: about `side` chars either side,
    trimmed to word boundaries, with an ellipsis wherever text was cut."""
    a, b = _sentence_bounds(t, s, e)
    side = max(20, min(side, (limit - (e - s) - 2) // 2))
    lo, hi = max(a, s - side), min(b, e + side)
    if lo > a:
        sp = t.find(" ", lo, s)
        lo = sp + 1 if sp != -1 else lo
    if hi < b:
        sp = t.rfind(" ", e, hi)
        hi = sp if sp != -1 else hi
    core = " ".join(t[lo:hi].split())
    # a closing quote left over from the previous sentence ("…early.' Up 22%") is not part of this one
    for q in ("'", '"', "”", "’"):
        if core.startswith(q) and core.count(q) % 2 == 1:
            core = core[1:].lstrip()
            break
    return ("…" if lo > a else "") + core + ("…" if hi < b else "")


def _negated_before(t: str, s: int, window: int = 60) -> bool:
    # sentence start by punctuation only: a line break inside a sentence ("does not\nguarantee")
    # must not hide the negation
    a = max(t.rfind(".", 0, s), t.rfind("!", 0, s), t.rfind("?", 0, s)) + 1
    pre = t[max(a, s - window):s]
    return bool(_NEG.search(pre))


def _has_year(chunk: str) -> bool:
    for m in _YEAR.finditer(chunk):
        if not _COPYRIGHT.search(chunk[max(0, m.start() - 20):m.start()]):
            return True
    return False


@dataclass
class _Ctx:
    text: str
    low: str
    location: str | None
    offsite: str  # disclosure text from other pages (e.g. a linked disclosures page)
    channel: str


def _loc(c: _Ctx, s: int) -> str:
    if c.location:
        return c.location
    para = c.text.count("\n", 0, s) + 1
    return f"paragraph {para}"


# --------------------------------------------------------------------------------------------
# GP-1 unsubstantiated / promissory claims
# --------------------------------------------------------------------------------------------

_GUARANTEE = re.compile(r"\bguarantee(?:s|d|ing)?\b", re.I)
_GUARANTEE_OBJ = re.compile(
    r"^\W{0,3}(?:\w+\W+){0,4}?(?:returns?|results|profits?|gains|growth|performance|success|"
    r"(?:to|that you(?:'ll| will)?|you(?:'ll| will))\s+(?:beat|outperform|grow|double|make|earn|"
    r"never lose|retire)|your (?:money|investments?|portfolio|principal)\s+(?:will|grows?))",
    re.I,
)
_GUARANTEE_SKIP = re.compile(
    r"past performance|no assurance|fdic|guaranteed by|government|treasur|\bbonds?\b|annuit|insurance|almost|nearly|virtually|"
    r"satisfaction|money[- ]back|fee|cannot|can't|nobody|no one|no (?:investment|strategy)",
    re.I,
)
_RISKFREE = re.compile(r"\b(?:risk[- ]free|no[- ]risk|zero[- ]risk|without (?:any )?risk)\b", re.I)
_RISKFREE_AFTER_SKIP = re.compile(
    r"^\W{0,2}(?:rate|asset|interest|return rate|consult\w*|obligation|meeting|call|trial|"
    r"introductory|conversation|review|no[- ]obligation|initial|discovery|first)",
    re.I,
)
_SUPERLATIVE = re.compile(
    r"(?:\b(?:the|our (?:area|city|region|state)'s|[A-Z][a-z]+(?: [A-Z][a-z]+)?'s)\s+"
    r"(?:very\s+)?best\s+(?:independent\s+|fee[- ]only\s+|local\s+)?"
    r"(?:financial|wealth|investment|retirement|fiduciary)\s+"
    r"(?:advis[oe]rs?|planners?|firms?|managers?|management firm|planning firm|team)\b"
    r"|#\s?1\s+(?:rated\s+|ranked\s+)?(?:financial|wealth|investment|retirement|fiduciary|advis[oe]r|planner|firm|ria)"
    r"|\bnumber[- ]one\s+(?:rated\s+|ranked\s+)?(?:financial|wealth|investment|retirement|advis[oe]r|planner|firm)"
    r"|\btop[- ]rated\s+(?:financial|wealth|investment|retirement|fiduciary|advis[oe]r|planner|firm|ria))",
    re.I,
)
_SUPERLATIVE_PRE_SKIP = re.compile(
    r"(?:choos\w*|find\w*|select\w*|pick\w*|how to|looking for|search\w* for|which|hire|hiring|"
    r"what makes|is (?:he|she|it|this)|vet\w*|compar\w*|identify\w*)\W+(?:\w+\W+){0,3}$",
    re.I,
)
_BEAT = re.compile(
    r"\b(?:beat|beats|beating|outperform(?:s|ed|ing)?|outpac(?:e|es|ed|ing))\s+(?:the\s+)?"
    r"(?:overall\s+|broader\s+|stock\s+)?(?:market|s&p(?:\s*500)?|indexe?s|indices|benchmarks?|dow)\b",
    re.I,
)
_BEAT_SKIP = re.compile(
    r"\b(?:try|trying|tries|attempt\w*|chas\w*|hope|myth|rather than|instead of|fail\w*|rarely|"
    r"seldom|most|few|majority|studies|research|whether|if|odds|claim\w*|promise\w*|"
    r"can't|cannot|won't|don't|doesn't|not|never|no|emphasi[sz]e|focus)\b|n't\b",
    re.I,
)
_FIRST_PERSON = re.compile(r"\b(?:we|our|us|we've|we're|my)\b", re.I)


def _gp1(c: _Ctx) -> list[Finding]:
    out: list[Finding] = []
    t = c.text
    for m in _GUARANTEE.finditer(t):
        sent = _sentence(t, m.start(), m.end())
        if _GUARANTEE_SKIP.search(sent) or _negated_before(t, m.start()):
            continue
        after = t[m.end():m.end() + 60]
        before = t[max(0, m.start() - 40):m.start()].lower()
        promissory = bool(_GUARANTEE_OBJ.search(after)) or re.search(
            r"\b(?:we|i)\s+(?:can\s+)?$", before
        ) and re.search(r"^\s+(?:you|your|that|to|returns|results)", after)
        if not promissory:
            continue
        out.append(make_finding("GP-1", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0),
                                severity="high", title="Promises guaranteed results",
                                note="A guarantee of returns or results cannot be substantiated."))
    for m in _RISKFREE.finditer(t):
        if _RISKFREE_AFTER_SKIP.search(t[m.end():m.end() + 30]):
            continue
        sent = _sentence(t, m.start(), m.end())
        if _negated_before(t, m.start(), 200) or re.search(r"past performance|no investment|every investment|all invest|paper[- ]trad|simulat|demo|practice account", sent, re.I):
            continue
        # "no risk" must be about investing, not "no-risk consultation"
        if not re.search(r"invest|portfolio|return|retire|money|wealth|strateg|income|growth|savings", sent, re.I):
            continue
        out.append(make_finding("GP-1", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0),
                                severity="high", title="Describes investing as risk-free",
                                note="Investing always carries risk, so a risk-free claim cannot be substantiated."))
    for m in _SUPERLATIVE.finditer(t):
        pre = t[max(0, m.start() - 50):m.start()]
        if _SUPERLATIVE_PRE_SKIP.search(pre):
            continue
        sent = _sentence(t, m.start(), m.end())
        if sent.strip().endswith("?") or _negated_before(t, m.start(), 40):
            continue
        if re.search(r"partner(?:ed|ing)? with|custod|brokerage|clearing|platform|known for their", sent, re.I):
            continue  # a superlative about a custodian or vendor, not about the adviser
        out.append(make_finding("GP-1", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0),
                                title="Superlative claim (\"best\", \"#1\", \"top-rated\")",
                                note="If it comes from an award, the award's disclosures apply; if not, keep proof on file or remove it."))
    for m in _BEAT.finditer(t):
        a, _ = _sentence_bounds(t, m.start(), m.end())
        pre = t[a:m.start()]
        if _BEAT_SKIP.search(pre) or not _FIRST_PERSON.search(pre):
            continue
        if _sentence(t, m.start(), m.end()).rstrip().endswith("?"):
            continue
        out.append(make_finding("GP-1", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0),
                                title="Claims to beat the market",
                                note="A claim to beat the market is performance: substantiate it and present it under the performance conditions, or remove it."))
    return out


# --------------------------------------------------------------------------------------------
# GP-3 misleading implication about the SEC or "RIA" as a credential
# --------------------------------------------------------------------------------------------

_SEC_APPROVED = re.compile(
    r"\b(?:SEC|Securities and Exchange Commission)[- ](?:approved|endorsed|certified|sanctioned|"
    r"recommended|accredited|licensed|vetted)\b"
    r"|\b(?:approved|endorsed|certified|sanctioned|recommended|accredited|licensed|vetted)\s+by\s+"
    r"the\s+(?:SEC|Securities and Exchange Commission|U\.?S\.? government)\b",
    re.I,
)
_RIA_AFTER_NAME = re.compile(
    r"\b([A-Z][a-z]+(?:\s+[A-Z]\.)?\s+(?:[A-Z][a-z]+[- ])?[A-Z][a-zA-Z'\-]+)\s*,\s*"
    r"(?:(?:[A-Z][A-Za-z]{1,6}|Ph\.?D\.?)®?\s*,\s*){0,4}R\.?I\.?A\.?(?![A-Za-z])"
)
_FIRM_WORDS = re.compile(
    r"\b(?:Capital|Wealth|Advis\w*|Group|LLC|Inc|Financial|Partners|Management|Investments?|"
    r"Planning|Asset|Assets|Company|Trust|Associates|Services|Securities|Fiduciary|Retirement|Family|Office|"
    r"President|Vice|Director|Manager|Officer|Channel|Senior|Associate|Partner|Head|Chief|Lead|Analyst|"
    r"Development|Operations|Compliance|Consultant|Specialist|Network|Platform|Custodian|Program)\b"
)


def _gp3(c: _Ctx) -> list[Finding]:
    out: list[Finding] = []
    t = c.text
    for m in _SEC_APPROVED.finditer(t):
        if _negated_before(t, m.start(), 80):
            continue
        sent = _sentence(t, m.start(), m.end())
        if re.search(r"does not imply|do not imply|not imply|nor (?:has|have)", sent, re.I):
            continue
        out.append(make_finding("GP-3", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0)))
    for m in _RIA_AFTER_NAME.finditer(t):
        name = m.group(1)
        if _FIRM_WORDS.search(name) or re.search(r"\b(?:as|of|for|at|with)\s*$", t[max(0, m.start() - 6):m.start()], re.I):
            continue
        out.append(make_finding("GP-3", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0),
                                title="\"RIA\" used after a person's name",
                                note="Individuals are not RIAs; the initials read like a credential."))
    return out


# --------------------------------------------------------------------------------------------
# Testimonials and endorsements TE-1..3, TE-5
# --------------------------------------------------------------------------------------------

_QUOTE = re.compile(r"[“\"]([^“”\"\n]{40,900}?)[”\"]")
_TESTI_LANG_SUBJ = re.compile(r"\b(?:I|I'm|I've|I'd|we|we've|we're|my|our|me|us|my wife|my husband)\b")
_TESTI_LANG_PRAISE = re.compile(
    r"\b(?:recommend\w*|helped|helps|help(?:ing)? (?:us|me)|trust\w*|grateful|thank\w*|highly|"
    r"pleasure|peace of mind|working with|work with|worked with|confiden\w*|comfortable|"
    r"professional\w*|knowledgeable|responsive|patient|listen\w*|best decision|couldn't be happier|"
    r"so glad|amazing|fantastic|wonderful|excellent|outstanding|great|life[- ]changing|guided|"
    r"stress|relief|secure|caring)\b",
    re.I,
)
_TESTI_HEADING = re.compile(
    r"\b(?:what (?:our|my) clients (?:say|are saying|have to say|think)|client testimonials?|"
    r"testimonials|client reviews|hear from (?:our|my) clients|client stories|kind words|"
    r"client feedback|what people are saying|reviews from (?:our )?clients|client success stories|"
    r"in their own words|client love)\b",
    re.I,
)
_ATTRIB = re.compile(
    r"^[ \t]*(?:\n[ \t]*)?[-–—~]+\s*([A-Z][A-Za-z.'\-]*(?:[ ,]+[A-Za-z&][A-Za-z.'\-&]*){0,5})"
    r"|^[ \t]*\n[ \t]*([A-Z][A-Za-z.'\-]*(?:[ ,&]+[A-Za-z&][A-Za-z.'\-&]*){0,5})[ \t]*(?:\n|$)"
)
_FAMOUS = re.compile(
    r"\b(?:buffett|einstein|franklin|graham|bogle|twain|churchill|lincoln|lynch|munger|templeton|"
    r"roosevelt|dalio|keynes|rogers|ziglar|tracy|robbins|socrates|confucius|aristotle|emerson|"
    r"seneca|thoreau|ford|jobs|gandhi|king|kiyosaki|ramsey|orman|siegel|malkiel|fama|housel|"
    r"proverb|unknown|anonymous|author|kennedy|disney|mandela|edison|carnegie|rockefeller|"
    r"morgan|soros|drucker|covey|angelou|bezos|musk|gates|swensen|marks|samuelson|livermore|baruch)\b",
    re.I,
)
_STAFF_TITLE = re.compile(
    r"\b(?:founder|co-founder|ceo|president|principal|partner|advis[oe]r|planner|cfp|cfa|chfc|"
    r"owner|managing|director|chief|officer|wealth manager|portfolio manager)\b",
    re.I,
)
_CLIENT_STATUS = re.compile(
    r"\b(?:current|former|existing|actual|prior|past|non)[- ]?clients?\b"
    r"|\bclients? (?:since|for \d|of (?:the firm|ours|[A-Z]))"
    r"|\b(?:is|are|was|were) (?:a |an |all |not )?(?:current |former |existing )?clients?\b"
    r"|\bnot (?:a |our |current )?clients?\b"
    r"|[-–—,]\s*(?:long[- ]?time\s+|happy\s+|satisfied\s+)?clients?\b"
    r"|\b(?:testimonials?|reviews?|endorsements?)\b[^.\n]{0,80}\b(?:provided|given|written|submitted|made) by\b[^.\n]{0,30}\bclients?"
    r"|\b(?:testimonials?|reviews?)\b[^.\n]{0,120}\b(?:opinions?|experiences?|views?) of\b[^.\n]{0,30}\bclients?",
    re.I,
)
# Naming the person as the adviser's client states their client status: "my client Jordan",
# "one of our clients", "clients like Jenna", "a client of ours".
_CLIENT_NAMED = re.compile(
    r"\b(?:my|our)\s+(?:(?:amazing|wonderful|awesome|longtime|long-time|dear|valued|current|fantastic|great|lovely)\s+)?"
    r"clients?,?\s+(?-i:[A-Z])[a-z]+"
    r"|\bone of (?:my|our) (?:\w+ )?clients\b|\bclients? of (?:ours|mine)\b|\bclients? like (?-i:[A-Z])[a-z]+",
    re.I,
)
_COMPENSATION = re.compile(
    r"\bcompensat\w*|\b(?:were|was|is|are|not|un)[- ]?paid\b|\bno (?:cash|payment|fee|remuneration)|"
    r"\bnon-cash\b|\bgift cards?\b|\bremunerat\w*|\bpaid (?:testimonial|endorsement|promoter|for)",
    re.I,
)
_CONFLICT = re.compile(r"\bconflicts? of interest\b|\bmaterial conflicts?\b|\bconflicts?\b", re.I)
_STARS = re.compile(
    r"★{4,5}|⭐{4,5}|\b[45](?:\.\d)?\s*(?:out of 5|/\s?5)\s*(?:stars?)?\b|\b[45](?:\.\d)? stars?\b"
    r"|\b(?:google|yelp|facebook|wealthtender|indyfin|trustpilot)\s+(?:reviews?|rating)\b"
    r"|\bbased on \d+ (?:google |client )?reviews\b|\bverified reviews?\b",
    re.I,
)
_THIRD_PARTY_REVIEW_SRC = re.compile(r"\b(google|yelp|facebook|trustpilot|birdeye|wealthtender|indyfin)\b", re.I)
_SELF_DISCLOSING_WIDGETS = {"wealthtender", "indyfin"}
_REVIEW_POLICY = re.compile(r"\b(?:do not|don't|does not|never|not permitted|prohibit\w*)\b[^.\n]{0,60}\b(?:testimonials?|reviews?)\b", re.I)


@dataclass
class _Testimonial:
    start: int
    end: int
    excerpt: str
    match: str


def _find_testimonials(c: _Ctx) -> list[_Testimonial]:
    t = c.text
    headings = [m.start() for m in _TESTI_HEADING.finditer(t) if not _REVIEW_POLICY.search(_sentence(t, m.start(), m.end()))]
    found: list[_Testimonial] = []
    for m in _QUOTE.finditer(t):
        body = m.group(1)
        if len(body.split()) < 8 or body.rstrip().endswith("?") or body.count("?") >= 2:
            continue
        attrib_m = _ATTRIB.match(t[m.end():m.end() + 90])
        attrib = (attrib_m.group(1) or attrib_m.group(2) or "") if attrib_m else ""
        near_attrib = t[m.end():m.end() + 120]
        attrib_line = near_attrib.lstrip("\n").split("\n")[0][:80]
        if _FAMOUS.search(attrib) or _FAMOUS.search(attrib_line):
            continue
        if _STAFF_TITLE.search(attrib_line) and not re.search(r"\bclient", attrib_line, re.I):
            continue  # a quote from the firm's own people: affiliation is apparent
        # a testimonial talks about someone: the adviser, the team, "you"
        other = re.search(r"\b(?:he|she|they|them|his|her|their|you|your|team|firm|staff|everyone|advis[oe]rs?|planner)\b", body, re.I) \
            or re.search(r"(?<![.!?] )\b(?!I\b)[A-Z][a-z]{2,}", body[1:])
        if not other:
            continue
        praise = bool(_TESTI_LANG_SUBJ.search(body) and _TESTI_LANG_PRAISE.search(body))
        under_heading = any(0 <= m.start() - h <= 2500 for h in headings)
        # without a testimonial heading, insist on a singular first-person voice: firm self-quotes
        # ("we've grown our firm into...") use "we"
        if not under_heading and not re.search(r"\b(?:I|I'm|I've|I'd|me|my)\b", body):
            continue
        # need first-person praise AND (an attribution, or a testimonial heading above it)
        if not praise or not (attrib or under_heading):
            continue
        # quotes that read like the firm talking about itself are not testimonials
        if re.search(r"\b(?:our clients|our firm|our team|we believe|we help|our mission|our philosophy)\b", body, re.I) and not under_heading:
            continue
        quote = " ".join(m.group(0).split())
        tail = (" " + " ".join(attrib_line.split())) if attrib else ""
        if len(quote) + len(tail) > 300:  # keep the opening and the attribution, cut the middle
            room = max(60, 300 - len(tail) - 2)
            cut = quote.rfind(" ", 0, room)
            quote = quote[:cut if cut > 40 else room].rstrip() + "…" + quote[-1]
        excerpt = quote + tail
        opening = quote[:80]
        sp = opening.rfind(" ")
        mt = opening[:sp] if len(quote) > 80 and sp > 20 else opening.rstrip("…")
        found.append(_Testimonial(m.start(), m.end(), excerpt, mt))
    return found


def _clusters(items: list[_Testimonial], gap: int = 1500) -> list[list[_Testimonial]]:
    out: list[list[_Testimonial]] = []
    for it in sorted(items, key=lambda x: x.start):
        if out and it.start - out[-1][-1].end <= gap:
            out[-1].append(it)
        else:
            out.append([it])
    return out


def _te(c: _Ctx, context: dict) -> list[Finding]:
    out: list[Finding] = []
    t = c.text
    testis = [] if context.get("legal_page") else _find_testimonials(c)
    page_all = t + "\n" + c.offsite
    # an explicit testimonial disclosure anywhere on the same page covers every testimonial on it
    lines = t.split("\n")
    page_stmt = []
    for i, ln in enumerate(lines):
        if re.search(r"\b(?:testimonials?|reviews?|endorsements?)\b", ln, re.I) and len(ln) > 40:
            page_stmt.append(" ".join(lines[i:i + 4]))  # the disclosure block and what follows it
    page_stmt_txt = "\n".join(page_stmt)
    for cl in _clusters(testis):
        s = max(0, cl[0].start - 400)
        e = min(len(t), cl[-1].end + 900)
        near = t[s:e] + "\n" + page_stmt_txt
        first = cl[0]
        loc = _loc(c, first.start)
        n = len(cl)
        many = f" ({n} testimonials in this section)" if n > 1 else ""
        heading_client = any(
            0 <= first.start - h.start() <= 2500 and re.search(r"client", h.group(0), re.I)
            for h in _TESTI_HEADING.finditer(t)
        )
        if not _CLIENT_STATUS.search(near) and not _CLIENT_NAMED.search(near):
            if heading_client:
                out.append(make_finding("TE-1", first.excerpt, loc, match=first.match, severity="medium",
                                        title="Testimonial does not say the person is a current client",
                                        note="The section heading calls them clients, but the rule asks for a clear statement that each person is a current client (or not), shown with the testimonial." + many))
            elif _CLIENT_STATUS.search(page_all) and re.search(r"testimonial|review|endorse", page_all, re.I):
                out.append(make_finding("TE-1", first.excerpt, loc, match=first.match, severity="medium",
                                        note="A client-status statement exists elsewhere on the site, but not next to the testimonial; the risk alert treats separated or hyperlinked disclosures as not clear and prominent." + many))
            else:
                out.append(make_finding("TE-1", first.excerpt, loc, match=first.match, note=many.strip() or None))
        if not _COMPENSATION.search(near) and not _COMPENSATION.search(c.offsite):
            out.append(make_finding("TE-2", first.excerpt, loc, match=first.match))
        if not _CONFLICT.search(near) and not _CONFLICT.search(c.offsite):
            out.append(make_finding("TE-3", first.excerpt, loc, match=first.match))

    # one finding per rule per page: the first testimonial section stands for the rest
    seen_rules: set[str] = set()
    deduped = []
    for f in out:
        if f.rule_id in seen_rules:
            continue
        seen_rules.add(f.rule_id)
        deduped.append(f)
    out = deduped

    # TE-5: reviews pulled from third-party sites (visible star/review text, or widgets in markup)
    widgets = [w.lower() for w in (context.get("widgets") or [])]
    star_hits = []
    for m in _STARS.finditer(t):
        if _REVIEW_POLICY.search(_sentence(t, m.start(), m.end())):
            continue
        star_hits.append(m)
    src_named = None
    for m in star_hits:
        mm = _THIRD_PARTY_REVIEW_SRC.search(t[max(0, m.start() - 150):m.end() + 150])
        if mm:
            src_named = mm.group(1).lower()
            break
    generic_widgets = [w for w in widgets if w not in _SELF_DISCLOSING_WIDGETS]
    if not re.search(r"\breviews?\b|\bstars?\b|★|testimonial|rated", t, re.I):
        generic_widgets = []  # e.g. an Elfsight Instagram feed: no sign it is a review widget
    has_third_party = (star_hits and src_named and src_named not in _SELF_DISCLOSING_WIDGETS) or generic_widgets
    if has_third_party and not _CLIENT_STATUS.search(t):
        elsewhere_note = None
        if _CLIENT_STATUS.search(c.offsite):
            elsewhere_note = "A testimonial disclosure exists on another page of the site, but not with these reviews."
        if star_hits:
            m = star_hits[0]
            ex = _excerpt(t, m.start(), m.end())
            mt = m.group(0)
            loc = _loc(c, m.start())
        else:
            ex = f"Embedded review feed in the page code ({', '.join(sorted(set(generic_widgets)))})"
            mt = None
            loc = c.location or "page"
        out.append(make_finding("TE-5", ex, loc, match=mt, note=elsewhere_note))
    return out


# --------------------------------------------------------------------------------------------
# Third-party ratings TR-1..4
# --------------------------------------------------------------------------------------------

_AWARDS: list[tuple[str, re.Pattern, bool]] = [
    # (provider, pattern, award name itself identifies the provider)
    ("Five Star Professional", re.compile(
        r"\bfive[- ]?star (?:wealth managers?|professional|award(?:ee)?s?)\b|\b5[- ]?star wealth managers?\b", re.I), True),
    ("Forbes", re.compile(
        r"\bforbes(?:\s*/\s*shook)?\s+(?:america'?s\s+)?(?:best[- ]in[- ]state|top\s+(?:wealth|financial|ria|women|next[- ]gen|advis)|"
        r"best\s+(?:wealth|financial|ria))|\bbest[- ]in[- ]state wealth (?:advisors?|management teams?)", re.I), True),
    ("Barron's", re.compile(
        r"\bbarron'?s\s+(?:top|hall of fame|best|\d[\d,]*\s+top|1,?200|100\b|winner)|\btop (?:\d[\d,]* )?(?:independent |financial )?advisors?\b[^.\n]{0,30}\bbarron'?s", re.I), True),
    ("Investopedia", re.compile(r"\binvestopedia(?:'s)?\s+(?:top\s*100|100\s+top|100\s+most influential|top\s+financial)", re.I), True),
    ("AdvisorHub", re.compile(r"\badvisorhub(?:'s)?\s+(?:advisors? to watch|top|ranking|fastest|\d)", re.I), True),
    ("Financial Times", re.compile(r"\b(?:financial times|ft)\s*(?:'s\s*)?(?:top\s*)?(?:300|401|400)\b", re.I), True),
    ("CNBC", re.compile(r"\bcnbc(?:'s)?\s+(?:fa\s*100|top\s*100|financial advisor 100|top financial)", re.I), True),
    ("InvestmentNews", re.compile(r"\binvestment\s?news(?:'s)?\s+(?:top|40 under 40|best places to work|excellence|icon|award|women to watch)", re.I), True),
    ("Financial Advisor magazine", re.compile(r"\bfinancial advisor magazine(?:'s)?\s+(?:ria|top|annual)", re.I), True),
    ("WealthManagement.com", re.compile(r"\bwealth\s?management\.com industry awards?\b", re.I), True),
    ("Expertise.com", re.compile(r"\bexpertise(?:\.com)?\s+(?:best|top)\s+(?:financial|wealth|investment)|\bexpertise\.com\b[^.\n]{0,40}\b(?:best|top|award|winner)", re.I), True),
    ("AdvisoryHQ", re.compile(r"\badvisoryhq\b", re.I), True),
    ("ThreeBestRated", re.compile(r"\bthree ?best ?rated\b", re.I), True),
    ("Medallion / Accredited Investors", re.compile(r"\b(?:smartasset|nerdwallet|kiplinger)(?:'s)?\s+(?:top|best)\s+(?:financial|wealth)", re.I), True),
    ("generic", re.compile(
        r"\b(?:named|ranked|recognized|selected|honored|honoured|awarded|voted|chosen)\s+(?:as\s+)?(?:one of\s+)?(?:the\s+)?"
        r"(?:(?:top|best)\s+(?:\d[\d,]*\s+)?|#\s?\d+\s+)(?:independent\s+|fee[- ]only\s+|registered\s+)?"
        r"(?:financial|wealth|investment|retirement|ria|advis[oe]rs?|planners?|firms?|places to work)", re.I), False),
    ("generic", re.compile(r"\breaders'? choice\b|\bbest of (?:the )?[A-Z][a-z]+(?: [A-Z][a-z]+)?\s+(?:19|20)\d\d\b"), False),
]
_PERIOD = re.compile(
    r"research period|evaluation period|time period|survey period|period (?:of|from|between|ending|covered)|"
    r"based on (?:data|information|research|criteria|an evaluation|a survey)[^.\n]{0,80}?\b(?:from|through|between|as of|for|ending|during)\b|"
    r"data as of|as of (?:[A-Z][a-z]+ \d{1,2}, )?\d{4}|(?:from|between) (?:[A-Z][a-z]+ \d{1,2},? )?\d{4}\s*(?:to|and|through|-|–)|"
    r"for the (?:\d+[- ])?(?:year|period|months?|twelve)|during (?:the )?(?:\d{4}|period|year)|"
    r"(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s+\d{4}\s*(?:-|–|to|through)|"
    r"\d{1,2}/\d{1,2}/\d{2,4}\s*(?:-|–|to|through)\s*\d{1,2}/\d{1,2}/\d{2,4}|(?:19|20)\d\d\s*(?:-|–|to|through)\s*(?:19|20)\d\d",
    re.I,
)
_RATING_COMP = re.compile(
    r"\bfees?\b|\bpaid\b|\bpay(?:ment|s)?\b|\bcompensat\w*|\bno (?:cost|charge)\b|\bpurchas\w*|\blicens\w*|\bsponsor\w*",
    re.I,
)
_PROVIDER_NAMED = re.compile(r"\b(?:by|from|of)\s+(?:the\s+)?[A-Z][A-Za-z&.'’]+(?:\s+[A-Z][A-Za-z&.'’]+)*")
_MEDIA_ONLY = re.compile(r"\b(?:as (?:seen|featured) (?:in|on)|featured in|quoted in|appeared in|interviewed by|contributor)\b", re.I)


_RATING_WORDS = re.compile(r"award|rating|ranking|ranked|list|recogni|considered|nominat|selected|logo|publication|survey|honor|winner", re.I)


def _comp_about_rating(chunk: str) -> bool:
    for sent in re.split(r"(?<=[.!?])\s+|\n", chunk):
        if _RATING_COMP.search(sent) and _RATING_WORDS.search(sent):
            return True
    return False


_AWARD_DISCLAIMER = re.compile(
    r"construed|not indicative|no guarantee|not a guarantee|criteria|methodology|considered for|research period|"
    r"based on|questionnaire|survey|not (?:be )?(?:an )?endorsement|do not pay|does not pay|fee (?:was|is) paid|"
    r"issued|published on|eligib",
    re.I,
)


@dataclass
class _Award:
    provider: str
    branded: bool
    start: int
    end: int


def _find_awards(t: str) -> list[_Award]:
    hits: list[_Award] = []
    for provider, pat, branded in _AWARDS:
        for m in pat.finditer(t):
            pre = t[max(0, m.start() - 60):m.start()]
            if _MEDIA_ONLY.search(pre) and not re.search(r"award|named|ranked|rated", t[m.start():m.end() + 40], re.I):
                continue
            if _REVIEW_POLICY.search(_sentence(t, m.start(), m.end())):
                continue
            if any(h.start <= m.start() < h.end or m.start() <= h.start < m.end() for h in hits):
                continue
            hits.append(_Award(provider, branded, m.start(), m.end()))
    return sorted(hits, key=lambda a: a.start)


def _tr(c: _Ctx) -> list[Finding]:
    t = c.text
    awards = _find_awards(t)
    if not awards:
        return []
    page_all = t + "\n" + c.offsite
    # worst outcome per (rule, provider) keeps one finding per award per page
    best: dict[tuple[str, str], Finding] = {}
    rank = {"high": 0, "medium": 1, "low": 2}

    def keep(f: Finding, provider: str) -> None:
        k = (f.rule_id, provider)
        if k not in best or rank[f.severity] < rank[best[k].severity]:
            best[k] = f

    for a in awards:
        # a mention inside the award's own disclaimer text is not a separate claim
        if _AWARD_DISCLAIMER.search(_sentence(t, a.start, a.end)):
            continue
        # the award's own section: the risk alert objects to disclosures at the bottom of the page or
        # behind a link, not to a disclosure paragraph in the same section a few lines down
        near = t[max(0, a.start - 1500):min(len(t), a.end + 3000)]
        award_line = t[max(0, a.start - 60):a.end + 60]
        ex = _excerpt(t, a.start, a.end)
        mt = t[a.start:a.end]
        loc = _loc(c, a.start)
        prov_label = a.provider if a.provider != "generic" else "the award"
        # provider text for the whole page: does a disclosure that names this provider exist?
        if a.provider != "generic":
            pkey = a.provider.split()[0].lower().rstrip("'s")
            elsewhere_blocks = [blk for blk in re.split(r"\n", page_all) if pkey in blk.lower() and len(blk) > 120]
        else:
            elsewhere_blocks = [blk for blk in re.split(r"\n", page_all) if re.search(r"award|rating|ranking|recogni", blk, re.I) and len(blk) > 120]
        elsewhere = "\n".join(elsewhere_blocks)

        checks = [
            ("TR-1", lambda s: _has_year(s)),
            ("TR-2", lambda s: bool(_PERIOD.search(s))),
            ("TR-4", lambda s: _comp_about_rating(s)),
        ]
        for rid, ok in checks:
            if ok(award_line if rid == "TR-1" else near) or (rid == "TR-1" and ok(near)):
                continue
            if elsewhere and ok(elsewhere):
                keep(make_finding(rid, ex, loc, match=mt, severity="medium",
                                  note=f"A disclosure for {prov_label} appears elsewhere on the site but not next to the award; the risk alert says disclosures placed away from the rating or behind a link are not clear and prominent."), a.provider)
            else:
                keep(make_finding(rid, ex, loc, match=mt), a.provider)
        if not a.branded and not _PROVIDER_NAMED.search(t[a.start:a.end + 120]):
            keep(make_finding("TR-3", ex, loc, match=mt), a.provider)
    return list(best.values())


# --------------------------------------------------------------------------------------------
# Performance PF-1..5, GP-4
# --------------------------------------------------------------------------------------------

_PCT = re.compile(r"(?<![\w.])[-+]?\d{1,3}(?:\.\d{1,2})?\s?%")
_PERF_WORD = re.compile(
    r"\b(?:return(?:s|ed)?|annuali[sz]ed|performance|gain(?:s|ed)?|outperform\w*|grew|growth of|ytd|"
    r"year[- ]to[- ]date|since inception|cumulative|compound(?:ed)? annual|cagr|alpha|up \d)",
    re.I,
)
_OWN_SUBJECT = re.compile(r"\b(?:our|my|we|we've|the firm'?s?|composite|clients'?|client's)\b", re.I)
_PERF_EXCLUDE = re.compile(
    r"\b(?:the )?(?:s&p(?: 500)?|dow(?: jones)?|nasdaq|market|stocks?|index|equities|bonds)\s+(?:has|have|had|returned|gained|grew|averaged|lost|fell|rose)|historically|"
    r"on average|average (?:annual )?return of|inflation|interest rates?|savings (?:rate|account)|treasur|"
    r"\bcd\b|withdrawal|tax (?:rate|bracket)|mortgage|social security|\brule\b|\bassume|assumption|"
    r"hypothetical example|for (?:example|illustrat)|illustrat\w*|e\.g\.|such as|if you|would (?:grow|be)|"
    r"\bfees? (?:of|are|is|range)|%\s+(?:\w+\s+){0,2}fees?\b|performance fee|incentive fee|of (?:assets|aum)|"
    r"\bof (?:our |all )?(?:clients|households|investors|people|americans|advisors|retirees)|"
    r"according to|theory|studies|study|research (?:shows|suggests)|survey|\bprojected\b|\bprojections?\b",
    re.I,
)
_HAS_NET = re.compile(
    r"\bnet of (?:all |advisory |management |investment |actual |model )?(?:fees|expenses|advisory)|"
    r"\bafter (?:all |advisory |management |investment )?fees\b|\bnet (?:performance|returns?|of fees)\b",
    re.I,
)
_HAS_GROSS = re.compile(
    r"\bgross of (?:all )?fees|\bbefore (?:the deduction of )?(?:advisory |management )?fees|\bgross (?:performance|returns?)\b|"
    r"\bdo(?:es)? not (?:reflect|include) (?:the )?(?:deduction of )?(?:advisory |management |investment )?fees",
    re.I,
)
_P1 = re.compile(r"\b(?:1|one)[- ](?:year|yr)\b|\b1[- ]?y(?:r|ear)?\b|\btrailing (?:1|one|twelve|12)\b", re.I)
_P5 = re.compile(r"\b(?:5|five)[- ](?:years?|yr)\b|\b5[- ]?yr?\b", re.I)
_P10 = re.compile(r"\b(?:10|ten)[- ](?:years?|yr)\b|\b10[- ]?yr?\b", re.I)
# what follows "5 years" when it is not a performance period: "retire 5 years early", "10 years of
# experience", "a 5-year-old", "5 years ago"
_NOT_PERIOD_AFTER = re.compile(
    r"^[\s-]*(?:early|earlier|sooner|later|ahead|ago|from now|old|older|younger|of (?:experience|service|marriage|retirement|"
    r"working|helping|serving|practice)|in (?:business|practice|the (?:industry|business))|experience|anniversary|"
    r"stars?\b|plan|horizon|before|after|until|left|away|younger)",
    re.I,
)
_YTD = re.compile(
    r"\b(?:ytd|year[- ]to[- ]date|this year|so far (?:this|in (?:the )?)year|(?:in|for) 20\d\d so far|since (?:january|jan\.?) 1)\b",
    re.I,
)


def _has_period(pat: re.Pattern, region: str) -> bool:
    for m in pat.finditer(region):
        if _NOT_PERIOD_AFTER.search(region[m.end():m.end() + 30]):
            continue
        if re.search(r"\bretir\w*\s+$", region[max(0, m.start() - 12):m.start()], re.I):
            continue
        return True
    return False


_INCEPTION = re.compile(r"since inception|inception[- ]to[- ]date|life of (?:the )?(?:portfolio|composite|strategy)", re.I)
_HYPO = re.compile(
    r"\b(?:back[- ]?test(?:ed|ing|s)?|hypothetical (?:performance|returns?|results|portfolio|track record)|"
    r"simulated (?:performance|returns?|results|track record)|model (?:portfolio )?(?:performance|returns?|results)|"
    r"pro[- ]forma (?:performance|returns?))\b",
    re.I,
)
_PREDECESSOR = re.compile(
    r"\bpredecessor (?:firm |adviser |advisor )?(?:performance|track record|returns?)\b|"
    r"\b(?:track record|performance|returns?)\b[^.\n]{0,80}\b(?:at|from|with|while at)\s+(?:my|our|his|her|their)\s+"
    r"(?:previous|prior|former|predecessor)\s+(?:firm|employer|company|adviser|advisor)",
    re.I,
)
_SEC_PERF = re.compile(
    r"\b(?:SEC|Securities and Exchange Commission)\b[^.\n]{0,60}\b(?:reviewed|approved|verified|audited|certified|validated)\b"
    r"[^.\n]{0,40}\b(?:performance|returns?|results|track record)"
    r"|\b(?:performance|returns?|results|track record)\b[^.\n]{0,60}\b(?:reviewed|approved|verified|audited|certified|validated)\s+by\s+the\s+(?:SEC|Securities and Exchange Commission)",
    re.I,
)
_PICKS = re.compile(
    r"\b(?:our|my|we)\b[^.\n]{0,60}\b(?:picks?|recommendations?|recommended|bought|calls?|trades?|positions?)\b"
    r"[^.\n]{0,80}\b(?:rose|gained|soared|jumped|returned|is up|was up|climbed|doubled|tripled|surged)\b[^.\n]{0,30}"
    r"(?:\d{1,4}(?:\.\d+)?\s?%|doubled|tripled)",
    re.I,
)


_PERF_NEAR = re.compile(
    r"\b(?:return(?:s|ed)?|annuali[sz]ed|gain(?:s|ed)?|outperform\w*|grew|ytd|year[- ]to[- ]date|since inception|"
    r"cumulative|cagr|net of fees|gross of fees|up|rose|increased)\b",
    re.I,
)
_NOT_PERF_NEAR = re.compile(
    r"\b(?:expense|expenses|fee|fees|cost|costs|ratio|rate|rates|tax|taxes|inflation|withdraw\w*|allocation|"
    r"weight\w*|stake|discount|commission|load|savings|spending|probability|chance|odds)\b",
    re.I,
)


def _perf_mentions(t: str) -> list[tuple[int, int]]:
    hits = []
    for m in _PCT.finditer(t):
        a, b = _sentence_bounds(t, m.start(), m.end())
        sent = t[a:b]
        if not _PERF_WORD.search(sent) or not _OWN_SUBJECT.search(sent):
            continue
        # the percentage itself must be a return figure: a performance word right next to it,
        # and no fee/expense/rate word right next to it
        pre = t[max(a, m.start() - 45):m.start()]
        post = t[m.end():min(b, m.end() + 25)]
        if not _PERF_NEAR.search(pre + " " + post):
            continue
        tight = t[max(a, m.start() - 25):m.start()] + " " + post
        tight = re.sub(r"\b(?:net|gross|after|before) (?:of )?(?:all )?(?:advisory |management )?fees\b", " ", tight, flags=re.I)
        if _NOT_PERF_NEAR.search(tight):
            continue
        if _PERF_EXCLUDE.search(sent) or _HYPO.search(sent):
            continue
        if _REVIEW_POLICY.search(sent) or re.search(r"\b(?:do not|don't|never) (?:advertise|show|publish|promise)", sent, re.I):
            continue
        hits.append((m.start(), m.end()))
    return hits


def _pf(c: _Ctx) -> list[Finding]:
    out: list[Finding] = []
    t = c.text
    page_all = t + "\n" + c.offsite
    perf = _perf_mentions(t)
    if perf:
        s, e = perf[0]
        ex = _excerpt(t, s, e)
        mt = t[s:e]
        loc = _loc(c, s)
        has_net = _HAS_NET.search(page_all)
        has_gross = _HAS_GROSS.search(page_all)
        if has_gross and not has_net:
            out.append(make_finding("PF-1", ex, loc, match=mt, title="Gross performance shown without net performance"))
        elif not has_net and not has_gross:
            out.append(make_finding("PF-1", ex, loc, match=mt, severity="medium",
                                    title="Performance shown without saying whether it is net of fees",
                                    note="We could not find whether the figures are gross or net of fees."))
        # periods: look at the region holding the performance figures
        region = t[max(0, s - 1500):min(len(t), perf[-1][1] + 1500)]
        has1, has5, has10 = (_has_period(p, region) for p in (_P1, _P5, _P10))
        inc = bool(_INCEPTION.search(region))
        if not has1 or (not inc and not (has5 and has10)):
            missing = [n for n, ok in (("1-year", has1), ("5-year", has5 or inc), ("10-year", has10 or inc)) if not ok]
            a, b = _sentence_bounds(t, s, e)
            ytd = _YTD.search(t[a:b])
            if ytd:
                out.append(make_finding(
                    "PF-2", ex, loc, match=mt,
                    title="Year-to-date performance without the required 1, 5 and 10-year periods",
                    note=(f"The {mt} figure is year-to-date (\"{ytd.group(0)}\"), which is not one of the required periods. "
                          f"Missing: {', '.join(missing)}."),
                ))
            else:
                out.append(make_finding("PF-2", ex, loc, match=mt, note=f"Missing: {', '.join(missing)}." if missing else None))
    for m in _HYPO.finditer(t):
        if _negated_before(t, m.start(), 60):
            continue
        a, b = _sentence_bounds(t, m.start(), m.end())
        sent = t[a:b]
        region = t[max(0, m.start() - 200):m.end() + 250]
        if re.search(r"for (?:example|illustrat)|illustrat\w*|hypothetical example", sent, re.I):
            continue
        if not re.search(r"\b(?:our|we|my|us)\b|\bthe (?:firm'?s?|strategy|composite|model portfolio)", sent, re.I):
            continue  # a general study ("in this backtest, front-loading beat...") is not the firm's track record
        if not (_PCT.search(region) or re.search(r"outperform|beat|grew|growth of \$", region, re.I)):
            continue
        sev = "high" if c.channel in ("website", "social", "newsletter") else "medium"
        out.append(make_finding("PF-3", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0), severity=sev))
        break
    for m in _PREDECESSOR.finditer(t):
        sent = _sentence(t, m.start(), m.end())
        if not _PCT.search(sent) and not re.search(r"outperform|beat", sent, re.I):
            continue
        out.append(make_finding("PF-4", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0)))
        break
    for m in _SEC_PERF.finditer(t):
        if _negated_before(t, m.start(), 80) or _NEG.search(t[m.start():m.end()]):
            continue
        out.append(make_finding("PF-5", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0)))
        break
    for m in _PICKS.finditer(t):
        if _negated_before(t, m.start(), 40):
            continue
        out.append(make_finding("GP-4", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0)))
        break
    return out


# --------------------------------------------------------------------------------------------
# GP-5 "As seen in" media claims
# --------------------------------------------------------------------------------------------

_MEDIA_OUTLETS = (
    r"forbes|cnbc|barron'?s|kiplinger|marketwatch|yahoo(?:!)? finance|business insider|bloomberg|reuters|"
    r"wall street journal|\bwsj\b|new york times|\bnyt\b|usa today|washington post|cnn|fox business|"
    r"money magazine|investopedia|nerdwallet|investmentnews|thinkadvisor|financial advisor magazine|"
    r"morningstar|\bnpr\b|u\.?s\.? news|time magazine|the street|thestreet|smartasset|bankrate|"
    r"financial planning magazine|wealthmanagement\.com|abc news|nbc|cbs|good morning america|today show|"
    r"entrepreneur|inc\.? magazine|fortune|the motley fool|gobankingrates|huffpost|huffington post"
)
_AS_SEEN = re.compile(r"\bas (?:seen|featured|heard|quoted) (?:in|on)\b", re.I)
_FEATURED = re.compile(r"\b(?:featured|seen|quoted) (?:in|on|by)\b", re.I)
_OUTLET = re.compile(_MEDIA_OUTLETS, re.I)
_MEDIA_DISCLOSED = re.compile(
    r"\bpaid (?:advertis\w*|placement|content|feature|promotion)|\bsponsored\b|\badvertorial\b|"
    r"\bno (?:fee|payment|compensation) (?:was )?(?:paid|provided|given)\b|\bnot (?:a )?paid\b",
    re.I,
)


def _gp5(c: _Ctx) -> list[Finding]:
    t = c.text
    hit = None
    for m in _AS_SEEN.finditer(t):
        if not _negated_before(t, m.start(), 40):
            hit = m
            break
    if hit is None:
        # "Featured in Forbes" (without "as") only counts when a known outlet is named right after it
        # or the line is a short logo-strip heading, so ordinary prose ("featured in our newsletter")
        # stays silent
        for m in _FEATURED.finditer(t):
            line_s = t.rfind("\n", 0, m.start()) + 1
            line_e = t.find("\n", m.end())
            line = t[line_s:line_e if line_e != -1 else len(t)]
            nxt = t[m.end():m.end() + 160]
            if _negated_before(t, m.start(), 40) or re.search(r"\b(?:our|my|this|the) (?:newsletter|blog|podcast|webinar|video|guide)", nxt[:40], re.I):
                continue
            if _OUTLET.search(nxt[:60]) or (len(line) <= 40 and _OUTLET.search(nxt)):
                hit = m
                break
    if hit is None:
        return []
    region = t[max(0, hit.start() - 200):hit.end() + 600]
    if _MEDIA_DISCLOSED.search(region):
        return []
    return [make_finding("GP-5", _excerpt(t, hit.start(), hit.end()), _loc(c, hit.start()), match=hit.group(0))]


# --------------------------------------------------------------------------------------------
# PF-6 projected or assumed returns (review item)
# --------------------------------------------------------------------------------------------

_PROJECTED = re.compile(
    r"\bassum(?:e|es|ed|ing)\s+(?:an?\s+|the\s+)?(?:\w+\s+){0,3}?\d{1,2}(?:\.\d{1,2})?\s?%\s+(?:\w+\s+){0,3}?"
    r"(?:(?:rate of\s+)?returns?|growth|annual(?:ly|i[sz]ed)?\s+returns?)"
    r"|\bprojected\s+(?:annual\s+|average\s+)?(?:returns?|growth|performance|portfolio value)"
    r"|\b(?:returns?|portfolio|investments?|savings)\s+(?:is|are)\s+projected\s+to\b"
    r"|\bprojected\s+to\s+(?:grow|earn|return|reach|be worth)\b"
    r"|\b\d{1,2}(?:\.\d{1,2})?\s?%\s+(?:average\s+)?annual(?:i[sz]ed)?\s+returns?\b",
    re.I,
)
_PROJ_CONTEXT = re.compile(
    r"case stud|hypothetical|could (?:reach|grow|have|retire|accumulate)|would (?:reach|grow|have|be worth)|"
    r"projected|projection|assum|illustrat|scenario|by age \d|in \d+ years|goal",
    re.I,
)
_PROJ_SKIP = re.compile(
    r"past performance|does not (?:guarantee|represent|reflect)|not (?:a )?guarantee|no guarantee|"
    r"not indicative|for (?:illustrative|educational) purposes only|actual results (?:will|may) (?:vary|differ)",
    re.I,
)


def _pf6(c: _Ctx) -> list[Finding]:
    t = c.text
    for m in _PROJECTED.finditer(t):
        a, b = _sentence_bounds(t, m.start(), m.end())
        sent = t[a:b]
        if _negated_before(t, m.start(), 40) or _PROJ_SKIP.search(sent) or sent.rstrip().endswith("?"):
            continue
        # the general "the market has averaged 10% annual returns" history line is not a projection
        if _PERF_EXCLUDE.search(sent) and not re.search(r"assum|project|case stud|hypothetical|could|would", sent, re.I):
            continue
        if not _PROJ_CONTEXT.search(t[max(0, a - 300):b + 100]):
            continue
        return [make_finding("PF-6", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0))]
    return []


# --------------------------------------------------------------------------------------------
# Social: client shout-outs and reposted praise (TE-1..3 on short posts)
# --------------------------------------------------------------------------------------------

_SHOUTOUT = re.compile(
    r"\bclient (?:shout[- ]?outs?|love|reviews?|testimonials?|feedback|spotlight|stories|story|wins?|appreciation|messages?)\b"
    r"|\bshout[- ]?outs? (?:from|to) (?:a |one of (?:my|our) |my |our )?(?:amazing |wonderful |awesome )?clients?\b"
    r"|\bkind words from\b"
    r"|\b(?:a|one of (?:my|our)|my|our) (?:amazing |wonderful |awesome |longtime |long-time )?clients? "
    r"(?:said|says|wrote|messaged|sent|dm'?d|texted|shared|told)\b"
    r"|\b(?:what|here's what) (?:my|our) clients? (?:said|says|think)\b"
    r"|\b(?:reposting|sharing) (?:this |a )?(?:message|note|review|dm|text) from\b"
    # "clients like Jenna, who said ...", "our client Mike ... the kind words", "thanks to our client"
    r"|\bclients? like [A-Z][a-z]+\b[^.!?\n]{0,40}\b(?:said|says|told us|wrote|shared|called)\b"
    r"|\b(?:my|our) clients? [A-Z][a-z]+\b[^.!?\n]{0,60}\b(?:said|says|told us|wrote|shared|kind words|review|5[- ]star|five[- ]star)\b"
    r"|\bthank(?:s| you)(?: so much)? to (?:my|our) (?:amazing |wonderful |awesome )?clients? [A-Z][a-z]+\b",
    re.I,
)


def _te_social(c: _Ctx) -> list[Finding]:
    t = c.text
    m = _SHOUTOUT.search(t)
    if not m or _REVIEW_POLICY.search(_sentence(t, m.start(), m.end())):
        return []
    ex = _excerpt(t, m.start(), m.end())
    loc = _loc(c, m.start())
    out: list[Finding] = []
    current = re.search(r"\b(?:current|former|existing|non)[- ]?clients?\b|\bnot (?:a |our |current )?clients?\b", t, re.I) \
        or _CLIENT_NAMED.search(t)
    if not current:
        out.append(make_finding(
            "TE-1", ex, loc, match=m.group(0), severity="medium",
            title="Client shout-out without a clear client-status statement",
            note="Reposting a client's praise makes it your testimonial. Say in the post itself whether the person is a current client.",
        ))
    if not _COMPENSATION.search(t):
        out.append(make_finding("TE-2", ex, loc, match=m.group(0)))
    if not _CONFLICT.search(t):
        out.append(make_finding("TE-3", ex, loc, match=m.group(0)))
    return out


# --------------------------------------------------------------------------------------------
# TE-6 outcome claims in testimonials; TR-5 star ratings as possible third-party ratings
# --------------------------------------------------------------------------------------------

_OUTCOME = re.compile(
    r"\b(?:helped|help(?:s|ing)?|allowed|enabled|let|got) (?:me|us|my (?:wife|husband|family|partner)(?: and me)?) "
    r"(?:to )?(?:retire|double|triple|grow|save|make|earn|beat|pay off|become|reach|build|quit)\b[^.!?\n'\"”]{0,60}"
    r"|\b(?:doubled|tripled|grew|increased|boosted) (?:my|our) (?:money|portfolio|investments?|savings|net worth|wealth|returns?|nest egg|income)\b"
    r"|\b(?:I|we) (?:was |were )?(?:able to )?retired? (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) years? (?:early|earlier|sooner)\b"
    r"|\bretire(?:d)? (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) years? (?:early|earlier|sooner)\b"
    r"|\b(?:made|earned|gained) (?:me|us) (?:\$[\d,.]+\s*[kKmM]?|a fortune|thousands|millions)"
    r"|\bmy (?:portfolio|investments?|money|account|savings) (?:is up|grew|doubled|tripled|gained|went up)\b",
    re.I,
)
_QUOTED_SPAN = re.compile(r"[“\"]([^“”\"\n]{8,600})[”\"]|(?<![A-Za-z])'([^'\n]{8,400}[.!?]?)'(?![A-Za-z])")
_TESTI_SIGNAL = re.compile(r"\btestimonials?\b|\breviews?\b|\bkind words\b|\bshout[- ]?out|\bfeedback\b|\bclients? (?:said|says|wrote|told)", re.I)


def _te6(c: _Ctx, testis: list) -> list[Finding]:
    """A testimonial that states the result the client got. Only inside a testimonial: a quote, a
    testimonial found by the TE detectors, or (on social posts) a post that is plainly sharing praise."""
    t = c.text
    spans = [(q.start, q.end) for q in testis]
    for m in _QUOTED_SPAN.finditer(t):
        spans.append((m.start(), m.end()))
    social_praise = c.channel in ("social", "paste") and (_SHOUTOUT.search(t) or _TESTI_SIGNAL.search(t))
    for m in _OUTCOME.finditer(t):
        inside = any(a <= m.start() < b for a, b in spans)
        if not inside and not social_praise:
            continue
        if _negated_before(t, m.start(), 40) or _sentence(t, m.start(), m.end()).rstrip().endswith("?"):
            continue
        sent = _sentence(t, m.start(), m.end())
        if re.search(r"\b(?:can we|could we|how (?:to|we|i)|want to|wants to|hoping to|plan to|goal|dream)\b", sent, re.I) and not inside:
            continue
        return [make_finding("TE-6", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0).strip())]
    return []


_STAR_RATING = re.compile(
    r"\b(?:5|five|4\.\d|4|four)[- ]stars?\b(?:\s+(?:reviews?|ratings?|rated))?"
    r"|★{3,5}|⭐{3,5}"
    r"|\b[1-5](?:\.\d)?\s*(?:out of 5|/\s?5)\s*(?:stars?)?\b"
    r"|\brated [1-5](?:\.\d)? (?:stars?|out of)\b",
    re.I,
)
_RATING_PERIOD = re.compile(
    r"\b(?:from|between)\s+(?:[A-Z][a-z]+\.?\s+)?(?:19|20)\d\d\s*(?:to|through|and|-|–)"
    r"|\bbased on (?:\d+ )?(?:client )?reviews? (?:from|between|during|since|over|in)\b",
    re.I,
)
_STAR_AWARD_AFTER = re.compile(r"^\s*(?:wealth managers?|professional|award|advis[oe]r award)", re.I)


def _tr5(c: _Ctx) -> list[Finding]:
    t = c.text
    for m in _STAR_RATING.finditer(t):
        if _STAR_AWARD_AFTER.search(t[m.end():m.end() + 30]):
            continue  # "Five Star Wealth Manager" is an award, handled by TR-1..4
        sent = _sentence(t, m.start(), m.end())
        if _REVIEW_POLICY.search(sent) or _negated_before(t, m.start(), 30):
            continue
        near = t[max(0, m.start() - 300):m.end() + 400]
        has_provider = bool(_THIRD_PARTY_REVIEW_SRC.search(near))
        has_date = _has_year(near)
        has_period = bool(_PERIOD.search(near) or _RATING_PERIOD.search(near))
        has_fee = _comp_about_rating(near) or bool(re.search(r"\bno (?:fee|payment|compensation)\b", near, re.I))
        missing = [n for n, ok in (("the platform that gave it", has_provider), ("the date", has_date),
                                   ("the period it covers", has_period), ("whether anything was paid", has_fee)) if not ok]
        if not missing:
            return []
        note = "Not shown with it: " + ", ".join(missing) + "."
        return [make_finding("TR-5", _excerpt(t, m.start(), m.end()), _loc(c, m.start()), match=m.group(0), note=note)]
    return []


# --------------------------------------------------------------------------------------------
# entry point
# --------------------------------------------------------------------------------------------


def _dedupe(findings: list[Finding]) -> list[Finding]:
    seen: set[tuple[str, str]] = set()
    out = []
    for f in findings:
        k = (f.rule_id, (f.excerpt or "").lower()[:160])
        if k in seen:
            continue
        seen.add(k)
        out.append(f)
    return out


def review_text(
    text: str,
    channel: str = "website",
    context: dict | None = None,
    use_llm: bool | None = None,
) -> list[Finding]:
    """Review one piece of marketing content against the rule checklist.

    context (all optional):
      location: str        URL or label used as Finding.location (default "paragraph N")
      offsite_text: str    disclosure text found elsewhere (e.g. a linked disclosures page)
      widgets: list[str]   review widgets detected in the page markup (from site.py)
      legal_page: bool     terms/privacy/disclosure page: claim detectors (GP, PF) are skipped
      use_llm: bool        same as the use_llm argument
    use_llm: None means "use the LLM pass if ANTHROPIC_API_KEY is set".
    """
    context = dict(context or {})
    if use_llm is None:
        use_llm = context.get("use_llm")
    text = text or ""
    # normalise whitespace per line, keep line structure
    text = text.replace("\u2019", "'").replace("\u2018", "'").replace("\u00a0", " ").replace("\u200b", "")
    lines = [" ".join(ln.split()) for ln in text.replace("\r", "\n").split("\n")]
    norm = "\n".join(ln for ln in lines if ln)
    c = _Ctx(norm, norm.lower(), context.get("location"), context.get("offsite_text") or "", channel or "website")
    findings: list[Finding] = []
    legal_page = bool(context.get("legal_page"))
    if not legal_page:  # terms, privacy and disclosure pages are full of "no guarantee" language
        findings += _gp1(c)
        findings += _gp3(c)
        findings += _pf(c)
        if not any(f.rule_id == "PF-3" for f in findings):
            findings += _pf6(c)
        findings += _gp5(c)
    te = _te(c, context)
    if c.channel in ("social", "paste") and not any(f.rule_id in ("TE-1", "TE-2", "TE-3") for f in te):
        te += _te_social(c)
    findings += te
    if not legal_page:
        findings += _te6(c, [] if context.get("legal_page") else _find_testimonials(c))
    findings += _tr(c)
    if c.channel != "website" and not legal_page:
        findings += _tr5(c)  # on websites, review widgets and star feeds are TE-5
    findings = sort_findings(_dedupe(findings))

    if use_llm is None:
        use_llm = bool(os.environ.get("ANTHROPIC_API_KEY"))
    if use_llm and norm.strip():
        from . import llm

        findings = llm.review_sync(norm, findings, channel=c.channel, location=c.location)
    return findings
