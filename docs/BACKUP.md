# Backups and restore

Plumb keeps two independent copies of its database outside the running app:

1. **Neon's point-in-time restore history** (the database provider). On the current Neon plan
   it covers a short window. First line for "undo the last hour".
2. **A nightly encrypted logical backup in Vercel Blob**, described here. A different provider
   from the database host (Vercel, Inc., not Neon), kept 30 days, readable only with a key that
   lives in the server environment and with the operator offline. This is the copy that survives
   losing the Neon project or account.

## What runs

`GET /api/cron/daily` (`backend/app/routers/cron.py`) is the one daily dispatcher. Vercel Cron calls
it once a day at about 07:00 UTC (`vercel.json`, schedule `0 7 * * *`; the project is on the Hobby
plan, where crons run at most daily and can fire anywhere within that hour) with
`Authorization: Bearer $CRON_SECRET`. It runs each job in `JOBS` in turn, each isolated with
try/except, and writes one `cron_runs` row per job (`ok`, timing, a detail JSON). Today the jobs are:

| Job | What it does |
|-----|--------------|
| `backup` | `app/backup.py` `run_backup`: dump, gzip, encrypt, upload, prune |
| `fingerprint_email` | `app/fingerprint.py`: emails each active firm's chain head when it has new events |

Other jobs are added with `cron.register_job(name, fn)` (fn takes a database session and returns a
JSON-able dict).

### The backup itself

- **Dump:** every table, read by reflection in one REPEATABLE READ snapshot, as JSON per table
  (column names plus rows). Skipped: `roster` (public SEC data, reloaded from the bundled file) and
  `rate_events` (throwaway). The schema revision (`alembic_version`) is recorded in the file.
- **Compress and encrypt:** gzip, then AES-256-GCM with a fresh 12-byte nonce. File layout:
  `PLUMBBK1` + nonce + ciphertext and tag (the magic is the associated data). Before uploading, the
  job decrypts its own output to prove the file opens with the key.
- **Upload:** private Vercel Blob store `plumb-backups` (`store_vW1AJmBvXXeA1yJr`, region iad1,
  created 6 Nov 2026, connected to the `plumb` project), path
  `backups/plumb-YYYY-MM-DD.json.gz.enc`. A rerun on the same day overwrites that day's file.
  Private blobs need the store token to read; an anonymous GET returns 403.
- **Retention:** after uploading, files older than 30 days (by the date in the name,
  `BACKUP_KEEP_DAYS`) are deleted. So a record deleted from the database at a firm's request is gone
  from the backups within 30 days, which is what the DPA says.

Cost: Blob is free on the Hobby plan within 1 GB storage, 10,000 simple and 2,000 advanced
operations a month (vercel.com/docs/vercel-blob/usage-and-pricing). A night costs about three
advanced operations (one upload, one list) and deletes are free. On Hobby, going over a limit does
not bill: Blob stops working for 30 days, and the backup job then fails loudly in `cron_runs` and the
function log. Watch the size: 30 copies must stay under 1 GB.

### Environment

| Variable | Where | Notes |
|----------|-------|-------|
| `CRON_SECRET` | Production, sensitive | Vercel sends it as the Bearer token. Unset = `/api/cron/daily` is 404. |
| `BACKUP_ENCRYPTION_KEY` | Production, sensitive | base64 of 32 random bytes. Lose it and every backup is unreadable. |
| `BLOB_READ_WRITE_TOKEN` | all environments | Injected by connecting the Blob store to the project. |
| `BACKUP_KEEP_DAYS` | optional | Default 30. |

The operator's copy of all three is at `~/.config/plumb/backup.env` (mode 600) on the operator's
machine, never in the repo. Keep a second offline copy of `BACKUP_ENCRYPTION_KEY` (a password
manager) so losing that machine does not lose the backups.

Generating a new key: `cd backend && uv run python -c "from app.backup import new_key; print(new_key())"`.
Rotating it makes older backups readable only with the old key: keep the old key until 30 days have
passed.

## Checking it ran

- Function logs: `cron job backup ok in ...s: {...}`.
- The database: `SELECT job, started_at, ok, detail FROM cron_runs ORDER BY id DESC LIMIT 10;`
- The store: `uv run python scripts/restore_backup.py --list` (needs `BLOB_READ_WRITE_TOKEN`).
- By hand, with the secret: `curl -H "Authorization: Bearer $CRON_SECRET" https://plumbcompliance.com/api/cron/daily`
  (this also runs the fingerprint emails; they only go to firms with new events, so a second run the
  same day sends nothing new).

## Restore

Always restore into a **new, empty** database first (a Neon branch or a fresh Neon project, or a
local Postgres), check it, and only then point the app at it. The script refuses a target that
already holds firms or users.

```bash
cd backend
set -a; source ~/.config/plumb/backup.env; set +a      # BACKUP_ENCRYPTION_KEY, BLOB_READ_WRITE_TOKEN

uv run python scripts/restore_backup.py --list         # what is in the store
uv run python scripts/restore_backup.py --latest --target "postgresql://USER:PASS@HOST/DB?sslmode=require"
#   or --name backups/plumb-2026-11-20.json.gz.enc, or --file ./downloaded.enc
#   or --decrypt-to out.json to inspect a backup without touching any database
```

What it does: downloads and decrypts the file (a wrong key fails with `InvalidTag`), migrates the
target to the backup's schema revision with Alembic, inserts every table in foreign-key order,
moves Postgres id sequences past the restored ids, reloads the SEC roster, then re-verifies every
firm's evidence chain against the firm's stored chain head and prints `RESTORE OK` (exit 0) or the
failures (exit 1). Use the **unpooled** Neon URL for the target (DDL and the evidence trigger).

Then:

1. Point the app at the restored database: set `DATABASE_URL` / `DATABASE_URL_UNPOOLED` on the
   Vercel project (or reconnect the Neon integration to the new database) and redeploy.
2. Keep `SESSION_SECRET` unchanged. Session tokens, reset links, recovery codes and the
   two-step sign-in secrets are keyed or encrypted with it; with a different secret everyone must
   sign in again and re-enrol two-step sign-in.
3. Smoke test (docs/DEPLOY.md), including `GET /api/evidence/verify` for a firm.
4. Anything written after the backup's time is not in it. Tell affected firms what window was lost;
   their own exports and daily fingerprint emails show where their record stood.

### Tested

On 6 Nov 2026, with records made through the real API (two firms, reviews with decisions and a
superseding version, vendors, calendars, two-step sign-in with recovery codes):

- Postgres 16 to empty Postgres 16, SQLite to empty SQLite, and SQLite to empty Postgres: every
  table compared row for row identical to the source, every chain verified, and the restored
  database worked as a live app (two-step sign-in with the restored secret, a new review got the
  next id, the chain still verified).
- The real `plumb-backups` store: the backup job uploaded an encrypted file, `--list` showed it,
  `--latest` downloaded and restored it into an empty Postgres with `RESTORE OK`, an anonymous GET of
  the blob URL returned 403; the test file was then deleted.
- A wrong key and a tampered file are both rejected (`tests/test_cron_backup.py`).
