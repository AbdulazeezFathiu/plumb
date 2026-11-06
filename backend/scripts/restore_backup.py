"""Restore a Plumb nightly backup into an EMPTY database. See docs/BACKUP.md.

    # list what is in the store
    BLOB_READ_WRITE_TOKEN=... uv run python scripts/restore_backup.py --list

    # restore the newest backup (or --file PATH / --name backups/plumb-YYYY-MM-DD.json.gz.enc)
    BACKUP_ENCRYPTION_KEY=... BLOB_READ_WRITE_TOKEN=... \\
      uv run python scripts/restore_backup.py --latest --target "postgresql://...unpooled..."

    # only decrypt to a JSON file for inspection (nothing is written to any database)
    BACKUP_ENCRYPTION_KEY=... uv run python scripts/restore_backup.py --file x.enc --decrypt-to out.json

Steps for a restore: decrypt and check the file; migrate the target to the backup's schema
revision (Alembic); refuse if the target already holds firms or users; insert every table in
foreign-key order; move Postgres id sequences past the restored ids; reload the public SEC roster;
re-verify every firm's evidence chain and print the result. Exit code 0 only if every chain
verifies.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from alembic import command  # noqa: E402
from sqlalchemy import create_engine, select  # noqa: E402

from app import backup, blobstore  # noqa: E402
from app.db import normalize_url  # noqa: E402
from app.migrate import alembic_config  # noqa: E402


def _fetch(args) -> bytes:
    if args.file:
        return Path(args.file).read_bytes()
    blobs = [b for b in blobstore.list_blobs(backup.PREFIX) if backup.NAME_RE.match(b["pathname"])]
    if not blobs:
        sys.exit("no backups in the store")
    if args.name:
        match = [b for b in blobs if b["pathname"] == args.name]
        if not match:
            sys.exit(f"{args.name} not found")
        b = match[0]
    else:
        b = sorted(blobs, key=lambda x: x["pathname"])[-1]
    print(f"downloading {b['pathname']} ({b.get('size', '?')} bytes)")
    return blobstore.get(b["url"])


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--file", help="a local backup file (.json.gz.enc)")
    src.add_argument("--latest", action="store_true", help="the newest backup in the Blob store")
    src.add_argument("--name", help="a backup pathname in the Blob store")
    src.add_argument("--list", action="store_true", help="list backups in the Blob store and exit")
    ap.add_argument("--target", help="database URL to restore into (must be empty)")
    ap.add_argument("--decrypt-to", help="write the decrypted JSON here instead of restoring")
    ap.add_argument("--key", help="base64 key (default: BACKUP_ENCRYPTION_KEY from the environment)")
    args = ap.parse_args()

    if args.list:
        for b in sorted(blobstore.list_blobs(backup.PREFIX), key=lambda x: x["pathname"]):
            print(f"{b['pathname']}\t{b.get('size', '?')}\t{b.get('uploadedAt', '')}")
        return 0

    key = backup.load_key(args.key if args.key is not None else os.environ.get("BACKUP_ENCRYPTION_KEY", ""))
    doc = backup.deserialize(_fetch(args), key)
    rows = {t: len(v["rows"]) for t, v in doc["tables"].items()}
    print(f"backup made {doc['created_at']} from {doc.get('dialect')} at schema revision "
          f"{doc.get('alembic_revision')}: {len(rows)} tables, {sum(rows.values())} rows, {rows.get('firms', 0)} firms")

    if args.decrypt_to:
        Path(args.decrypt_to).write_text(json.dumps(doc, indent=1, ensure_ascii=False))
        print(f"decrypted to {args.decrypt_to}")
        return 0
    if not args.target:
        sys.exit("--target is required to restore (or use --decrypt-to)")

    target = normalize_url(args.target)
    rev = doc.get("alembic_revision") or "head"
    print(f"migrating target to {rev}")
    command.upgrade(alembic_config(target), rev)
    engine = create_engine(target)
    counts = backup.restore(doc, engine)
    print("restored rows: " + ", ".join(f"{t}={n}" for t, n in counts.items() if n))

    # Reload the public SEC roster (not in the backup), then verify every chain.
    from app import db as dbmod
    from app import roster
    from app.evidence import verify_chain
    from app.models import Firm

    dbmod.configure(target)
    ok = True
    with dbmod.SessionLocal() as s:
        loaded = roster.ensure_loaded(s)
        print(f"roster rows loaded: {loaded}")
        for f in s.execute(select(Firm).order_by(Firm.id)).scalars():
            v = verify_chain(s, f.id)
            good = v["ok"] and v["length"] == (f.chain_length or 0) and v["head"] == f.chain_head
            ok &= bool(good)
            print(f"firm {f.id}: chain {'OK' if good else 'FAILED'} ({v['length']} events, head {v['head']})")
    engine.dispose()
    print("RESTORE OK" if ok else "RESTORE FINISHED WITH CHAIN FAILURES")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
