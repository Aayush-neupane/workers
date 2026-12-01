# 05 — Security and Privacy

**Product:** Sajilo Damak  
**Scope:** Web, PWA, future mobile apps, admin, payments, KYC  
**Status:** Build-ready; legal review required before launch  
**Last updated:** 1 December 2026

---

## 1. Principles

1. **Least privilege.** Every role, token, bucket policy and database user gets only what it needs.
2. **Server is the truth.** Prices, commissions, statuses and payments are never trusted from the client.
3. **Money is append-only.** Ledger and audit rows are never edited or deleted.
4. **KYC is radioactive.** Store it privately, log access, and retain it only as long as necessary.
5. **OTP is a budget.** Rate limits and daily caps are a security control, not just a cost control.
6. **Fail closed.** If a signature, role or session check cannot be verified, deny.
7. **No PII in logs.** Debugging convenience never outranks privacy.
8. **Security ships with the feature.** No “add auth later.”

---

## 2. Assets

| Asset | Why it matters | Where it lives |
|---|---|---|
| Phone numbers and names | Identity, spam, harassment | Postgres |
| Home addresses and pins | Physical safety | Postgres |
| KYC documents | Identity theft, extortion | R2 private bucket |
| Completion codes | Job fraud | Hashed in Postgres |
| Payment references | Financial fraud | Postgres + provider |
| Commission ledger | Revenue integrity | Postgres |
| Admin sessions | Full platform control | Cookies + Postgres |
| SMS budget | Toll fraud | Provider account |
| Audit log | Accountability | Postgres |

---

## 3. Threat model

| Threat | Actor | Impact | Mitigation |
|---|---|---|---|
| OTP bombing / SMS toll fraud | Anonymous | Cost, denial of service | Per-phone/IP/global caps, resend delay, monitoring |
| Account takeover | Attacker | Bookings, PII | OTP expiry/attempts, session revocation, admin MFA |
| Fake bookings | Spammer | Supply waste | Phone verification, rate limits, admin review |
| Double assignment | System/concurrency | Two pros at one job | Row locks, conditional updates, tests |
| Price manipulation | Customer/worker | Revenue loss | Server-side price, consent flow, audit |
| Payment replay | Attacker | Free service | Signature, amount check, idempotency |
| Commission evasion | Worker | Revenue loss | Ledger, overdue block, reconciliation |
| KYC exfiltration | Insider/attacker | Identity theft | Private bucket, signed URLs, role limits, audit |
| Privilege escalation | Support/worker | Admin access | RBAC checks on every route, tests |
| CSRF | External site | Unwanted actions | SameSite, origin check, token |
| XSS | User content | Session theft | React escaping, CSP, sanitise rich text |
| SSRF | Upload/URL fields | Internal access | No user-controlled fetch, allowlist |
| Malicious upload | Attacker | Malware, storage abuse | Type/size limits, re-encode images, random keys |
| Review manipulation | Worker/customer | Trust damage | Verified bookings only, moderation, caps |
| Insider abuse | Admin | Data/financial loss | Audit log, least privilege, MFA, review |
| DDoS | Botnet | Outage | Cloudflare, rate limits, PM2 restart |
| Dependency compromise | Supply chain | Full compromise | Lockfile, audit, Dependabot, no postinstall surprises |
| Lost device (mobile) | Thief | Account access | Keychain/Keystore, refresh rotation, remote revoke |

---

## 4. Authentication

### 4.1 OTP rules

| Rule | Value |
|---|---|
| Length | 6 digits |
| Expiry | 5 minutes |
| Attempts | 5, then invalidate |
| Resend | 60 seconds |
| Storage | Hashed (bcrypt/argon2), never plaintext |
| Purpose | `login`, `worker_invite`, `phone_change` |
| Enumeration | Always return a neutral “if registered” response |
| Delivery | Sparrow SMS; console driver in dev/staging |
| Fallback | Email only if the account has one and SMS fails |

### 4.2 Session rules

- Web: httpOnly, Secure, SameSite=Lax cookie; opaque token; hash in `sessions`.
- Mobile: 15-minute access JWT + 30-day rotating refresh token; refresh hash in `sessions`.
- Revoke on logout, ban, phone change, passwordless reset and suspected compromise.
- Rolling expiry for web; absolute expiry for mobile refresh.
- Admin: TOTP MFA, 8-hour idle timeout, re-auth for destructive actions.
- One active session per device is not required; list sessions in account settings later.

