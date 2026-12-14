#!/usr/bin/env bash
# Nightly-friendly logical backup. Uses the direct connection when present.
#
# Encryption: when BACKUP_ENCRYPTION_KEY holds an age recipient (age1...,
# generate with `age-keygen`), the dump is encrypted with `age` and the
# plaintext is removed. Without it the dump stays plaintext on local disk.
# Offsite: when R2_BUCKET/R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY
# are set and the AWS CLI is installed, the (encrypted, when possible) file is
# copied to s3://$R2_BUCKET/backups/. Otherwise it stays local.
# Retention: dumps older than 14 days are pruned by deploy/crontab.example.
# Encrypted restores need the age identity: decrypt first, then run
# scripts/restore-drill.sh with the plaintext file.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
DB_URL="${DATABASE_URL_DIRECT:-$DATABASE_URL}"
OUT_DIR="${BACKUP_DIR:-.data/backups}"
PG_DUMP="${PG_DUMP:-pg_dump}"

mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/sajilo-dmk-$(date -u +%Y%m%dT%H%M%SZ).dump"
"$PG_DUMP" "$DB_URL" -Fc -f "$FILE"

if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  if command -v age >/dev/null 2>&1; then
    age -r "$BACKUP_ENCRYPTION_KEY" -o "$FILE.age" "$FILE" && rm "$FILE"
    FILE="$FILE.age"
  else
    echo "warning: BACKUP_ENCRYPTION_KEY is set but age is not installed; keeping plaintext $FILE" >&2
  fi
else
  echo "warning: BACKUP_ENCRYPTION_KEY is not set; $FILE is stored unencrypted" >&2
fi

if [ -n "${R2_BUCKET:-}" ] && [ -n "${R2_ACCOUNT_ID:-}" ] && \
   [ -n "${R2_ACCESS_KEY_ID:-}" ] && [ -n "${R2_SECRET_ACCESS_KEY:-}" ]; then
  if command -v aws >/dev/null 2>&1; then
    AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
      aws s3 cp "$FILE" "s3://$R2_BUCKET/backups/$(basename "$FILE")" \
        --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" >/dev/null
  else
    echo "warning: R2_* is configured but aws is not installed; $FILE stays local only" >&2
  fi
fi

echo "$FILE"
