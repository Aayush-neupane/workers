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
#
# Fail-closed rules: in production, or whenever any R2_* offsite variable is
# set, encryption is REQUIRED (key set AND `age` installed) or this script
# exits 1 before dumping. Only a local-dev run (non-production and no R2_*
# variables at all) may keep a plaintext dump, with a warning.
set -euo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
DB_URL="${DATABASE_URL_DIRECT:-$DATABASE_URL}"
OUT_DIR="${BACKUP_DIR:-.data/backups}"
PG_DUMP="${PG_DUMP:-pg_dump}"

R2_ANY=0
for v in "${R2_BUCKET:-}" "${R2_ACCOUNT_ID:-}" "${R2_ACCESS_KEY_ID:-}" "${R2_SECRET_ACCESS_KEY:-}"; do
  [ -n "$v" ] && R2_ANY=1
done

if [ "${NODE_ENV:-}" = "production" ] || [ "$R2_ANY" = "1" ]; then
  if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
    echo "error: BACKUP_ENCRYPTION_KEY is required in production / with R2 offsite; refusing plaintext dump" >&2
    exit 1
  fi
  if ! command -v age >/dev/null 2>&1; then
    echo "error: age is required for encrypted backups but is not installed; refusing plaintext dump" >&2
    exit 1
  fi
fi

command -v "$PG_DUMP" >/dev/null 2>&1 || { echo "error: pg_dump ($PG_DUMP) not found" >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "error: python3 is required to parse DATABASE_URL (percent-decoding); refusing to continue" >&2; exit 1; }

# Parse DATABASE_URL into user/password/host/port/db without putting the
# password in argv: it goes into a 0600 pgpass file used via PGPASSFILE.
PARSED="$(python3 - "$DB_URL" <<'PY'
import sys
from urllib.parse import urlsplit, unquote
u = urlsplit(sys.argv[1])
if not u.hostname or not u.username or not u.path or u.path == "/":
    sys.exit("cannot parse host/user/db from DATABASE_URL")
print(unquote(u.username))
print(unquote(u.password or ""))
print(u.hostname)
print(u.port or "")
print(unquote(u.path.lstrip("/")))
PY
)" || { echo "error: could not parse DATABASE_URL" >&2; exit 1; }
{ IFS= read -r PGUSER; IFS= read -r PGPASS; IFS= read -r PGHOST; IFS= read -r PGPORT; IFS= read -r PGDATABASE; } <<< "$PARSED"
[ -n "$PGUSER" ] && [ -n "$PGHOST" ] && [ -n "$PGDATABASE" ] || { echo "error: DATABASE_URL is missing user, host or database" >&2; exit 1; }

PGPASS_TMP="$(mktemp)"
chmod 600 "$PGPASS_TMP"
trap 'rm -f "$PGPASS_TMP"' EXIT
ESC_PASS="${PGPASS//\\/\\\\}"; ESC_PASS="${ESC_PASS//:/\\:}"
printf '%s:%s:%s:%s:%s\n' "$PGHOST" "${PGPORT:-5432}" "$PGDATABASE" "$PGUSER" "$ESC_PASS" > "$PGPASS_TMP"
chmod 600 "$PGPASS_TMP"

mkdir -p -m 700 "$OUT_DIR"
FILE="$OUT_DIR/sajilo-dmk-$(date -u +%Y%m%dT%H%M%SZ)-$$-${RANDOM}${RANDOM}.dump"
if [ -e "$FILE" ]; then
  echo "error: backup file already exists, refusing to overwrite: $FILE" >&2
  exit 1
fi

DUMP_ARGS=(-h "$PGHOST" -U "$PGUSER" -d "$PGDATABASE" -Fc -f "$FILE")
[ -n "$PGPORT" ] && DUMP_ARGS+=(-p "$PGPORT")
PGPASSFILE="$PGPASS_TMP" "$PG_DUMP" "${DUMP_ARGS[@]}"
[ -s "$FILE" ] || { echo "error: pg_dump produced no output at $FILE" >&2; exit 1; }
chmod 600 "$FILE"

if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  if command -v age >/dev/null 2>&1; then
    if ! age -r "$BACKUP_ENCRYPTION_KEY" -o "$FILE.age" "$FILE"; then
      echo "error: age encryption failed; aborting without upload (plaintext kept locally, chmod 600)" >&2
      rm -f "$FILE.age"
      exit 1
    fi
    if [ ! -s "$FILE.age" ]; then
      echo "error: encrypted dump is empty; aborting without upload" >&2
      rm -f "$FILE.age"
      exit 1
    fi
    chmod 600 "$FILE.age"
    rm -f "$FILE"
    FILE="$FILE.age"
  else
    # Reachable only in local-dev-only mode: production/R2 gates above exit first.
    echo "warning: BACKUP_ENCRYPTION_KEY is set but age is not installed; keeping plaintext $FILE" >&2
  fi
else
  echo "warning: BACKUP_ENCRYPTION_KEY is not set; $FILE is stored unencrypted" >&2
fi

if [ "$R2_ANY" = "1" ]; then
  if [ -z "${R2_BUCKET:-}" ] || [ -z "${R2_ACCOUNT_ID:-}" ] || [ -z "${R2_ACCESS_KEY_ID:-}" ] || [ -z "${R2_SECRET_ACCESS_KEY:-}" ]; then
    echo "error: R2 offsite is partially configured (all of R2_BUCKET/R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY are required)" >&2
    exit 1
  fi
  if ! command -v aws >/dev/null 2>&1; then
    echo "error: R2_* is configured but aws is not installed; $FILE stays local only and offsite copy FAILED" >&2
    exit 1
  fi
  ENDPOINT="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"
  KEY="backups/$(basename "$FILE")"
  if ! UPLOAD_OUT="$(AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
      aws s3 cp "$FILE" "s3://$R2_BUCKET/$KEY" --endpoint-url "$ENDPOINT" 2>&1)"; then
    echo "error: R2 upload failed: $UPLOAD_OUT" >&2
    exit 1
  fi
  LOCAL_SIZE="$(wc -c < "$FILE" | tr -d ' ')"
  if ! REMOTE_SIZE="$(AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
      aws s3api head-object --bucket "$R2_BUCKET" --key "$KEY" --endpoint-url "$ENDPOINT" \
      --query ContentLength --output text 2>&1)"; then
    echo "error: R2 head-object verification failed: $REMOTE_SIZE" >&2
    exit 1
  fi
  if [ "$REMOTE_SIZE" != "$LOCAL_SIZE" ]; then
    echo "error: R2 size mismatch for s3://$R2_BUCKET/$KEY (local=$LOCAL_SIZE remote=$REMOTE_SIZE)" >&2
    exit 1
  fi
fi

echo "$FILE"
