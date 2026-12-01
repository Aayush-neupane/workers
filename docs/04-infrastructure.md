# 04 — Infrastructure and Operations

**Hosting:** Shared DMK VPS + Neon + Cloudflare R2  
**Working domain:** `sajilodamak.com` (final domain TBD)  
**Status:** Build-ready; VPS upgrade required before production  
**Last updated:** 1 December 2026

---

## 1. Topology

```text
                    Cloudflare (DNS, proxy, TLS, cache)
                                   │
                          nginx on the DMK VPS
                     ┌─────────────┴─────────────┐
                     │                           │
              pana.it.com                   sajilodamak.com
              ‎127.0.0.1:3000                ‎127.0.0.1:3001
                     │                           │
                 PM2: pana                   PM2: sajilo
                     │                           │
              Neon: pana project           Neon: sajilo project
                     │                           │
              R2: pana bucket              R2: sajilo bucket
                     │                           │
                     └──────── shared VPS ───────┘
                          Ubuntu 24.04 LTS
                          2 vCPU / 4 GB / 40 GB
```

The apps share the machine and nginx, not their users, secrets, databases or buckets.

---

## 2. VPS

### 2.1 Current state

Pana runs on **1 vCPU / 2 GB RAM / 20 GB disk** with 2 GB swap. That is already tight for one Next.js app and its builds.

### 2.2 Required state before Sajilo production

| Resource | Minimum | Recommended |
|---|---|---|
| vCPU | 2 | 2 |
| RAM | 4 GB | 4 GB |
| Swap | 2 GB | 2 GB |
| Disk | 40 GB NVMe | 40 GB NVMe |
| OS | Ubuntu 24.04 LTS | Ubuntu 24.04 LTS |
| Bandwidth | 20 TB | 20 TB |

**Why:** two Next.js apps, two PM2 processes, two build caches, nginx, logs and the OS. Builds are the memory spike; without headroom the OOM killer will take down Pana or Sajilo.

### 2.3 Guardrails

- Build **one app at a time**. Never run `npm run build` for Pana and Sajilo concurrently.
- Keep `NODE_OPTIONS=--max-old-space-size=1024` for builds.
- PM2 `max_memory_restart: 700M` per app.
- Prune `.next/cache` after releases.
- Keep uploads out of the disk (R2).
- Alert at 70% disk and 70% RAM.
- If memory pressure persists, move Sajilo to its own VPS or upgrade to 4 vCPU / 8 GB. Do not add a third always-on app to this box; staging runs on demand (section 7).

---

## 3. Isolation on the shared VPS

| Layer | Pana | Sajilo |
|---|---|---|
| Linux user | `pana` | `sajilo` |
| App directory | `/var/www/pana` | `/var/www/sajilo` |
| PM2 app | `pana` | `sajilo` |
| Port | 3000 | 3001 |
| Nginx site | `pana.conf` | `sajilo.conf` |
| Env file | `/var/www/pana/.env` | `/var/www/sajilo/.env` |
| Neon project | Pana | Sajilo |
| R2 bucket | Pana | Sajilo |
| Backups | `/var/backups/pana` | `/var/backups/sajilo` |
| Logs | PM2 | PM2 |
| Deploy key | Pana repo | Sajilo repo |

**Rules**

- Neither app user can read the other’s `.env`.
- No shared database role. Each Neon project has its own credentials.
- No shared R2 token; scope each token to its bucket.
- Nginx server blocks are separate files; no shared `location` hacks.
- The deploy user is not in the `sudo` group.
- SSH access is key-only; root login is disabled.

---

## 4. Neon Postgres

| Item | Value |
|---|---|
| Project | `sajilo` (separate from Pana) |
| Version | Postgres 17 |
| Region | AWS `ap-southeast-1` (Singapore) |
| Plan | Neon Launch or equivalent |
| Compute | Autoscaling 0.25–1 CU |
| Scale to zero | 5 minutes |
| Restore window | 7 days PITR |
| Connection | Pooled `DATABASE_URL`; direct `DATABASE_URL_DIRECT` for migrations and dumps |

- Use the pooled URL for the app and Prisma runtime.
- Use the direct URL for `prisma migrate deploy`, `pg_dump` and admin scripts.
- Enable connection pooling limits suitable for one Next.js instance.
- Create a read-only role for reporting later; do not use the owner role for the app if avoidable.
- Test the connection from the VPS before deploying (`psql` or a small script).

---

## 5. Cloudflare R2

