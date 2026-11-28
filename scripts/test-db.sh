#!/usr/bin/env bash
# Runs the database migrations + tests on a throwaway local Postgres.
# Needs: PostgreSQL 15+ installed (brew install postgresql@16). No Supabase account needed.
set -euo pipefail
export LC_ALL="${LC_ALL:-en_US.UTF-8}"  # macOS: Postgres refuses to start without a valid locale

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
PORT="${PORT:-54329}"

initdb -D "$TMP/data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$TMP/data" -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" -l "$TMP/postgres.log" -w start >/dev/null
trap 'pg_ctl -D "$TMP/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT

PSQL=(psql -X -q -t -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "$PORT" -U postgres -d postgres)

echo "→ Supabase stand-in (local only)"
"${PSQL[@]}" -f "$ROOT/supabase/tests/local_supabase_stub.sql"

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "→ $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done

echo "→ seed.sql"
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql"

echo "→ tests"
"${PSQL[@]}" -f "$ROOT/supabase/tests/workflow_test.sql"
