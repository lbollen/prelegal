#!/usr/bin/env bash
# Integration test: runs the real container through the start and stop scripts.
# Restarts Prelegal if it is already running, and stops it at the end.
set -euo pipefail
scripts="$(cd "$(dirname "$0")" && pwd)"
url=http://127.0.0.1:8000
cd / # the scripts must work from any directory

compose() { docker compose -f "$scripts/../docker-compose.yml" "$@"; }

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

expect_status() {
  local status
  status="$(curl -s -o /dev/null -w '%{http_code}' "$url$2")"
  [[ "$status" == "$1" ]] || fail "$2 returned $status, expected $1"
}

expect_text() {
  curl -fs "$url$1" | grep -F "$2" >/dev/null || fail "$1 does not contain: $2"
}

run_sql() {
  compose exec -T app .venv/bin/python -c "
import sqlite3
with sqlite3.connect('/app/data/prelegal.db') as db:
    print(db.execute(\"\"\"$1\"\"\").fetchone())"
}

trap '"$scripts/stop-mac.sh"' EXIT
"$scripts/stop-mac.sh"
"$scripts/start-mac.sh"

expect_text /api/health '{"status":"ok"}'
expect_text / 'Sign in'
expect_text /draft/ 'Draft an agreement'
expect_text /draft/ 'Professional Services Agreement'
expect_status 200 /fonts/NotoSerif-Regular.ttf
script="$(curl -fs "$url/draft/" | grep -oE '/_next/static/[^"\\]+\.js' | head -n 1 || true)"
[[ -n "$script" ]] || fail "/draft/ loads no scripts"
expect_status 200 "$script"
expect_status 404 /nope
expect_status 404 /api/nope
# An invalid request, so that no LLM call is made even if .env has an API key.
status="$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d '{}' "$url/api/chat")"
[[ "$status" == 422 ]] || fail "/api/chat returned $status, expected 422"

compose exec -T app sh -c '! command -v node && [ -z "$(find /app -name ".env*" -not -path "*/.venv/*")" ]' ||
  fail "the image contains Node or an .env file"

run_sql "INSERT INTO users (email, password_hash) VALUES ('a@example.com', 'x')" >/dev/null
[[ "$(run_sql 'SELECT count(*) FROM users')" == "(1,)" ]] || fail "the user was not saved"
compose restart
compose up --detach --wait
[[ "$(run_sql 'SELECT count(*) FROM users')" == "(0,)" ]] || fail "the database survived a restart"

echo "All container checks passed"