### 4.3 Rate limits

| Surface | Limit |
|---|---|
| OTP request per phone | 1/60s, 5/hour, 10/day |
| OTP request per IP | 20/hour |
| OTP verify per IP | 20/hour |
| Global OTP send | 500/day (configurable) |
| Login attempts | 10/minute/IP |
| Booking create | 5/hour/user |
| Review create | 1/booking |
| Support ticket | 5/hour/user |
| Payment initiate | 10/hour/user |
| Upload | 20/hour/user |
| General API | 120/minute/IP or user |
| Admin API | 300/minute/admin |
| Webhooks | Signature required; no IP trust alone |

Limits are enforced in the app and, where possible, at Cloudflare/nginx. A single PM2 instance can use in-memory counters with a DB fallback for OTP caps; if the app scales horizontally, move counters to Postgres or Redis.

---

## 5. Authorization

### 5.1 Roles

`CUSTOMER`, `WORKER`, `SUPPORT`, `VERIFICATION`, `ADMIN`, `SUPERADMIN`.

A user can hold multiple roles (for example, a worker who also books). Authorization checks permissions, not just role names.

### 5.2 Permission matrix

| Permission | Support | Verification | Admin | Superadmin |
|---|---|---|---|---|
| `bookings.read.all` | Yes | No | Yes | Yes |
| `bookings.assign` | No | No | Yes | Yes |
| `bookings.cancel` | Policy | No | Yes | Yes |
| `bookings.override_complete` | No | No | Yes | Yes |
| `workers.read` | Limited | Yes | Yes | Yes |
| `workers.verify` | No | Yes | Yes | Yes |
| `workers.suspend` | No | No | Yes | Yes |
| `catalog.write` | No | No | Yes | Yes |
| `finance.read` | No | No | Yes | Yes |
| `finance.settle` | No | No | No | Yes |
| `refunds.create` | No | No | Yes | Yes |
| `support.read` | Yes | No | Yes | Yes |
| `settings.write` | No | No | Limited | Yes |
| `audit.read` | No | Own actions | Yes | Yes |
| `roles.write` | No | No | No | Yes |

### 5.3 Rules

- Every API route calls a guard before touching data.
- Resource ownership is checked after the role check (`booking.customerId === user.id`).
- Admin routes are never protected by UI hiding alone.
- A worker can only see jobs assigned to them.
- A support agent can see booking context but not full KYC documents.
- A verification officer can see KYC but not payment credentials.
- Role changes are audited.

---

## 6. Payments

- The server creates the payment reference and amount; the client cannot choose either.
- Verify the provider signature, amount, currency and reference before marking paid.
- Webhooks are idempotent by provider reference; replaying a webhook cannot double-credit.
- Never mark a payment paid from a redirect alone; the redirect is a hint, the webhook is the proof.
- Refunds require `refunds.create`, a reason and an audit row.
- Reconcile daily: provider settlement file vs `payments` vs `bookings`.
- Keep payment payloads out of general logs; store only the fields needed for dispute.
- Cash is recorded by the worker at completion; an admin can correct it with an audit note.
- Commission is computed server-side from the booking amount and `commissionBps`; the client never sends a commission value.

---

## 7. KYC and PII

### 7.1 KYC

- Documents: citizenship, selfie, optional trade proof.
- Stored in R2 private bucket under `kyc/{workerId}/`.
- Upload via presigned PUT; read via 5-minute signed GET.
- Only `VERIFICATION`, `ADMIN`, `SUPERADMIN` can read.
- Every read is logged (actor, document id, timestamp).
- Never include document keys in Sentry, analytics or general logs.
- Rejected documents are deleted after 90 days; approved documents are kept while the worker is active plus 12 months, then reviewed.
- A rejected worker can reapply after 30 days; the new submission is a new record.
- Do not use KYC images in marketing without explicit consent.

### 7.2 PII data map

| Data | Purpose | Retention | Access |
|---|---|---|---|
| Phone | Identity, OTP, contact | Account life + 12 months | Self, support, admin |
| Name | Service, receipt | Account life + 12 months | Self, assigned worker, admin |
| Address | Dispatch | 24 months after last booking | Self, assigned worker after accept, admin |
| KYC | Verification | Active + 12 months; rejected 90 days | Verification, admin |
| Booking history | Service, disputes, finance | 7 years | Self, worker (own), admin |
| Payment refs | Reconciliation | 7 years | Finance/admin |
| Logs | Security | 30 days | Admin |
| Push tokens | Notifications | Until unsubscribe | Self, system |

