# 03 — Architecture

**Product:** Sajilo Damak  
**Stack:** Next.js 16 · TypeScript · Tailwind v4 · Prisma · Neon Postgres · R2  
**Status:** Build-ready  
**Last updated:** 1 December 2026

---

## 1. Overview

One Next.js application serves four surfaces from one deployment:

- **Marketing** — public, indexable catalog and content.
- **Customer** — booking, tracking, account, support.
- **Worker** — jobs, availability, earnings, documents.
- **Admin** — operations, verification, finance, catalog.

All core flows are exposed through a versioned REST API under `/api/v1`. The web app uses the same API for mutations that future mobile apps will use. Server Components read directly from the service layer where it is safe to do so; they never bypass authorization.

```text
Browser / PWA / future iOS & Android
                │
        HTTPS (Cloudflare)
                │
      nginx → Next.js (PM2, port 3001)
                │
   ┌────────────┼─────────────┬──────────────┐
   │            │             │              │
Neon Postgres  R2        Sparrow SMS    eSewa / Khalti
   │            │             │              │
 Prisma      signed URLs   OTP/alerts     webhooks
```

---

## 2. Stack decisions

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 16 App Router | Matches Pana, server rendering, route handlers, PWA |
| Language | TypeScript strict | Shared contracts with future apps |
| Styling | Tailwind v4 + CSS tokens | Fast UI, one token source |
| ORM | Prisma 6 | Typed schema, migrations, matches Pana |
| Database | Neon Postgres 17 | Managed, PITR, Singapore region |
| Auth | Custom phone OTP + jose | Nepal-first, no OAuth dependency |
| Validation | Zod 4 | Shared request/response contracts |
| Files | Cloudflare R2 | Private KYC, signed URLs, cheap |
| Maps | Leaflet + OpenStreetMap | No API key, good enough for Damak |
| SMS | Sparrow SMS | Nepal sender ID, local delivery |
| Email | Resend | Transactional receipts and alerts |
| Push | web-push now, FCM/APNs later | Provider-neutral notification layer |
| Payments | eSewa + Khalti, cash default | Local rails, optional online |
| Realtime | SSE + polling fallback | One VPS, no websocket infrastructure |
| Analytics | Cloudflare Web Analytics | No server, no cookies, privacy-friendly |
| Errors | Sentry free | Client and server exceptions |
| Tests | node:test + Playwright | Matches Pana; fast and dependency-light |

---

## 3. Repository structure

The old `frontend/` and `backend/` stay in place until cutover. The new app lives at the root.

```text
/
├── src/
│   ├── app/
│   │   ├── (marketing)/          # home, services, categories, about, legal
│   │   ├── (customer)/           # bookings, book, track, account, support
│   │   ├── (worker)/             # jobs, schedule, earnings, documents
│   │   ├── admin/                # dashboard, bookings, workers, finance
│   │   ├── api/v1/               # public, auth, customer, worker, admin
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/                   # design system primitives
│   │   └── app/                  # composed product components
│   ├── features/
│   │   ├── auth/
│   │   ├── catalog/
│   │   ├── booking/
│   │   ├── dispatch/
│   │   ├── worker/
│   │   ├── payments/
│   │   ├── notifications/
│   │   ├── admin/
│   │   └── support/
│   ├── lib/
│   │   ├── db.ts                 # Prisma client
│   │   ├── auth/                 # sessions, OTP, guards
│   │   ├── money.ts
│   │   ├── dates.ts
│   │   ├── result.ts
│   │   ├── rate-limit.ts
│   │   ├── storage/              # local + R2 drivers
│   │   ├── sms/                  # Sparrow + console driver
│   │   ├── email/                # Resend + console driver
│   │   ├── push/
│   │   └── env.ts
│   ├── design/tokens.ts          # platform-neutral tokens
│   ├── i18n/                     # en.ts, ne.ts, t()
│   ├── contracts/                # Zod schemas shared with apps
│   └── proxy.ts                  # request id, security headers
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── public/
├── scripts/
│   ├── cron/
│   └── seed-demo.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docs/
├── deploy/
│   ├── nginx/
│   └── ecosystem.config.cjs
├── AGENTS.md
└── package.json
```

**Boundary rule:** `src/features/*` owns domain logic. Route handlers and Server Components call features; features call Prisma. Components never import Prisma.