| Item | Value |
|---|---|
| Bucket | `sajilo-prod` |
| Access | Private; no public bucket |
| Prefixes | `kyc/`, `jobs/`, `avatars/`, `exports/`, `backups/` |
| CORS | Only the app origin(s) for presigned uploads |
| Lifecycle | Abort incomplete uploads after 7 days |
| Versioning | Enabled for `jobs/` and `avatars/`; optional for `kyc/` |
| Backups | Nightly DB dumps under `backups/db/` |

- Use a scoped API token: object read/write for this bucket only.
- Signed GET URLs expire in 5 minutes.
- Presigned PUT URLs expire in 10 minutes and constrain content type and size.
- KYC objects are never cached by Cloudflare.
- Keep a local `.data/uploads` driver for development; never use it in production.

---

## 6. DNS and TLS

### DNS

- Cloudflare manages the zone.
- `A` record for the apex and `www` to the VPS IPv4.
- Proxy enabled (orange cloud) for the web app.
- `api` subdomain is not needed at launch; the app serves `/api/v1`.
- Staging uses `staging.sajilodamak.com` with the same proxy.

### TLS

Two acceptable options:

1. **Cloudflare origin certificate** on nginx, Cloudflare SSL mode **Full (strict)**. Recommended for a proxied domain.
2. **certbot** with HTTP-01 if the proxy is off during issuance. Use DNS-01 if proxied.

- HSTS enabled after the first successful production day.
- No mixed content; all assets same-origin or HTTPS.
- Renewal monitored; expiry alert at 14 days.

---

## 7. Environments

| Environment | URL | App | Database | Purpose |
|---|---|---|---|---|
| Local | `http://localhost:3001` | `next dev` | Local Postgres or Neon dev branch | Development |
| Staging | `staging.sajilodamak.com` | On-demand process on 3002 | Neon branch | QA, demo, migrations |
| Production | `sajilodamak.com` | PM2 `sajilo` on 3001 | Neon production | Live |

- Staging is protected by HTTP basic auth or Cloudflare Access.
- Staging is not always-on: start it for a QA window, stop it after, and never build it at the same time as Pana or Sajilo production.
- Staging uses the same code and migrations, different secrets.
- Seed data is fake; never copy production PII into staging.
- Console SMS/email drivers in local and staging unless a real delivery test is planned.

---

## 8. Deploy

### 8.1 First install

```bash
# as root, once
adduser --disabled-password --gecos "" sajilo
mkdir -p /var/www/sajilo /var/backups/sajilo
chown -R sajilo:sajilo /var/www/sajilo /var/backups/sajilo

# as sajilo
ssh sajilo@<host>
git clone <repo> /var/www/sajilo
cd /var/www/sajilo
cp .env.production.example .env
# fill secrets, then:
npm ci
npx prisma migrate deploy
npm run build
pm2 start deploy/ecosystem.config.cjs
pm2 save
```

### 8.2 Every release

```bash
ssh sajilo@<host>
cd /var/www/sajilo
git pull --ff-only origin main
npm ci
npx prisma migrate deploy          # direct URL
npm run build
rm -rf .next.prev && cp -a .next .next.prev   # keep one rollback build
pm2 reload sajilo --update-env
curl -fsS http://127.0.0.1:3001/api/health
```

- Deploys are **git only**. No rsync of source files.
- `main` is the source of truth.
- Migrations are forward-only and reviewed before production.
- Run `npm ci` only when `package-lock.json` changes; running it every time is safe but slower.
- Keep the previous `.next` build for rollback.
- Deploy during low traffic when possible.

### 8.3 Rollback

```bash
cd /var/www/sajilo
rm -rf .next.bad
mv .next .next.bad
mv .next.prev .next
pm2 reload sajilo --update-env
curl -fsS http://127.0.0.1:3001/api/health
```

- Database migrations are **not** rolled back automatically. Make migrations additive; avoid destructive changes in the same release.
- If a migration is destructive, take a dump first and have a forward-fix ready.
- Record the rollback in the incident log.

### 8.4 PM2

`deploy/ecosystem.config.cjs`:

```js
module.exports = {
  apps: [{
    name: "sajilo",
    cwd: "/var/www/sajilo",
    script: "node_modules/next/dist/bin/next",
    args: "start -p 3001",
    instances: 1,
    exec_mode: "fork",
    max_memory_restart: "700M",
    env: { NODE_ENV: "production" },
    out_file: "/var/log/sajilo/out.log",
    error_file: "/var/log/sajilo/error.log",
    time: true,
  }],
};
```

- One fork instance is enough for launch; scaling horizontally needs shared rate-limit/session handling or sticky sessions.
- `pm2 save` after changes; `pm2 startup` for boot.

