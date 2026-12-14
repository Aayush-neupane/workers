#!/usr/bin/env bash
# Restore a dump into a scratch database, verify counts against the source,
# then drop the scratch database.
# Usage: scripts/restore-drill.sh [dump-file]
# Restores the newest .data/backups dump (*.dump or *.dump.age) when omitted.
#
# Safety: the scratch database name must match sajilo_scratch_<suffix> and
# must never equal the source database. An explicit RESTORE_TARGET_URL (a
# separate admin/maintenance URL on the target cluster) is required whenever
# the source host is non-loopback; the target is never silently derived from
# a production source. Passwords travel via 0600 pgpass files, never argv.
set -euo pipefail
umask 077

command -v psql >/dev/null 2>&1 || { echo "error: psql not found on PATH" >&2; exit 1; }
command -v pg_restore >/dev/null 2>&1 || { echo "error: pg_restore not found on PATH" >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "error: python3 is required to parse database URLs; refusing to continue" >&2; exit 1; }

: "${DATABASE_URL:?DATABASE_URL is required}"
SOURCE_URL="${DATABASE_URL_DIRECT:-$DATABASE_URL}"

TEMP_FILES=()
SCRATCH_CREATED=0
ADMIN_PGPASS=""; SCRATCH_PGPASS=""; SOURCE_PGPASS=""

cleanup() {
  local rc=$?
  local failed=0
  if [ "$SCRATCH_CREATED" = "1" ] && [ -n "$ADMIN_PGPASS" ]; then
    if ! PGPASSFILE="$ADMIN_PGPASS" psql -h "$A_HOST" ${A_PORT:+-p "$A_PORT"} -U "$A_USER" -d postgres \
        -v ON_ERROR_STOP=1 -Atc "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$SCRATCH_DB' AND pid <> pg_backend_pid()" >/dev/null 2>&1; then
      echo "error: failed to terminate backends on scratch database $SCRATCH_DB" >&2; failed=1
    fi
    if ! PGPASSFILE="$ADMIN_PGPASS" psql -h "$A_HOST" ${A_PORT:+-p "$A_PORT"} -U "$A_USER" -d postgres \
        -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$SCRATCH_DB\" WITH (FORCE)" >/dev/null 2>&1; then
      echo "error: failed to drop scratch database $SCRATCH_DB" >&2; failed=1
    fi
  fi
  local f
  for f in "${TEMP_FILES[@]:-}"; do [ -n "$f" ] && rm -f "$f"; done
  if [ "$failed" = "1" ] && [ "$rc" = "0" ]; then rc=1; fi
  exit "$rc"
}
trap cleanup EXIT

# parse_url URL -> sets PU_USER PU_PASS PU_HOST PU_PORT PU_DB (percent-decoded)
parse_url() {
  local parsed
  parsed="$(python3 - "$1" <<'PY'
import sys
from urllib.parse import urlsplit, unquote
u = urlsplit(sys.argv[1])
if not u.hostname or not u.username or not u.path or u.path == "/":
    sys.exit("cannot parse host/user/db from URL")
print(unquote(u.username))
print(unquote(u.password or ""))
print(u.hostname)
print(u.port or "")
print(unquote(u.path.lstrip("/")))
PY
)" || { echo "error: could not parse database URL" >&2; exit 1; }
  { IFS= read -r PU_USER; IFS= read -r PU_PASS; IFS= read -r PU_HOST; IFS= read -r PU_PORT; IFS= read -r PU_DB; } <<< "$parsed"
}
# make_pgpass host port user db password -> echoes temp file path (0600)
make_pgpass() {
  local f esc
  f="$(mktemp)"; chmod 600 "$f"; TEMP_FILES+=("$f")
  esc="${5//\\/\\\\}"; esc="${esc//:/\\:}"
  printf '%s:%s:%s:%s:%s\n' "$1" "${2:-5432}" "$4" "$3" "$esc" > "$f"
  chmod 600 "$f"
  printf '%s' "$f"
}
is_loopback() { case "$1" in 127.0.0.1|localhost|::1) return 0 ;; *) return 1 ;; esac; }

parse_url "$SOURCE_URL"
S_USER="$PU_USER"; S_PASS="$PU_PASS"; S_HOST="$PU_HOST"; S_PORT="$PU_PORT"; S_DB="$PU_DB"
[ -n "$S_USER" ] && [ -n "$S_HOST" ] && [ -n "$S_DB" ] || { echo "error: SOURCE_URL is missing user, host or database" >&2; exit 1; }
SOURCE_PGPASS="$(make_pgpass "$S_HOST" "$S_PORT" "$S_USER" "$S_DB" "$S_PASS")"

SCRATCH_DB="${SCRATCH_DB:-sajilo_scratch_restore_check}"
if ! [[ "$SCRATCH_DB" =~ ^sajilo_scratch_[a-z0-9_]+$ ]]; then
  echo "error: SCRATCH_DB must match ^sajilo_scratch_[a-z0-9_]+\$ (got: $SCRATCH_DB)" >&2
  exit 1