---

## 4. Domain model

### 4.1 Core tables

| Table | Purpose |
|---|---|
| `users` | One row per person; phone unique; email optional |
| `user_roles` | Role membership: customer, worker, support, verification, admin, superadmin |
| `sessions` | Web cookies and mobile refresh tokens; revocable |
| `otp_codes` | Hashed OTPs, purpose, attempts, expiry |
| `worker_profiles` | Bio, experience, verification state, rating, payouts |
| `worker_documents` | KYC files in R2, review state |
| `worker_services` | Which services a worker can take |
| `worker_availability` | Weekly days and hours |
| `categories` | Six launch categories, commission override |
| `services` | Fixed/starting/hourly/quote services |
| `addresses` | Ward 1–10, landmark, pin, default |
| `bookings` | The job, slot, money, status, completion code |
| `booking_events` | Append-only state transitions |
| `booking_offers` | Dispatch offers, responses, expiry |
| `reviews` | One verified review per completed booking |
| `payments` | Provider references and verification |
| `commission_ledger` | Append-only commission owed per completed booking |
| `settlements` | Payouts and collections against the ledger |
| `notifications` | In-app inbox |
| `push_subscriptions` | Web push endpoints |
| `support_tickets` / `support_messages` | Support threads |
| `settings` | Platform flags, commission defaults, quote threshold |
| `audit_log` | Admin and financial actions |
| `consent_records` | Terms/privacy consent versions |
| `outbox` | SMS/email retries |

### 4.2 Relationship summary

```text
User 1─* Session
User 1─* OtpCode
User 1─1 WorkerProfile 1─* WorkerDocument
WorkerProfile *─* Service (WorkerService)
WorkerProfile 1─* WorkerAvailability
User 1─* Address
User 1─* Booking (customer)
WorkerProfile 1─* Booking (assigned worker)
Booking 1─* BookingEvent
Booking 1─* BookingOffer
Booking 1─1 Review
Booking 1─* Payment
Booking 1─1 CommissionLedger
WorkerProfile 1─* Settlement
User 1─* Notification
User 1─* PushSubscription
```

### 4.3 Prisma schema outline

```prisma
enum Role { CUSTOMER WORKER SUPPORT VERIFICATION ADMIN SUPERADMIN }
enum VerificationState { DRAFT AWAITING_DOCUMENTS UNDER_REVIEW VERIFIED REJECTED SUSPENDED }
enum PricingModel { FIXED STARTING HOURLY INSPECTION_QUOTE CUSTOM_QUOTE }
enum BookingStatus {
  REQUESTED AWAITING_WORKER CONFIRMED EN_ROUTE IN_PROGRESS
  AWAITING_CONFIRMATION COMPLETED CANCELLED DISPUTED NO_SHOW EXPIRED
}
enum PaymentMethod { CASH ESEWA KHALTI }
enum PaymentStatus { UNPAID PENDING_VERIFICATION PAID REFUNDED PARTIALLY_REFUNDED FAILED }
enum OfferStatus { OFFERED ACCEPTED DECLINED EXPIRED }
enum SettlementKind { PAYOUT COLLECTION }

model User {
  id        String   @id @default(uuid())
  phone     String   @unique
  email     String?  @unique
  name      String
  avatarKey String?
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  roles     UserRole[]
  sessions  Session[]
  addresses Address[]
  bookings  Booking[] @relation("CustomerBookings")
  worker    WorkerProfile?
}

model Booking {
  id                 String        @id @default(uuid())
  bookingNo          String        @unique
  customerId         String
  serviceId          String
  workerId           String?
  addressId          String?
  addressText        String
  ward               Int
  city               String        @default("damak")
  slotStart          DateTime
  slotEnd            DateTime
  status             BookingStatus @default(REQUESTED)
  estimatePaisa      Int
  finalPaisa         Int?
  paymentMethod      PaymentMethod @default(CASH)
  paymentStatus      PaymentStatus @default(UNPAID)
  commissionBps      Int           @default(1500)
  completionCodeHash String?
  customerNote       String        @default("")
  cancelReason       String?
  createdAt          DateTime      @default(now())
  updatedAt          DateTime      @updatedAt
  events             BookingEvent[]
  offers             BookingOffer[]
  review             Review?
  payments           Payment[]
  ledger             CommissionLedger?

  @@index([customerId, slotStart])
  @@index([workerId, slotStart])
  @@index([status, slotStart])
}
```

