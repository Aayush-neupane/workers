#!/usr/bin/env bash
# Restore a dump into a scratch database, run smoke counts, then drop it.
# Usage: scripts/restore-drill.sh [dump-file]
# Restores the newest .data/backups dump when no file is given.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
SOURCE_URL="${DATABASE_URL_DIRECT:-$DATABASE_URL}"
PG_BIN="${PG_BIN:-$(dirname "$(command -v psql)")}"
PSQL="$PG_BIN/psql"
PG_RESTORE="$PG_BIN/pg_restore"

if [ $# -gt 0 ]; then
  DUMP="$1"
else
  DUMP="$(ls -t .data/backups/*.dump 2>/dev/null | head -1)"
fi
[ -n "${DUMP:-}" ] && [ -f "$DUMP" ] || {
  echo "No dump found. Run scripts/backup-db.sh first." >&2
  exit 1
}

SCRATCH_DB="${SCRATCH_DB:-sajilo_dmk_restore_check}"
ADMIN_URL="${RESTORE_ADMIN_URL:-$(printf '%s' "$SOURCE_URL" | sed -E 's#/[^/?]+(\?|$)#/postgres\1#')}"
SCRATCH_URL="$(printf '%s' "$SOURCE_URL" | sed -E "s#/[^/?]+(\?|$)#/${SCRATCH_DB}\1#")"

echo "Dropping scratch database $SCRATCH_DB (if it exists)"
"$PSQL" "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$SCRATCH_DB\"" >/dev/null
"$PSQL" "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$SCRATCH_DB\"" >/dev/null
trap '"$PSQL" "$ADMIN_URL" -c "DROP DATABASE IF EXISTS \"$SCRATCH_DB\"" >/dev/null' EXIT

START=$(date +%s)
"$PG_RESTORE" --no-owner --no-privileges -d "$SCRATCH_URL" "$DUMP"
END=$(date +%s)

"$PSQL" "$SCRATCH_URL" -v ON_ERROR_STOP=1 -c "
  SELECT 'bookings' AS table_name, count(*) FROM bookings
  UNION ALL SELECT 'commission_ledger', count(*) FROM commission_ledger
  UNION ALL SELECT 'payments', count(*) FROM payments
  UNION ALL SELECT 'notifications', count(*) FROM notifications;
"
echo "Restore drill passed in $((END - START))s: $DUMP"