fi
if [ "$SCRATCH_DB" = "$S_DB" ]; then
  echo "error: SCRATCH_DB equals the source database name; refusing" >&2
  exit 1
fi

if [ -n "${RESTORE_TARGET_URL:-}" ]; then
  parse_url "$RESTORE_TARGET_URL"
  A_USER="$PU_USER"; A_PASS="$PU_PASS"; A_HOST="$PU_HOST"; A_PORT="$PU_PORT"
  [ -n "$A_USER" ] && [ -n "$A_HOST" ] || { echo "error: RESTORE_TARGET_URL is missing user or host" >&2; exit 1; }
else
  if ! is_loopback "$S_HOST"; then
    echo "error: RESTORE_TARGET_URL is required when the source host is non-loopback; refusing to derive a target from the source" >&2
    exit 1
  fi
  A_USER="$S_USER"; A_PASS="$S_PASS"; A_HOST="$S_HOST"; A_PORT="$S_PORT"
fi
ADMIN_PGPASS="$(make_pgpass "$A_HOST" "$A_PORT" "$A_USER" postgres "$A_PASS")"
SCRATCH_PGPASS="$(make_pgpass "$A_HOST" "$A_PORT" "$A_USER" "$SCRATCH_DB" "$A_PASS")"

if [ $# -gt 0 ]; then
  DUMP="$1"
else
  DUMP="$(find .data/backups -maxdepth 1 -type f \( -name '*.dump' -o -name '*.dump.age' \) -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -1 | cut -d' ' -f2-)"
fi
[ -n "${DUMP:-}" ] && [ -f "$DUMP" ] || {
  echo "No dump found. Run scripts/backup-db.sh first." >&2
  exit 1
}

RESTORE_FILE="$DUMP"
case "$DUMP" in
  *.dump.age)
    [ -n "${BACKUP_AGE_IDENTITY:-}" ] && [ -f "${BACKUP_AGE_IDENTITY:-}" ] || {
      echo "error: $DUMP is encrypted; set BACKUP_AGE_IDENTITY to the age identity file" >&2; exit 1; }
    command -v age >/dev/null 2>&1 || { echo "error: age not found, cannot decrypt $DUMP" >&2; exit 1; }
    PLAIN="$(mktemp)"; chmod 600 "$PLAIN"; TEMP_FILES+=("$PLAIN")
    age -d -i "$BACKUP_AGE_IDENTITY" -o "$PLAIN" "$DUMP"
    [ -s "$PLAIN" ] || { echo "error: decrypted dump is empty" >&2; exit 1; }
    RESTORE_FILE="$PLAIN"
    ;;
esac

counts_query="SELECT (SELECT count(*) FROM bookings) || '|' || (SELECT COALESCE(SUM(commission_paisa),0) FROM commission_ledger) || '|' || (SELECT count(*) FROM payments)"

echo "Snapshotting source counts ($S_DB@$S_HOST)..."
PRE="$(PGPASSFILE="$SOURCE_PGPASS" psql -h "$S_HOST" ${S_PORT:+-p "$S_PORT"} -U "$S_USER" -d "$S_DB" -v ON_ERROR_STOP=1 -Atc "$counts_query")"
echo "source: bookings|commission_sum|payments = $PRE"

echo "Dropping scratch database $SCRATCH_DB (if it exists)"
PGPASSFILE="$ADMIN_PGPASS" psql -h "$A_HOST" ${A_PORT:+-p "$A_PORT"} -U "$A_USER" -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$SCRATCH_DB\" WITH (FORCE)" >/dev/null
SCRATCH_CREATED=1
PGPASSFILE="$ADMIN_PGPASS" psql -h "$A_HOST" ${A_PORT:+-p "$A_PORT"} -U "$A_USER" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$SCRATCH_DB\"" >/dev/null

START=$(date +%s)
PGPASSFILE="$SCRATCH_PGPASS" pg_restore --exit-on-error --no-owner --no-privileges \
  -h "$A_HOST" ${A_PORT:+-p "$A_PORT"} -U "$A_USER" -d "$SCRATCH_DB" "$RESTORE_FILE"
END=$(date +%s)

POST="$(PGPASSFILE="$SCRATCH_PGPASS" psql -h "$A_HOST" ${A_PORT:+-p "$A_PORT"} -U "$A_USER" -d "$SCRATCH_DB" -v ON_ERROR_STOP=1 -Atc "$counts_query")"
echo "restored: bookings|commission_sum|payments = $POST"
if [ "$PRE" != "$POST" ]; then
  echo "error: restore verification failed (source=$PRE restored=$POST)" >&2
  exit 1
fi
echo "Restore drill passed in $((END - START))s: $DUMP"