**Money:** all amounts are integer **paisa**. Row amounts use `Int` (max ~Rs 21.4M, enough for a service job). Aggregates and reports use SQL `BIGINT` sums. Never store money as a float or a formatted string.

**IDs:** UUIDs generated by Prisma (`@default(uuid())`). The human booking number `SD-2026-0042` is separate and immutable. If sortable IDs become necessary, switch the generator to UUID v7 in one place.

**Timestamps:** store UTC. Render Asia/Kathmandu (UTC+05:45). Never store local time without an offset.

**Deletion:** financial rows (`bookings`, `payments`, `commission_ledger`, `settlements`, `audit_log`) are never hard-deleted. Use status/void. Users are anonymised, not deleted, when financial history exists.

---

## 5. Booking state machine

### 5.1 States

| State | Meaning | Customer sees | Worker sees |
|---|---|---|---|
| `REQUESTED` | Submitted, not dispatched | “Request sent” | — |
| `AWAITING_WORKER` | Eligible pros being offered | “Finding your pro” | Offer |
| `CONFIRMED` | Worker accepted | “Confirmed” | Job in upcoming |
| `EN_ROUTE` | Worker on the way | “On the way” + call | “En route” |
| `IN_PROGRESS` | Work started | “In progress” | “In progress” |
| `AWAITING_CONFIRMATION` | Worker finished, code pending | Code card | Enter code |
| `COMPLETED` | Code verified, money settled | Receipt + review | Earnings |
| `CANCELLED` | Cancelled by customer/admin | Reason + refund | Removed |
| `DISPUTED` | Customer raised an issue | Support thread | Read-only |
| `NO_SHOW` | Worker or customer did not show | Rebook/refund | Strike |
| `EXPIRED` | No worker found in time | Rebook | — |

### 5.2 Transitions

| From | To | Actor | Guard | Side effect |
|---|---|---|---|---|
| — | `REQUESTED` | Customer | Valid service, slot, ward, address | Booking row, event, audit |
| `REQUESTED` | `AWAITING_WORKER` | System | Dispatch starts | Offers created |
| `AWAITING_WORKER` | `CONFIRMED` | Worker / Admin | Worker accepted or assigned | Worker locked; event; SMS |
| `AWAITING_WORKER` | `EXPIRED` | System | No offer accepted before cutoff | Event; customer SMS |
| `CONFIRMED` | `EN_ROUTE` | Worker | Slot is today | Event; push/SMS |
| `EN_ROUTE` | `IN_PROGRESS` | Worker | Arrived | Event; push |
| `IN_PROGRESS` | `AWAITING_CONFIRMATION` | Worker | Work finished | Code generated; customer SMS |
| `AWAITING_CONFIRMATION` | `COMPLETED` | Worker / Admin | Correct code or audited override | Ledger, receipt, review prompt |
| `CONFIRMED` / `EN_ROUTE` | `NO_SHOW` | Admin | Policy evidence | Refund/credit; strike |
| Any active | `CANCELLED` | Customer / Admin | Policy window | Refund decision; event |
| `COMPLETED` | `DISPUTED` | Customer | Within 48 hours | Support ticket; ledger hold |
| `DISPUTED` | `COMPLETED` | Admin | Resolution | Ledger release; audit |
| `DISPUTED` | `CANCELLED` | Admin | Refund approved | Refund; audit |

### 5.3 Invariants

1. A booking has exactly one assigned worker after `CONFIRMED`.
2. A worker cannot be assigned to two overlapping bookings.
3. `COMPLETED` requires a correct completion code or an admin override with a reason.
4. The commission ledger row is written in the **same transaction** as `COMPLETED`.
5. Every status change appends a `booking_events` row; no updates in place.
6. A booking cannot return to an earlier state except `DISPUTED → COMPLETED` or `DISPUTED → CANCELLED`.
7. Customer phone is not exposed to the worker before `EN_ROUTE`; worker phone is not exposed to the customer before `CONFIRMED`.
8. A cancelled booking cannot be reviewed.
9. The completion code is stored hashed and never returned by the API after creation.
10. Financial totals are derived from the ledger, not from the booking status alone.
11. `commission_ledger.bookingId` and `reviews.bookingId` are unique: one row per booking.

