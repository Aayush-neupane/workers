#!/usr/bin/env bash
# Runs every due background job. Crontab example: deploy/crontab.example.
#
# Auth housekeeping (expired OTP codes and long-expired sessions) lives in
# pruneExpiredAuth() in src/features/auth/session.ts and IS wired in: the
# "bookings" job below calls POST /api/v1/jobs/bookings, which runs it.
#
# .env is parsed line-by-line (never sourced/executed); only allowlisted
# keys are exported. The bearer secret travels in a 0600 curl config file,
# never in argv.
set -uo pipefail
cd "$(dirname "$0")/.."

ENV_FILE="${CRON_ENV_FILE:-./.env}"
if [ ! -f "$ENV_FILE" ]; then
  echo "cron.sh: $ENV_FILE not found; refusing to run" >&2
  exit 1
fi

while IFS= read -r line || [ -n "$line" ]; do
  line="${line%$'\r'}"
  case "$line" in
    ''|'#'*) continue ;;
  esac
  case "$line" in
    CRON_SECRET=*|CRON_BASE_URL=*|NODE_ENV=*)
      key="${line%%=*}"
      value="${line#*=}"
      # Strip one pair of surrounding single or double quotes.
      case "$value" in
        \"*\") value="${value#\"}"; value="${value%\"}" ;;
        \'*\') value="${value#\'}"; value="${value%\'}" ;;
      esac
      export "$key=$value"
      ;;
  esac
done < "$ENV_FILE"

if [ -z "${CRON_SECRET:-}" ] || [ "${#CRON_SECRET}" -lt 16 ]; then
  echo "cron.sh: CRON_SECRET is unset or shorter than 16 characters; refusing to loop with a weak bearer." >&2
  exit 1
fi

BASE="${CRON_BASE_URL:-http://127.0.0.1:3001}"
SCHEME="${BASE%%://*}"
REST="${BASE#*://}"
HOST="${REST%%[:/]*}"
case "$SCHEME" in
  https) ;;
  http)
    case "$HOST" in
      127.0.0.1|localhost|\[::1\]) ;;
      *) echo "cron.sh: refusing plain-http CRON_BASE_URL for non-loopback host '$HOST' (use https)" >&2; exit 1 ;;
    esac
    ;;
  *) echo "cron.sh: CRON_BASE_URL must be http (loopback) or https" >&2; exit 1 ;;
esac

command -v flock >/dev/null 2>&1 || { echo "cron.sh: flock not found (util-linux is required for serialization)" >&2; exit 1; }
LOCK_FILE="${CRON_LOCK_FILE:-.data/cron.lock}"
mkdir -p "$(dirname "$LOCK_FILE")"
exec 9>"$LOCK_FILE"
flock -n 9 || exit 0

CURL_CONFIG="$(mktemp)"
chmod 600 "$CURL_CONFIG"
trap 'rm -f "$CURL_CONFIG"' EXIT
ESC_SECRET="${CRON_SECRET//\\/\\\\}"; ESC_SECRET="${ESC_SECRET//\"/\\\"}"
printf 'header = "Authorization: Bearer %s"\n' "$ESC_SECRET" > "$CURL_CONFIG"
chmod 600 "$CURL_CONFIG"

fail=0
for job in outbox nudges anniversaries invoices bookings; do
  if ! curl -fsS -K "$CURL_CONFIG" --connect-timeout 5 --max-time 30 -X POST "$BASE/api/v1/jobs/${job}" >/dev/null; then
    echo "$(date -u +%FT%TZ) job ${job} failed" >&2
    fail=1
  fi
done

exit "$fail"
