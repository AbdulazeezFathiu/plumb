"""Nightly offsite backup: a logical dump of every table, gzip, AES-256-GCM, to private Vercel Blob.

Format (decrypted, gunzipped) is one JSON document:

    {"format": "plumb-backup/1", "created_at": ISO, "alembic_revision": "0007",
     "dialect": "postgresql", "tables": {name: {"columns": [...], "rows": [[...], ...]}}}

Values that JSON cannot carry are tagged: {"$dt": iso} datetime, {"$d": iso} date,
{"$b": base64} bytes, {"$n": str} decimal. Tables are read by reflection, so columns added by any
migration are included without touching this file. Skipped: `roster` (public SEC data, reloaded
from the bundled file) and `rate_events` (throwaway rate-limit counters).

File on disk / in the store:  b"PLUMBBK1" + 12-byte nonce + AES-GCM(ciphertext + tag), with the
8-byte magic as associated data. The key (BACKUP_ENCRYPTION_KEY, base64 of 32 bytes) lives only in
the server environment and with the operator offline; the storage provider cannot read a backup.

Restore: scripts/restore_backup.py (docs/BACKUP.md).
"""
from __future__ import annotations

import base64
import gzip
import json
import logging
import os
import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy import MetaData, select, text
from sqlalchemy.engine import Connection, Engine

from . import blobstore
from .config import get_settings
from .db import iso, utcnow

log = logging.getLogger("plumb.backup")

FORMAT = "plumb-backup/1"
MAGIC = b"PLUMBBK1"
SKIP_TABLES = {"roster", "rate_events", "alembic_version"}
PREFIX = "backups/"
NAME_RE = re.compile(r"^backups/plumb-(\d{4}-\d{2}-\d{2})\.json\.gz\.enc$")


class BackupNotConfigured(RuntimeError):
    pass


# --- key and encryption --------------------------------------------------------------------


def load_key(value: str | None = None) -> bytes:
    raw = (value if value is not None else get_settings().BACKUP_ENCRYPTION_KEY).strip()
    if not raw:
        raise BackupNotConfigured("BACKUP_ENCRYPTION_KEY is not set")
    try:
        key = base64.b64decode(raw + "=" * (-len(raw) % 4), altchars=b"-_" if ("-" in raw or "_" in raw) else None)
    except ValueError as e:
        raise BackupNotConfigured("BACKUP_ENCRYPTION_KEY is not valid base64") from e
    if len(key) != 32:
        raise BackupNotConfigured("BACKUP_ENCRYPTION_KEY must decode to 32 bytes")
    return key


def new_key() -> str:
    return base64.b64encode(os.urandom(32)).decode()


def encrypt(plain: bytes, key: bytes) -> bytes:
    nonce = os.urandom(12)
    return MAGIC + nonce + AESGCM(key).encrypt(nonce, plain, MAGIC)


def decrypt(blob: bytes, key: bytes) -> bytes:
    if not blob.startswith(MAGIC):
        raise ValueError("not a Plumb backup file")
    nonce = blob[len(MAGIC):len(MAGIC) + 12]
    return AESGCM(key).decrypt(nonce, blob[len(MAGIC) + 12:], MAGIC)


# --- dump ----------------------------------------------------------------------------------


def _enc(v: Any) -> Any:
    if isinstance(v, datetime):
        # Every Plumb timestamp column is UTC (DateTime(timezone=True)); SQLite hands them back
        # naive, so mark them UTC to keep a SQLite-to-Postgres restore exact.
        return {"$dt": (v if v.tzinfo else v.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).isoformat()}
    if isinstance(v, date):
        return {"$d": v.isoformat()}
    if isinstance(v, (bytes, bytearray, memoryview)):
        return {"$b": base64.b64encode(bytes(v)).decode()}
    if isinstance(v, Decimal):
        return {"$n": str(v)}
    return v


def _dec(v: Any) -> Any:
    if isinstance(v, dict) and len(v) == 1:
        (k, x), = v.items()
        if k == "$dt":
            return datetime.fromisoformat(x)
        if k == "$d":
            return date.fromisoformat(x)
        if k == "$b":
            return base64.b64decode(x)
        if k == "$n":
            return Decimal(x)
    return v


def _revision(conn: Connection) -> str | None:
    try:
        return conn.execute(text("SELECT version_num FROM alembic_version")).scalar()
    except Exception:  # noqa: BLE001
        return None