---

## 6. Dispatch

### 6.1 Eligibility

A worker is eligible when all are true:

- `isActive = true`, verification `VERIFIED`.
- Has the service in `worker_services`.
- Available on the slot’s day and time.
- Ward is in the worker’s service area (launch: all Damak wards).
- No overlapping `CONFIRMED` / `EN_ROUTE` / `IN_PROGRESS` booking.
- Under the daily cap (default 4 jobs).
- Not suspended or overdue on commission.

### 6.2 Ranking

Score, highest first:

1. Rating average (bayesian-smoothed; new workers start at 4.5 with low weight).
2. Completed jobs (capped at 100 to prevent runaway).
3. Fairness: time since last assignment.
4. Distance from the ward centroid, if a pin exists.
5. Random tie-breaker.

### 6.3 Offer loop

```text
create offer (15 min)
  → worker accepts → CONFIRMED (transaction + lock)
  → worker declines → next offer
  → timeout → next offer
  → 3 failures → admin queue + customer update
```

- Use `SELECT ... FOR UPDATE` or a conditional `UPDATE ... WHERE status = 'AWAITING_WORKER'` to prevent double assignment.
- Every offer is recorded, including declines and timeouts.
- Admin manual assignment bypasses ranking but still checks eligibility.
- Dispatch is idempotent: re-running the job cannot create a second offer for the same worker/booking.

---

## 7. Authentication and sessions

### 7.1 Phone OTP

- 6 digits, 5-minute expiry, 5 attempts, 60-second resend.
- Stored as a hash (bcrypt or argon2) with phone, purpose, IP, expiry.
- Purpose: `login`, `worker_invite`, `phone_change`.
- Rate limits per phone, per IP and global daily cap.
- SMS provider behind an interface: `SparrowSms` in production, `ConsoleSms` in development.
- Do not reveal whether a phone is registered; always return “If this number is registered, a code was sent.”

### 7.2 Web sessions

- Opaque random token in an httpOnly, Secure, SameSite=Lax cookie.
- Hash stored in `sessions`; 30-day rolling expiry; revoke on logout, ban or phone change.
- CSRF: SameSite plus an origin check on mutations.
- Admin sessions require TOTP MFA and have a shorter idle timeout (8 hours).

### 7.3 Mobile tokens

- `POST /api/v1/auth/otp/verify` returns:
  - `accessToken`: JWT, 15 minutes, `sub`, `sid`, `role`, `iat`, `exp`.
  - `refreshToken`: opaque, 30 days, rotating, hash stored in `sessions`.
- Every mobile request sends `Authorization: Bearer <accessToken>`.
- The access token is verified by signature; the session is checked for revocation on refresh and on sensitive actions.
- Logout revokes the session row and deletes the local refresh token.
- Never store tokens in `localStorage`; use Keychain/Keystore in the future app.

### 7.4 Guards

- `requireUser()` — valid session, active account.
- `requireRole('ADMIN')` — role membership.
- `requirePermission('finance.settle')` — fine-grained permission.
- `requireWorker()` — worker profile and active status.
- `requireAdminMfa()` — MFA verified in the last 8 hours.
- API handlers return `401` for missing auth, `403` for role/permission failure, `404` for resources outside scope.

---

## 8. API

### 8.1 Conventions

- Base path: `/api/v1`.
- JSON only; `Content-Type: application/json`.
- Success: `{ "data": ... }`.
- List: `{ "data": [...], "nextCursor": "..." }`.
- Error: `{ "error": { "code": "SLOT_UNAVAILABLE", "message": "...", "fieldErrors": {...} } }`.
- Idempotency: `Idempotency-Key` required for booking creation and payment initiation.
- Auth: cookie for web, bearer for mobile; both resolve to the same session guard.
- Dates: ISO 8601 UTC.
- Money: integer paisa, field names end in `Paisa`.
- No PII in query strings.

### 8.2 Public

| Method | Path | Purpose |
|---|---|---|
| GET | `/config` | Active city, wards, categories, payment methods |
| GET | `/categories` | Active categories |
| GET | `/services` | Search, filter by category, pagination |
| GET | `/services/[slug]` | Service detail |
| GET | `/reviews?serviceId=` | Published reviews |
| GET | `/health` | App and DB health |