### 7.3 Deletion and export

- Account deletion anonymises name, phone, email and address; financial rows remain linked to an anonymous user id.
- Deletion is blocked while an active booking or open dispute exists.
- KYC files are deleted (or irreversibly detached) after the retention period.
- Data export is available on request within 30 days; self-serve export is post-launch.
- Backups age out on their retention schedule; deletion is not retroactive to backups.

---

## 8. Input, output and application security

- **Validation:** Zod at every API boundary and Server Action; reject unknown fields.
- **SQL injection:** Prisma parameterises queries; raw SQL only with tagged parameters.
- **XSS:** React escapes by default; no `dangerouslySetInnerHTML` without a sanitizer and a review.
- **CSRF:** SameSite=Lax plus origin check on cookie-authenticated mutations.
- **SSRF:** no user-supplied URLs are fetched server-side; image URLs are R2 keys only.
- **Open redirects:** only allow relative paths or an allowlist.
- **File uploads:** allowlist JPEG/PNG/PDF/WebP; max 5 MB (KYC 10 MB); re-encode images; random keys; no execution.
- **Headers:** HSTS, CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors.
- **CSP:** start with a report-only policy, then enforce; allow only self, R2 image host, Cloudflare and the map tile host.
- **Error messages:** never expose stack traces, SQL or provider payloads to the client.
- **Dependencies:** lockfile committed; `npm audit` weekly; no unknown postinstall scripts.
- **Secrets:** `.env` only, never in git, never in client bundles; only `NEXT_PUBLIC_*` values are public.

---

## 9. Abuse and fraud

| Abuse | Control |
|---|---|
| OTP bombing | Phone/IP/global caps, resend delay, provider alerts |
| Fake accounts | Phone verification, device/IP signals, admin review |
| Fake bookings | Booking rate limit, no-show tracking, phone ban |
| Review manipulation | One review per completed booking, moderation, pattern review |
| Collusion (customer + worker) | Commission ledger, refund patterns, manual review |
| Coupon/referral abuse (parity) | One per phone, completed-booking trigger, caps |
| Worker poaching | In-app contact only until en route; terms |
| Harassment | Report/block, masked contact, support escalation |
| Chargeback/fraud | Provider verification, evidence pack, refund policy |
| Scraping | Rate limits, Cloudflare bot rules, no public worker directory |

---

## 10. Privacy and compliance

- **Nepal Privacy Act 2075 (2018):** collect only what is needed, state the purpose, obtain consent, allow access/correction, protect data, notify on breach.
- **Electronic Transactions Act 2063:** retain electronic records; do not misuse another person’s identity.
- **Consumer Protection Act 2075:** clear pricing, cancellation and refund terms.
- **Legal review:** have a Nepali lawyer review the privacy policy, terms, worker agreement and refund policy before launch.
- **Consent:** separate consent for terms/privacy, marketing SMS and optional analytics. No pre-ticked boxes.
- **Cookies:** essential only; no ad trackers. A small cookie notice is enough.
- **Children:** the service is for adults; do not knowingly collect data from under-18s.
- **Cross-border transfer:** Neon (Singapore) and Cloudflare R2 store data outside Nepal; disclose this in the privacy policy.
- **Breach notification:** notify affected users and the regulator where required; document the decision.
- **Data processing agreements:** accept standard terms for Neon, Cloudflare, Resend and Sparrow; document them.

---

## 11. Infrastructure security

- SSH keys only; no root login; no password auth.
- UFW allows 22/80/443 only.
- fail2ban for SSH and nginx auth failures.
- Separate `sajilo` user; no sudo; app files owned by that user.
- `.env` mode 600.
- Cloudflare proxy and TLS Full (strict); HSTS after launch.
- Neon and R2 credentials scoped to Sajilo only.
- No production credentials on developer machines; use staging keys.
- Backups encrypted with `age`; private key offline.
- Restore drill before launch.
- Dependency and OS patching weekly.
- Admin MFA enforced in the app.
- Access review quarterly; remove departed admins immediately.
- No shared admin accounts.

