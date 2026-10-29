"""HTML -> visible text + links, stdlib only (no bs4/selectolax dependency).

Output text has one block per line. Quoted blocks are wrapped in curly quotes so the testimonial
detector can see them, and meaningful images become "[image: ...]" lines (award badges are very
often images).
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlparse

_SKIP = {"script", "style", "noscript", "template", "svg", "head", "iframe", "object", "canvas", "select", "option"}
_NAV = {"nav"}
_BLOCK = {
    "p", "div", "section", "article", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "td", "th",
    "table", "br", "header", "footer", "aside", "main", "blockquote", "figure", "figcaption", "dd", "dt", "dl",
    "form", "label", "hr", "address", "summary", "details", "caption", "q", "cite", "button",
}
_VOID = {"br", "img", "hr", "meta", "link", "input", "source", "area", "base", "col", "embed", "param", "track", "wbr"}

_WIDGET_HINTS = {
    "elfsight": "Elfsight reviews",
    "trustindex": "Trustindex reviews",
    "birdeye": "Birdeye reviews",
    "podium": "Podium reviews",
    "embedsocial": "EmbedSocial reviews",
    "reviewsonmywebsite": "Reviews on my website",
    "featurable": "Featurable Google reviews",
    "widget.trustpilot": "Trustpilot",
    "yelp.com/embed": "Yelp",
    "grade.us": "Grade.us reviews",
    "nicejob": "NiceJob reviews",
    "reputation.com": "Reputation.com",
    "wealthtender": "wealthtender",
    "indyfin": "indyfin",
    "google-reviews": "Google reviews widget",
    "googlereviews": "Google reviews widget",
}
_IMG_MEANINGFUL = re.compile(
    r"five[\s_-]?star|5[\s_-]?star|forbes|barron|investopedia|advisorhub|financial[\s_-]?times|ft[\s_-]?300|cnbc|"
    r"investmentnews|expertise|advisoryhq|threebestrated|award|best[\s_-]?in[\s_-]?state|top[\s_-]?\d|winner|"
    r"readers[\s_-]?choice|best[\s_-]?of|rating|ranked",
    re.I,
)


@dataclass
class Link:
    href: str
    text: str


@dataclass
class Extracted:
    text: str
    title: str = ""
    og_site_name: str = ""
    links: list[Link] = field(default_factory=list)
    widgets: list[str] = field(default_factory=list)
    mailtos: list[str] = field(default_factory=list)


def _cf_decode(hexstr: str) -> str | None:
    """Decode a Cloudflare email-protection token (XOR with the first byte)."""
    try:
        data = bytes.fromhex(hexstr.strip())
        key = data[0]
        out = bytes(b ^ key for b in data[1:]).decode("utf-8")
        return out if "@" in out else None
    except (ValueError, IndexError, UnicodeDecodeError):
        return None


class _Parser(HTMLParser):
    def __init__(self, base_url: str):
        super().__init__(convert_charrefs=True)
        self.base = base_url
        self.parts: list[str] = []
        self.skip_depth = 0
        self.stack: list[str] = []
        self.hidden_depth = 0
        self.in_title = False
        self.title = ""
        self.og_site_name = ""
        self.links: list[Link] = []
        self.cur_link: list | None = None  # [href, [text parts]]
        self.widgets: set[str] = set()
        self.mailtos: list[str] = []
        self.quote_depth = 0

    # -- helpers
    def _nl(self):
        if self.parts and self.parts[-1] != "\n":
            self.parts.append("\n")

    def _check_widget(self, s: str):
        sl = s.lower()
        for k, v in _WIDGET_HINTS.items():
            if k in sl:
                self.widgets.add(v)

    def handle_starttag(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}
        if tag == "meta":
            prop = (a.get("property") or a.get("name") or "").lower()
            if prop == "og:site_name":
                self.og_site_name = a.get("content", "").strip()
            return
        if tag in ("script", "iframe", "link", "embed", "object"):
            src = a.get("src") or a.get("href") or a.get("data-src") or ""
            if src:
                self._check_widget(src)
        cls = (a.get("class", "") + " " + a.get("id", "")).lower()
        if cls and ("elfsight-app" in cls or "trustindex" in cls or "ti-widget" in cls):
            self._check_widget(cls)
        if tag == "title":
            self.in_title = True
        if tag in _VOID:
            if tag == "br" and not self.skip_depth:
                self._nl()
            if tag == "img" and not self.skip_depth and not self.hidden_depth:
                alt = (a.get("alt") or a.get("title") or "").strip()
                src = a.get("src") or a.get("data-src") or a.get("data-lazy-src") or ""
                fname = unquote(urlparse(src).path.rsplit("/", 1)[-1]) if src else ""
                fname = re.sub(r"\.(png|jpe?g|gif|webp|svg|avif)$", "", fname, flags=re.I)
                fname = re.sub(r"[-_]+|(?<=[a-z])(?=[A-Z])", " ", fname)
                fname = re.sub(r"\s*\d+x\d+$|\s+(?:e\d{6,}|scaled|copy)$", "", fname)
                label = alt if alt and _IMG_MEANINGFUL.search(alt) else (fname if _IMG_MEANINGFUL.search(fname) else "")
                if label:
                    self._nl()
                    self.parts.append(f"[image: {label.strip()}]")
                    self._nl()
            return
        self.stack.append(tag)
        hidden = "hidden" in a or a.get("aria-hidden") == "true" or re.search(r"display\s*:\s*none", a.get("style", ""), re.I)
        if tag in _SKIP or tag in _NAV or a.get("role") == "navigation" or hidden:
            self.skip_depth += 1 if (tag in _SKIP or tag in _NAV or a.get("role") == "navigation") else 0
            if hidden:
                self.hidden_depth += 1
            self.stack[-1] = tag + ("#skip" if (tag in _SKIP or tag in _NAV or a.get("role") == "navigation") else "") + ("#hid" if hidden else "")
        cf = a.get("data-cfemail")
        if cf:
            addr = _cf_decode(cf)
            if addr:
                self.mailtos.append(addr)
        if tag == "a":
            href = a.get("href", "").strip()
            if "/cdn-cgi/l/email-protection#" in href:
                addr = _cf_decode(href.rsplit("#", 1)[-1])
                if addr:
                    self.mailtos.append(addr)
            if href.lower().startswith("mailto:"):
                addr = unquote(href[7:].split("?")[0]).strip()
                if addr:
                    self.mailtos.append(addr)
            self.cur_link = [urljoin(self.base, href) if href and not href.startswith(("javascript:", "#", "tel:", "mailto:")) else href, []]
        if tag in _BLOCK and not self.skip_depth:
            self._nl()
        if tag in ("blockquote", "q") and not self.skip_depth:
            self.quote_depth += 1
            self.parts.append("“")

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag in _VOID:
            return
        # pop to the matching tag (tolerate sloppy HTML)
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i].split("#")[0] == tag:
                for t in self.stack[i:]:
                    if "#skip" in t:
                        self.skip_depth = max(0, self.skip_depth - 1)
                    if "#hid" in t:
                        self.hidden_depth = max(0, self.hidden_depth - 1)
                del self.stack[i:]
                break
        else:
            return
        if tag == "a" and self.cur_link is not None:
            href, txt = self.cur_link
            if href:
                self.links.append(Link(href, " ".join("".join(txt).split())))
            self.cur_link = None
        if tag in ("blockquote", "q") and self.quote_depth and not self.skip_depth:
            self.quote_depth -= 1
            while self.parts and self.parts[-1] == "\n":
                self.parts.pop()
            self.parts.append("”")
        if tag in _BLOCK and not self.skip_depth:
            self._nl()

    def handle_data(self, data):
        if self.in_title:
            self.title += data
            return
        if self.cur_link is not None:
            self.cur_link[1].append(data)
        if self.skip_depth or self.hidden_depth:
            return
        if data.strip():
            self.parts.append(data)
        elif data and self.parts and self.parts[-1] not in ("\n", " "):
            self.parts.append(" ")


def extract(html: str, base_url: str = "") -> Extracted:
    p = _Parser(base_url)
    try:
        p.feed(html)
        p.close()
    except Exception:  # malformed markup: keep whatever was parsed
        pass
    raw = "".join(p.parts)
    lines = [" ".join(ln.split()) for ln in raw.split("\n")]
    # drop empty lines and immediate duplicates (mobile + desktop copies of the same block)
    out: list[str] = []
    for ln in lines:
        if not ln or ln in ("“", "”", "“”"):
            continue
        if out and out[-1] == ln:
            continue
        out.append(ln)
    # merge a lone opening quote line with what follows
    text = "\n".join(out).replace("“\n", "“").replace("\n”", "”")
    return Extracted(
        text=text,
        title=" ".join(p.title.split()),
        og_site_name=p.og_site_name,
        links=p.links,
        widgets=sorted(p.widgets),
        mailtos=p.mailtos,
    )