### 8.5 Nginx

Separate `sajilo.conf`:

```nginx
server {
  listen 80;
  server_name sajilodamak.com www.sajilodamak.com;
  client_max_body_size 10m;

  location /_next/static/ {
    proxy_pass http://127.0.0.1:3001;
    add_header Cache-Control "public, max-age=31536000, immutable";
  }

  location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;
  }
}
```

- TLS block added by certbot or the Cloudflare origin certificate.
- SSE routes need `proxy_buffering off` and a longer read timeout.
- Uploads go directly to R2 via presigned URLs; nginx does not proxy file bodies.

---

## 9. CI

GitHub Actions on pull requests:

```text
npm ci
npx prisma generate
npm run typecheck
npm run lint
npm test
npm run build
```

- No production secrets in PR jobs.
- Integration tests use a disposable Postgres service or a Neon branch with a restricted key.
- E2E runs on `main` or manually, not on every PR if it is slow.
- CI must be green before merge.
- Deploy is manual on the VPS; no auto-deploy from CI at launch.

---

## 10. Backups and restore

### What is backed up

| Data | Method | Retention |
|---|---|---|
| Neon database | PITR | 7 days |
| Nightly logical dump | `pg_dump -Fc`, encrypted, uploaded to R2 | 14 daily + 8 weekly |
| R2 KYC/job files | Bucket versioning + lifecycle | 30 days versions |
| `.env` | 1Password vault | Manual, versioned |
| Deploy config | Git | Forever |

### Nightly dump

```bash
pg_dump "$DATABASE_URL_DIRECT" -Fc -f /var/backups/sajilo/db-$(date +%F).dump
age -r "$BACKUP_PUBLIC_KEY" -o /var/backups/sajilo/db-$(date +%F).dump.age \
  /var/backups/sajilo/db-$(date +%F).dump
rm /var/backups/sajilo/db-$(date +%F).dump
aws s3 cp /var/backups/sajilo/db-$(date +%F).dump.age \
  s3://sajilo-prod/backups/db/ --endpoint-url "$R2_ENDPOINT"
```

- Keep the private key offline (1Password).
- Test a restore into a scratch Neon branch **before launch** and quarterly after.
- A backup that has never been restored is a hope, not a backup.

### Restore drill

1. Create a scratch Neon branch or local Postgres.
2. `age -d -i key.txt db-YYYY-MM-DD.dump.age | pg_restore -d "$TEST_URL"`.
3. Run a smoke query: counts, latest booking, ledger sum.
4. Point a staging app at it and sign in with a test account.
5. Record the time taken (target under 2 hours).

---

## 11. Monitoring and logs

| Signal | Tool | Alert |
|---|---|---|
| Uptime | UptimeRobot | 2 failures in 3 minutes |
| Errors | Sentry | New issue or error rate > 1% |
| Health | `/api/health` | Non-200 |
| Disk | VPS agent/cron | > 70% |
| RAM | VPS agent/cron | > 70% |
| SSL | Cloudflare/certbot | 14 days to expiry |
| Neon | Neon dashboard | Compute/connections near limit |
| SMS | Provider dashboard | Delivery < 95% |
| Payments | Reconciliation job | Unmatched payment > 1 |
| Backups | Cron + R2 | Missing nightly file |

- PM2 logs to `/var/log/sajilo/`; logrotate daily, keep 14 days.
- Never log PII, OTPs or payment payloads.
- UptimeRobot hits `/api/health` (DB check) every minute.
- Sentry release tags match the git SHA.
- A simple status page is optional; the support WhatsApp is the fallback.

---

## 12. SMS, email and payments

### Sparrow SMS

- Register the sender ID and templates early; this is a lead-time item.
- Store `SPARROW_TOKEN` and `SPARROW_SENDER_ID` in `.env`.
- Local/staging use a console driver; never send real SMS in tests.
- Monitor delivery rate and cost; cap daily sends.
- OTP messages are transactional; marketing needs opt-in.

### Resend

- Verify the sending domain; add SPF, DKIM and DMARC.
- Use `receipts@` and `no-reply@` addresses.
- Local/staging log emails instead of sending.
- Bounce and complaint webhooks go to the admin inbox.

### eSewa / Khalti

- Start merchant onboarding in week 1; approval is the long pole.
- Sandbox credentials in staging; live credentials only in production.
- Webhook URLs must be public HTTPS and idempotent.
- Keep a manual reconciliation sheet until the integration is proven.
- Do not enable online payments in the UI until a full refund test passes.