---

## 12. Mobile app security (when built)

- Store tokens in iOS Keychain / Android Keystore, never AsyncStorage.
- Rotate refresh tokens on every use; revoke the old one.
- Revoke all sessions on logout and on “sign out everywhere.”
- Do not cache KYC or full addresses in plaintext.
- Use certificate pinning only if the operational cost is acceptable; prefer standard TLS + short tokens.
- Hide OTPs and completion codes from screenshots where the OS allows it.
- Request camera/location only when needed, with a clear reason.
- Keep the API contract identical; do not add a weaker mobile-only auth path.
- Sentry mobile: scrub PII, disable screenshots of sensitive screens if possible.
- App store privacy declarations must match the data map above.

---

## 13. Logging and monitoring

- Log: request id, route, status, duration, actor id (not phone), error code.
- Never log: OTP, completion code, phone, address, KYC key, payment payload, bearer token.
- Sentry: scrub `phone`, `address`, `otp`, `authorization`, `cookie`.
- Audit log: actor, action, entity, entity id, reason, IP, user agent, timestamp.
- Alert on: OTP failure spike, 401/403 spike, payment mismatch, multiple settlement attempts, mass deletion, admin login from a new location (optional).
- Keep security logs 30 days; audit/financial logs 7 years.

---

## 14. Incident response

### Severity

| Level | Example | Response |
|---|---|---|
| P0 | Data breach, payment loss, full outage | Immediate; owner paged; maintenance mode |
| P1 | Auth broken, bookings lost, admin takeover | Within 1 hour |
| P2 | Single feature broken, SMS delay | Within 4 hours |
| P3 | Cosmetic, minor bug | Next business day |

### Steps

1. **Detect** — uptime, Sentry, provider alert, user report.
2. **Contain** — disable the feature flag, revoke sessions, rotate the secret, put up maintenance mode.
3. **Preserve** — snapshot logs and database state; do not delete evidence.
4. **Assess** — who/what is affected; legal/notification obligation.
5. **Fix** — rollback or forward-fix; verify with a smoke test.
6. **Notify** — owner, affected users if required, regulator if required.
7. **Review** — short blameless postmortem within 5 days; add a test or control.

**Contacts:** DMK owner, Sajilo admin, hosting provider, Neon support, payment provider, SMS provider.

---

## 15. Launch security checklist

- [ ] `AUTH_SECRET` is 32+ random bytes and unique to Sajilo.
- [ ] Admin MFA enabled and tested.
- [ ] RBAC matrix tested with each role.
- [ ] OTP rate limits and daily caps verified.
- [ ] Session revocation tested (logout, ban, phone change).
- [ ] CSRF/origin checks on every cookie mutation.
- [ ] Payment webhook signature and amount verification tested in sandbox.
- [ ] Refund flow tested end to end.
- [ ] KYC bucket is private; signed URLs expire; access logged.
- [ ] File upload type/size limits tested.
- [ ] CSP and security headers present; no mixed content.
- [ ] No secrets in client bundle or git history.
- [ ] Dependency audit clean or accepted with a note.
- [ ] Backups encrypted and restore drill passed.
- [ ] Uptime, Sentry and disk/RAM alerts live.
- [ ] Privacy policy, terms, refund and cancellation pages published.
- [ ] Consent records written on signup.
- [ ] Account deletion path tested.
- [ ] Logs redact phone, OTP, address and tokens.
- [ ] Admin routes return 403 for non-admin roles.
- [ ] Rate limits tested under load.
- [ ] VPS firewall, fail2ban and SSH hardening verified.
- [ ] Separate Neon/R2 credentials; Pana credentials not reused.
- [ ] Incident contacts and rollback runbook printed.
- [ ] Legal review completed.

---

## 16. Open risks

| Risk | Residual | Owner |
|---|---|---|
| SMS provider outage | Medium | Engineering |
| Shared VPS compromise affects both products | Medium | Infrastructure |
| Insider access to KYC | Low–medium | Admin |
| Phone number recycling | Low | Product |
| Cash reconciliation fraud | Medium | Finance |
| Legal interpretation of Nepal privacy law | Medium | Legal |
| App store privacy declarations | Low (future) | Mobile |
| Cloudflare account takeover | Low | DMK |

---

**Related:** `03-architecture.md`, `04-infrastructure.md`, `07-method.md`.