### 8.3 Auth and account

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/otp/request` | Send OTP |
| POST | `/auth/otp/verify` | Verify, create session/tokens |
| POST | `/auth/refresh` | Rotate mobile refresh token |
| POST | `/auth/logout` | Revoke session |
| GET | `/me` | Current user, roles, worker state |
| PATCH | `/me` | Name, email, avatar |
| GET/POST | `/addresses` | List/create |
| PATCH/DELETE | `/addresses/[id]` | Update/delete |
| POST | `/consent` | Terms/privacy version |

### 8.4 Customer

| Method | Path | Purpose |
|---|---|---|
| POST | `/bookings` | Create booking (idempotent) |
| GET | `/bookings` | Own bookings, cursor |
| GET | `/bookings/[id]` | Detail + events |
| POST | `/bookings/[id]/cancel` | Cancel with policy check |
| POST | `/bookings/[id]/review` | Review completed booking |
| GET | `/bookings/[id]/events` | SSE stream |
| POST | `/support/tickets` | Open ticket |
| GET/POST | `/notifications` | Inbox, mark read |
| POST | `/push/subscribe` | Register web push |

### 8.5 Worker

| Method | Path | Purpose |
|---|---|---|
| GET | `/worker/jobs` | Today/upcoming/history |
| POST | `/worker/offers/[id]/accept` | Accept offer |
| POST | `/worker/offers/[id]/decline` | Decline with reason |
| POST | `/worker/jobs/[id]/status` | En route, start, finish |
| POST | `/worker/jobs/[id]/complete` | Completion code |
| GET/PUT | `/worker/availability` | Weekly schedule |
| GET | `/worker/earnings` | Gross, commission, net |
| POST | `/worker/documents` | Presigned upload + metadata |
| GET | `/worker/profile` | Profile and verification state |

### 8.6 Admin

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/dashboard` | Today’s counts |
| GET | `/admin/bookings` | Filter/search |
| POST | `/admin/bookings/[id]/assign` | Manual assign |
| POST | `/admin/bookings/[id]/override-complete` | Audited override |
| GET/POST/PATCH | `/admin/workers` | Invite, list, verify, suspend |
| GET/POST/PATCH | `/admin/catalog` | Categories and services |
| GET | `/admin/finance/ledger` | Commission ledger |
| POST | `/admin/finance/settlements` | FIFO settlement |
| GET | `/admin/audit` | Audit log |
| GET/PATCH | `/admin/settings` | Platform settings |

### 8.7 Payments

| Method | Path | Purpose |
|---|---|---|
| POST | `/payments/initiate` | Create provider payment |
| POST | `/payments/webhook/esewa` | Verify signature |
| POST | `/payments/webhook/khalti` | Verify signature |
| GET | `/payments/[id]` | Status |

**Rule:** a payment is never marked paid by the client. Only a verified server-side webhook or an admin record moves `payment_status` to `PAID`.

---

## 9. Money and commission

- All amounts are integer paisa.
- The booking estimate is stored at creation; the final amount can only change with customer consent (parity) or admin approval, both audited.
- On `COMPLETED`, in one transaction:
  1. Set booking `COMPLETED`.
  2. Write `commission_ledger` (`grossPaisa`, `commissionPaisa`, `isSettled=false`).
  3. Write `booking_events`.
  4. Create receipt notification.
- Commission = `round(grossPaisa * commissionBps / 10000)`.
- Cash bookings: the worker owes the platform; ledger is a receivable.
- Online bookings: the platform receives the gross and owes the worker net; ledger is a payable.
- Settlements are FIFO against unsettled ledger rows. A settlement cannot exceed the open balance.
- Refunds are separate rows and never mutate the original ledger; a refund may create a negative adjustment entry.
- Reports use SQL aggregates, not client sums.

---

## 10. Payments

- Cash is the default; no provider call.
- eSewa/Khalti are optional and feature-flagged.
- The client initiates a payment; the server creates a `payments` row with a unique reference and amount.
- The provider redirects/webhooks back; the server verifies signature, amount, currency and reference.
- Webhooks are idempotent by provider reference.
- A booking can be `COMPLETED` with cash unpaid? No: cash is marked paid by the worker at completion; online must be `PAID` before `COMPLETED`, unless admin override.
- Refunds require an admin permission and an audit note.
- Daily reconciliation compares provider settlements to `payments` rows.