def dump(engine: Engine) -> dict:
    md = MetaData()
    md.reflect(bind=engine)
    out: dict[str, Any] = {"format": FORMAT, "created_at": iso(utcnow()), "dialect": engine.dialect.name,
                           "tables": {}}
    # One snapshot: REPEATABLE READ on Postgres so every table is read at the same moment.
    with engine.connect() as conn:
        if engine.dialect.name == "postgresql":
            conn = conn.execution_options(isolation_level="REPEATABLE READ")
        with conn.begin():
            out["alembic_revision"] = _revision(conn)
            for table in md.sorted_tables:
                if table.name in SKIP_TABLES:
                    continue
                cols = [c.name for c in table.columns]
                q = select(table)
                pk = list(table.primary_key.columns)
                if pk:
                    q = q.order_by(*pk)
                rows = [[_enc(v) for v in row] for row in conn.execute(q)]
                out["tables"][table.name] = {"columns": cols, "rows": rows}
    return out


def serialize(doc: dict, key: bytes) -> bytes:
    raw = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode()
    return encrypt(gzip.compress(raw, compresslevel=9), key)


def deserialize(blob: bytes, key: bytes) -> dict:
    doc = json.loads(gzip.decompress(decrypt(blob, key)))
    if doc.get("format") != FORMAT:
        raise ValueError(f"unknown backup format {doc.get('format')!r}")
    return doc


# --- restore -------------------------------------------------------------------------------


def restore(doc: dict, engine: Engine) -> dict:
    """Insert a backup into a database that is already migrated to the backup's revision and has
    no firm data. Returns rows per table. Raises if the target is not empty."""
    md = MetaData()
    md.reflect(bind=engine)
    counts: dict[str, int] = {}
    with engine.begin() as conn:
        for name in ("firms", "users"):
            if name in md.tables and conn.execute(select(md.tables[name]).limit(1)).first() is not None:
                raise RuntimeError(f"target database is not empty (table {name} has rows); restore into an empty one")
        order = [t for t in md.sorted_tables if t.name in doc["tables"]]
        missing = set(doc["tables"]) - {t.name for t in order}
        if missing:
            raise RuntimeError(f"target database lacks tables {sorted(missing)}: migrate it to "
                               f"revision {doc.get('alembic_revision')} first")
        for table in order:
            data = doc["tables"][table.name]
            cols = data["columns"]
            unknown = [c for c in cols if c not in table.columns]
            if unknown:
                raise RuntimeError(f"table {table.name} lacks columns {unknown}: wrong schema revision")
            rows = [{c: _dec(v) for c, v in zip(cols, row)} for row in data["rows"]]
            for i in range(0, len(rows), 500):
                conn.execute(table.insert(), rows[i:i + 500])
            counts[table.name] = len(rows)
        if engine.dialect.name == "postgresql":
            # Move each serial/identity sequence past the restored ids.
            for table in order:
                if "id" in table.columns and counts.get(table.name):
                    conn.execute(text(
                        "SELECT setval(pg_get_serial_sequence(:t, 'id'), (SELECT MAX(id) FROM " + table.name + "))"
                    ).bindparams(t=table.name))
    return counts


# --- the nightly job -----------------------------------------------------------------------


def pathname_for(day: date) -> str:
    return f"{PREFIX}plumb-{day.isoformat()}.json.gz.enc"


def prune(keep_days: int, *, token: str | None = None, today: date | None = None) -> list[str]:
    """Delete backups older than `keep_days` days (by the date in the name). Returns pathnames."""
    today = today or utcnow().date()
    cutoff = today - timedelta(days=keep_days - 1)
    old = []
    for b in blobstore.list_blobs(PREFIX, token=token):
        m = NAME_RE.match(b.get("pathname", ""))
        if m and date.fromisoformat(m.group(1)) < cutoff:
            old.append(b)
    blobstore.delete([b["url"] for b in old], token=token)
    return [b["pathname"] for b in old]


def run_backup(db) -> dict:
    """One job of the daily dispatcher: dump, encrypt, upload, prune. Raises on failure."""
    s = get_settings()
    key = load_key()
    if not s.BLOB_READ_WRITE_TOKEN:
        raise BackupNotConfigured("BLOB_READ_WRITE_TOKEN is not set (connect a private Vercel Blob store)")
    engine = db.get_bind()
    doc = dump(engine)
    payload = serialize(doc, key)
    # Prove the file opens with the key before it replaces anything.
    check = deserialize(payload, key)
    assert check["tables"].keys() == doc["tables"].keys()
    name = pathname_for(utcnow().date())
    blobstore.put(name, payload)
    pruned = prune(s.BACKUP_KEEP_DAYS)
    rows = {t: len(v["rows"]) for t, v in doc["tables"].items()}
    log.info("backup: %s, %d bytes, %d rows, pruned %d", name, len(payload), sum(rows.values()), len(pruned))
    return {"pathname": name, "bytes": len(payload), "revision": doc.get("alembic_revision"),
            "tables": len(rows), "rows": sum(rows.values()), "firms": rows.get("firms", 0), "pruned": pruned}