---

## 13. Security operations

- UFW: allow 22, 80, 443 only.
- fail2ban for SSH and nginx auth failures.
- SSH keys only; password auth off; root login off.
- `unattended-upgrades` for security patches.
- Separate non-sudo deploy user.
- `.env` mode `600`, owned by the app user.
- No secrets in git, CI logs or Sentry.
- Rotate the Neon password, R2 token, SMS key, Resend key and `AUTH_SECRET` on a schedule and after any suspected leak.
- `npm audit` weekly; Dependabot enabled.
- Cloudflare WAF rules can be added after launch if abuse appears.
- Admin MFA is enforced in the app, not just at the network edge.

---

## 14. Cost estimate

| Item | Monthly (USD, approx.) |
|---|---|
| VPS upgrade (2 vCPU / 4 GB) | $12–20 |
| Neon Launch | $19 |
| Cloudflare R2 (10 GB + ops) | $1–3 |
| Resend | $0 (free tier) |
| Sparrow SMS (2,000 messages) | $15–30 |
| Sentry | $0 (free tier) |
| UptimeRobot | $0 (free tier) |
| Cloudflare | $0 (free plan) |
| Domain | $1–2 amortised |
| **Total** | **~$50–75** |

Excludes one-off design, photography and app store fees. SMS is the variable cost to watch.

---

## 15. Capacity plan

| Metric | Launch | 12 months |
|---|---|---|
| Users | 2,000 | 10,000 |
| Bookings/month | 300 | 2,000 |
| Concurrent users | 50 | 200 |
| DB size | < 1 GB | < 5 GB |
| R2 storage | < 5 GB | < 50 GB |

- Vertical scaling first: 2 → 4 vCPU, 4 → 8 GB.
- If Pana and Sajilo both grow, split into separate VPS instances before adding a third app.
- Neon compute scales independently; watch connection count.
- Cloudflare caches static assets; images are served from R2 through signed URLs (not cached publicly).
- The first bottleneck will be build memory, not request throughput.

---

## 16. Runbooks

### First deploy

1. Upgrade the VPS and add swap.
2. Create the `sajilo` user and directories.
3. Create the Neon project and R2 bucket.
4. Register the domain and Cloudflare zone.
5. Add nginx site and TLS.
6. Clone the repo and fill `.env`.
7. `npm ci`, `prisma migrate deploy`, `npm run build`.
8. `pm2 start`, `pm2 save`, `pm2 startup`.
9. Health check and smoke test.
10. Add UptimeRobot and Sentry.

### Rotate a secret

1. Generate the new value.
2. Update `.env` on the server (and 1Password).
3. `pm2 reload sajilo --update-env`.
4. Verify health and the affected integration.
5. Revoke the old value at the provider.

### Restore a database

1. Pick the dump or PITR timestamp.
2. Restore into a scratch branch first.
3. Verify counts and a test login.
4. If production must be restored, put up maintenance mode.
5. Restore, run migrations if needed, reload, smoke test.
6. Write an incident note.

### Incident response

1. Confirm the incident (uptime, Sentry, user report).
2. Put up maintenance mode if data integrity is at risk.
3. Stop the bleeding: rollback, disable the feature flag, rotate the secret.
4. Preserve logs.
5. Notify the owner.
6. Fix, verify, and write a short postmortem.

---

## 17. Mobile app infrastructure (later)

- App Store and Play Console accounts.
- Bundle IDs: `com.dmk.sajilodamak` (confirm).
- Universal links: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`.
- Push: FCM and APNs keys, or Expo push service.
- API CORS: allow the app origins; bearer tokens, no cookies.
- Privacy manifest (iOS) and data safety form (Android).
- Staged rollout and crash reporting (Sentry React Native).
- No separate backend; the same `/api/v1` serves the apps.

---

## 18. Disaster recovery

| Scenario | Recovery |
|---|---|
| App crash | PM2 restarts; health check; rollback if release-related |
| Bad deploy | Previous `.next` + PM2 reload |
| DB corruption | Neon PITR or nightly dump into a branch |
| R2 object loss | Versioning / provider durability; KYC re-upload |
| VPS loss | Rebuild from git, restore Neon, reattach R2, repoint DNS |
| Secret leak | Rotate all secrets, revoke sessions, audit access |
| Domain/DNS loss | Cloudflare zone export; registrar recovery |

**Targets:** RTO 4 hours, RPO 24 hours (PITR can be minutes). Test the rebuild path once before launch.

---

**Related:** `03-architecture.md`, `05-security.md`, `07-method.md`.
