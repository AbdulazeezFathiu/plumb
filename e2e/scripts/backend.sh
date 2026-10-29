#!/usr/bin/env bash
# Start the REAL backend for the e2e suite: fresh sqlite DB, Stripe sandbox keys, a local webhook
# secret (the suite signs webhook events itself), and the loopback fixture site allowed through
# the SSRF guard (test-only setting, ignored when ENV=production).
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
backend="$here/../backend"
mkdir -p "$here/.tmp"
db="$here/.tmp/plumb-e2e.db"
rm -f "$db" "$db-journal" "$db-wal" "$db-shm"

if [[ -f "$backend/.env.stripe-sandbox" ]]; then
  set -a; source "$backend/.env.stripe-sandbox"; set +a
fi
export ENV=development
# E2E_DATABASE_URL runs the suite against Postgres instead (the DB must exist and be empty or
# disposable; migrations run at startup).
export DATABASE_URL="${E2E_DATABASE_URL:-sqlite:///$db}"
export APP_BASE_URL="${APP_BASE_URL:-http://localhost:5173}"
export STRIPE_WEBHOOK_SECRET="${E2E_WEBHOOK_SECRET:-whsec_plumb_e2e_local_secret}"
export NETGUARD_ALLOW_HOSTS="127.0.0.1:${FIXTURE_PORT:-8799}"
export SCAN_RATE_PER_HOUR="${SCAN_RATE_PER_HOUR:-50}"
export ANTHROPIC_API_KEY=""
cd "$backend"
exec uv run uvicorn app.main:app --port "${BACKEND_PORT:-8000}"