---

## 11. Notifications

```text
domain event
  → notification row (in-app)
  → push if subscribed
  → outbox row for SMS/email
  → cron sender with retry
```

- Types: `booking_requested`, `booking_confirmed`, `worker_assigned`, `en_route`, `completed`, `code_ready`, `review_request`, `support_reply`, `settlement_due`.
- Payload: `{ type, title, body, href, bookingId? }`.
- Web push via VAPID; mobile FCM/APNs later, same payload.
- SMS templates are versioned and short.
- Marketing messages require explicit opt-in; transactional messages do not.
- Outbox retries 3 times with backoff; failures surface in admin.

---

## 12. Files and media

- R2 private bucket; no public objects.
- Uploads use a server-issued presigned PUT with content-type and size constraints.
- Keys: `kyc/{workerId}/{uuid}.{ext}`, `jobs/{bookingId}/{uuid}.{ext}`, `avatars/{userId}/{uuid}.{ext}`.
- Reads use 5-minute signed GET URLs.
- Images are re-encoded and resized on upload where possible (sharp in a route handler or a worker script).
- KYC files are never served from a public URL and never included in logs.
- Local development uses a `LocalStorage` driver under `.data/uploads`; production uses `R2Storage`.

---

## 13. Realtime

- Customer track page: SSE at `/api/v1/bookings/[id]/events`.
- Events: `status`, `worker`, `eta` (optional), `code_ready`.
- Auth checked before the stream opens; the stream closes on completion/cancel.
- Fallback: poll every 15 seconds if SSE fails.
- Worker location is not continuous GPS at launch. Optional last-known pin on “en route” with explicit consent.
- Future apps: SSE is replaced by polling or a push-driven refresh; the API contract does not change.

---

## 14. Caching, search, i18n, flags, jobs

### Caching

- Catalog pages: ISR with 5-minute revalidation, invalidated on admin catalog changes.
- Service detail: ISR + `generateStaticParams` for active services.
- Booking, account, worker, admin: `no-store`.
- Public API: `s-maxage=60, stale-while-revalidate=300` for catalog only.

### Search

- Phase 1: Postgres `ILIKE` across name, category and tags, with `pg_trgm` for fuzzy matching.
- Phase 2 (catalog > 100 services): `tsvector` full-text search.
- No external search service.

### i18n

- `src/i18n/en.ts` is the source of truth; `ne.ts` mirrors it.
- `t('booking.confirm')` on server and client.
- No locale routing at launch; English only. Add `/[locale]` when Nepali ships.
- Fonts include Devanagari from day one so the layout is tested.

### Feature flags

- `settings` table: `quotes`, `rewards`, `assistant`, `online_payments`, `push`.
- Server-side checks only; never trust a client flag.
- Admin can toggle without a deploy.

### Background jobs

| Job | Schedule | Purpose |
|---|---|---|
| `dispatch.expire` | every minute | Expire offers, reassign, escalate |
| `bookings.remind` | every 15 min | Reminder SMS/push before slot |
| `bookings.expire` | every 15 min | Expire unassigned bookings near slot |
| `outbox.send` | every minute | Retry SMS/email |
| `settlements.remind` | daily 09:00 | Commission due reminders |
| `reviews.request` | hourly | Review prompt after completion |
| `backups.dump` | daily 02:00 | Nightly database dump |

Jobs are idempotent and safe to re-run. They run via system cron or PM2 cron, not inside the request path.

---

## 15. Observability

- Request ID on every request, echoed in the response and logs.
- Structured JSON logs: `level`, `requestId`, `route`, `userId?`, `duration`, `status`.
- Never log OTPs, phone numbers, addresses, document keys or payment payloads.
- Sentry for server and client exceptions, with PII scrubbing.
- `/api/health` checks DB connectivity and returns `{ status, version }`.
- Uptime monitor pings the health endpoint every minute.
- PM2 logs rotated; disk and memory alerts at 70%.

---

## 16. Testing

