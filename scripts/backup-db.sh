#!/usr/bin/env bash
# Nightly-friendly logical backup. Uses the direct connection when present.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
DB_URL="${DATABASE_URL_DIRECT:-$DATABASE_URL}"
OUT_DIR="${BACKUP_DIR:-.data/backups}"
PG_DUMP="${PG_DUMP:-pg_dump}"

mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/sajilo-dmk-$(date -u +%Y%m%dT%H%M%SZ).dump"
"$PG_DUMP" "$DB_URL" -Fc -f "$FILE"
echo "$FILE"
