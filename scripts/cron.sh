#!/usr/bin/env bash
# Runs every due background job. Crontab example: deploy/crontab.example.
#
# Auth housekeeping (expired OTP codes and long-expired sessions) lives in
# pruneExpiredAuth() in src/features/auth/session.ts. It is exported but not
# wired into a jobs route yet: jobs routes are owned by another slice, so when
# one of them calls it, add that job name to the loop below.
set -uo pipefail
cd "$(dirname "$0")/.."
set -a
# shellcheck disable=SC1091
. ./.env
set +a

if [ -z "${CRON_SECRET:-}" ]; then
  echo "cron.sh: CRON_SECRET is empty or unset; refusing to loop with a blank bearer." >&2
  exit 1
fi

BASE="${CRON_BASE_URL:-http://127.0.0.1:3001}"
fail=0

for job in outbox nudges anniversaries invoices bookings; do
  if ! curl -fsS -X POST -H "Authorization: Bearer ${CRON_SECRET}" "$BASE/api/v1/jobs/${job}" >/dev/null; then
    echo "$(date -u +%FT%TZ) job ${job} failed" >&2
    fail=1
  fi
done

exit "$fail"
