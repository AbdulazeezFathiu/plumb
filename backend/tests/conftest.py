import os
import shutil
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

_TMP = Path(tempfile.mkdtemp(prefix="plumb-tests-"))
TEMPLATE_DB = _TMP / "template.db"

# Settings must be in place before the app is imported.
os.environ.update({
    "DATABASE_URL": f"sqlite:///{TEMPLATE_DB}",
    "ENV": "test",
    "AUTO_MIGRATE": "false",
    "APP_BASE_URL": "http://localhost:5173",
    "SESSION_SECRET": "test-secret",
    "STRIPE_SECRET_KEY": "",
    "STRIPE_WEBHOOK_SECRET": "",
    "STRIPE_PRICE_MONTHLY": "",
    "STRIPE_PRICE_FOUNDING": "",
    "RESEND_API_KEY": "",
    "ANTHROPIC_API_KEY": "",
    "SCAN_MODE": "background",
    "TRUST_PROXY": "false",
})
for k in ("VERCEL",):
    os.environ.pop(k, None)

from fastapi.testclient import TestClient  # noqa: E402

from app import db as dbmod  # noqa: E402
from app import review_adapter, roster  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.main import app  # noqa: E402
from app.migrate import upgrade  # noqa: E402

upgrade(f"sqlite:///{TEMPLATE_DB}")


@dataclass
class Finding:
    rule_id: str
    severity: str
    title: str
    detail: str
    citation: str
    excerpt: str | None = None
    location: str | None = None


@dataclass
class ScanResult:
    url: str
    pages: list = field(default_factory=list)
    findings: list = field(default_factory=list)
    firm_name_guess: str | None = None
    emails_found: list = field(default_factory=list)
    form_crs_link: str | None = None
    scanned_at: str = "2026-10-29T00:00:00Z"


class FakeRules:
    """Stands in for app.rules (built in parallel)."""

    def __init__(self):
        self.review_calls = []
        self.scan_calls = []
        self.scan_error = None

    def review_text(self, text, channel="website", context=None, use_llm=False):
        self.review_calls.append({"text": text, "channel": channel, "context": context, "use_llm": use_llm})
        out = []
        if "guaranteed" in text.lower():
            out.append(Finding("GP-1", "high", "Unsubstantiated claim", "Remove 'guaranteed'.",
                               "Rule 206(4)-1(a)(2)", "guaranteed returns", "paragraph 1"))
        if "five star" in text.lower():
            out.append(Finding("TR-1", "high", "Rating without date", "Add the rating date.",
                               "Rule 206(4)-1(b)(3)", "Five Star Wealth Manager", None))
        return out

    async def scan_site(self, url, max_pages=8, use_llm=False):
        self.scan_calls.append({"url": url, "max_pages": max_pages, "use_llm": use_llm})
        if self.scan_error:
            raise self.scan_error
        return ScanResult(url=url, pages=[{"url": url, "title": "Home", "status": 200}],
                          findings=[Finding("RD-1", "high", "No Form CRS link", "Add a link.", "Rule 204-5")])


@pytest.fixture
def rules(monkeypatch):
    fake = FakeRules()
    monkeypatch.setattr(review_adapter, "_engine", lambda: fake)
    return fake


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    path = tmp_path / "plumb.db"
    shutil.copy(TEMPLATE_DB, path)
    url = f"sqlite:///{path}"
    monkeypatch.setenv("DATABASE_URL", url)
    get_settings.cache_clear()
    dbmod.configure(url)
    roster.reset_loaded_flag()
    yield path
    get_settings.cache_clear()


@pytest.fixture
def settings_env(monkeypatch):
    """Set env vars and refresh cached settings: settings_env(STRIPE_SECRET_KEY='sk_test')."""
    def _set(**kw):
        for k, v in kw.items():
            monkeypatch.setenv(k, str(v))
        get_settings.cache_clear()
        return get_settings()
    return _set


@pytest.fixture
def client(rules):
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as c:
        yield c


@pytest.fixture
def db():
    s = dbmod.SessionLocal()
    yield s
    s.close()


def signup(client, email="cco@example.com", password="correct horse battery", firm_name="Acme Advisers LLC"):
    r = client.post("/api/auth/signup", json={"email": email, "password": password, "firm_name": firm_name})
    assert r.status_code == 201, r.text
    return r.json()


def activate(firm_id, plan="monthly", status="active"):
    from app.models import Firm

    with dbmod.SessionLocal() as s:
        f = s.get(Firm, firm_id)
        f.plan, f.plan_status = plan, status
        s.commit()


@pytest.fixture
def paid(client):
    me = signup(client)
    activate(me["firm"]["id"])
    return me