| Layer | Tool | Scope |
|---|---|---|
| Unit | `node:test` | money, state machine, dispatch ranking, OTP rules, date/ward validation |
| Integration | `node:test` + test DB | API handlers, transactions, ledger, permissions |
| E2E | Playwright | OTP login, booking, dispatch, completion, review, admin settlement |
| Contract | Zod schemas | Shared request/response shapes |
| Visual | Screenshots | 390 / 768 / 1440 per milestone |
| Accessibility | axe + manual | Key flows |

Rules:
- Every non-trivial branch has a test.
- Money and state transitions require tests before implementation.
- Integration tests use a disposable Neon branch or local Postgres; never production.
- E2E uses seeded workers and a test phone allowlist with console SMS.
- No merge with failing typecheck, lint or tests.

---

## 17. Mobile app readiness

The web is client one; iOS and Android are client two. These boundaries make that cheap:

1. **API-first core.** Auth, catalog, bookings, status, reviews, notifications and payments all have `/api/v1` contracts. Server Actions are not used for mobile-critical flows.
2. **Shared contracts.** Zod schemas in `src/contracts` define requests and responses; a future app imports or copies them.
3. **Dual auth.** Cookie sessions for web; access/refresh tokens for mobile. The same session table backs both.
4. **Token parity.** `src/design/tokens.ts` is platform-neutral; CSS imports it. A future React Native app imports the same object.
5. **No web-only UI logic.** Business rules live in features, not components.
6. **Push abstraction.** Notification payloads are provider-neutral; web-push now, FCM/APNs later.
7. **Deep links.** Stable URLs for service, booking, track and invite.
8. **Polling fallback.** Mobile can poll the booking endpoint if SSE is unavailable.
9. **No browser-only auth.** No cookie-only assumptions in API guards.
10. **Extraction path.** If the app grows, move `contracts`, `tokens` and pure domain logic into `packages/shared` without rewriting the API.

**Recommendation:** PWA at launch; native apps via **Expo/React Native** after traction, reusing the API and tokens. Do not wrap the web app in a WebView and call it native.

---

## 18. Architecture decision records

| # | Decision | Rationale | Consequence |
|---|---|---|---|
| ADR-01 | One Next.js monolith | Small team, shared types, simple deploy | Discipline needed to keep features separated |
| ADR-02 | Prisma + Neon | Matches Pana, typed schema, managed PITR | Vendor coupling; direct URL for migrations |
| ADR-03 | Phone OTP first | Nepal mobile reality, low friction for workers | SMS cost and delivery risk |
| ADR-04 | API-first core | Future apps, testability, one contract | Slightly more code than Server Actions only |
| ADR-05 | Cash-first, online optional | Local payment behaviour | Commission receivable logic required |
| ADR-06 | Completion code | Customer-controlled proof of completion | Support override path required |
| ADR-07 | R2 private storage | KYC privacy, cheap, off-server | Signed URL logic and bucket policy |
| ADR-08 | SSE + polling | No websocket infrastructure on one VPS | Simpler ops; not instant at scale |
| ADR-09 | Fresh database | No legacy schema debt | Re-invite pros; no historical reporting |
| ADR-10 | Shared VPS, isolated app | Cost efficiency | Resource contention and shared blast radius |
| ADR-11 | Postgres search | Catalog is small | Revisit at 100+ services |
| ADR-12 | Typed dictionary i18n | English-only launch | Add routing when Nepali ships |

---

## 19. Risks

| Risk | Mitigation |
|---|---|
| Double assignment under concurrency | Row locks, conditional updates, integration tests |
| Ledger drift | Append-only ledger, same-transaction completion, reconciliation report |
| OTP SMS failure | Provider abstraction, retries, email fallback, monitoring |
| Shared VPS memory pressure | PM2 cap, 2GB swap, build one app at a time, upgrade |
| Payment webhook replay | Idempotency by provider reference, signature check |
| KYC leak | Private R2, signed URLs, narrow roles, audit |
| API drift for apps | Versioned contracts, Zod schemas, contract tests |
| Timezone bugs | UTC storage, Asia/Kathmandu rendering, tests around midnight |
| Scope creep | Parity list is explicit; apps are post-launch |

---

**Related:** `01-prd.md`, `02-design.md`, `04-infrastructure.md`, `05-security.md`, `09-skills.md`.
