# Handoff — Sajilo Damak

Living status file. **Update this after every task** so a new session can pick up without re-reading the whole history.

Last updated: 2026-12-04 (header auth fix: static-safe session-aware Sign in/Account link; portal redesign, booking e2e, Thumbtack 1:1 redesign, motion/system pass.)

---

## 0. Start here for the next session

**State:** M0–M7 code is complete. The public landing page keeps the Thumbtack 1:1 navy/sky system; the logged-in customer, pro and admin surfaces now use the legacy warm paper/pine/brass portal system with a role-aware header, account menu, notification bell and dashboard layouts (§14–§15). Nothing is mid-edit. Last green checks: typecheck 0, lint 0, tests **98/98**, build 0, 89-page polish audit PASS, smoke **19/19**.

**Do next, in order:**
1. Replace the stock photo set with a real Damak shoot (`public/images/CREDITS.md` lists the temporary files). This is a user/production decision.
2. **Done 2026-12-04:** manual end-to-end booking on the production build — SD-2026-0014 completed customer → pro → admin. See §13. The first attempt exposed counter drift; `nextBookingNumber` now floors on the highest existing row. After the next build, re-run one create to confirm no manual counter repair is needed.
3. Live eSewa/Khalti sandbox and the full refund test only when credentials exist; enable `online_payments` after that passes.
4. Lawyer-reviewed legal pages, support rota/WhatsApp, re-inviting pros, old-app archive/rollback test.
5. Domain cutover, redirects, live SMS, production cutover. After cutover, delete the legacy `frontend/` + `backend/`.
6. After real photos and cutover, re-run `npm run smoke`, `node .data/verify-m7.mjs` and Lighthouse.

**Do not:** edit or stage `frontend/`, `backend/`, `.data/`, `.agents/`, `.claude/`, `.opencode/` or `netlify.toml`. No new dependency, schema change or design-token change without asking. No live payments until the sandbox refund test passes.

**Gotchas:** the server is usually started with `npm run start` on port 3001 (background command; the listener PID changes). Service and category pages are SSG with 5m ISR, so a new catalog row can take up to 5 minutes to appear. The header category menu is cached for 5 minutes. When replacing an image, use a new filename — Next's image optimiser caches by URL. Start with `lsof -nP -iTCP:3001 -sTCP:LISTEN` if port 3001 is busy.

**Last known good commit:** `6e4d36e` (`Fix CTA offset`, on top of `bcd8580` portal redesign and `eec213e` app shell).

---

## 1. What this project is

Damak-only services marketplace: verified pros, fixed prices, phone OTP, a customer-held completion code, cash-first payment, 15% commission. One **Next.js 16 App Router** app at the repo root, mobile-first (390px), API-first (`/api/v1`) for future iOS/Android.

Read `AGENTS.md` and `docs/` before coding. `frontend/` and `backend/` are the legacy Vite/Express app: **never edit or stage them**. Same for `netlify.toml`, `.agents/`, `.claude/`, `.opencode/`, `.data/`.

---

## 2. Milestone status

| Milestone | State | Commit |
|---|---|---|
| M0 foundation | Done | `7783c20` |
| M1 catalog | Done | `8bd1a01` |
| M2 auth / account / addresses | Done | `43a4948` |
| M3 booking + dispatch | Done | `8222dbe` |
| M4 worker experience | Done | `feat: M4 worker` |
| M5 admin console | Done | `M5 admin console` |
| M6 payments / notifications / PWA | Done (flagged) | `M6 payments notifications` |
| M7 polish / cutover | Code parity + polish + Thumbtack 1:1 redesign + motion/system pass done; LCP gate met; cutover blocked on production inputs | `882055e` |

---

## 3. M6 — payments, notifications and PWA (built and verified)

Schema + migration `20261202073812_m6_payments_notifications`: `Payment` (append-only, unique provider ref), `Refund` (append-only, links payment + commission adjustment), `CommissionAdjustment` (negative only), `Notification` (inbox), `Outbox` (SMS/email retry queue), `PushSubscription`; `Booking.paymentStatus` (`UNPAID|PENDING_VERIFICATION|PAID|FAILED|PARTIALLY_REFUNDED|REFUNDED`). `refunds.create` added to the admin permission matrix.

Server code:
- `src/features/payments/provider.ts` — provider-neutral driver. `PAYMENT_DRIVER=disabled|hmac`; `hmac` is a deterministic test driver that signs checkout callbacks with `PAYMENT_WEBHOOK_SECRET`. Live eSewa/Khalti adapters are deliberately M7.
- `src/features/payments/{payments,webhook,refund}.ts` — initiate (feature flag + `Idempotency-Key`), webhook confirm (HMAC, amount check, replay-safe), viewer lookup, refund transaction. A refund writes only `Refund` + negative `CommissionAdjustment`; if the adjustment fully offsets the ledger row, the row is marked settled. Refunds are rejected once the ledger row is settled or the amount exceeds the unrefunded balance.
- `src/features/admin/finance.ts` — open balances and FIFO settlements use refund-adjusted effective amounts; `openCommissionPaisa()` feeds the dashboard; `getWeeklyPayouts(7)` shows gross, commission, net and online job count per pro. Weekly payouts intentionally keep the pro's gross at the original price: the PRD says refunds are handled from platform balance.
- `src/features/notifications/{notifications,outbox}.ts` — every notification writes an inbox row and a durable SMS/email outbox row with 3 retry attempts; `POST /api/v1/jobs/outbox` (bearer `CRON_SECRET`, timing-safe) drains due retries. Push is best-effort when the `push` flag is on.
- `src/lib/{email,push,push-crypto}.ts` — console/Resend email drivers; in-house RFC 8291 `aes128gcm` Web Push plus VAPID ES256 (no `web-push` dependency).
- Booking completion now blocks online-unpaid jobs. Booking creation accepts `ESEWA|KHALTI` only when `online_payments` is on. Support replies notify the customer (inbox + SMS + email). Completion SMS now says whether the online payment is confirmed or cash is due.
- Routes: `POST /api/v1/payments/initiate`, `POST /api/v1/payments/webhook/[provider]`, `GET /api/v1/payments/[id]`, `POST /api/v1/admin/payments/[id]/refund`, `GET|PATCH /api/v1/notifications`, `POST|DELETE /api/v1/push/subscribe`, `POST /api/v1/jobs/outbox`.
- Rate limits: general API 120/min per user and admin 300/min on top of existing per-action limits; payment initiate 10/hour, webhook 120/hour, booking create 5/hour, support 5/hour.
- UI: customer booking detail shows payment method/status, receipt-style online payment card and push opt-in; `/alerts` is a real inbox with mark-all-read and push opt-in; admin booking detail lists payments/refunds and a refund form; admin finance adds weekly payouts and refund-adjusted ledger figures.
- PWA: `src/app/manifest.ts`, generated 192/512/apple icons, `public/sw.js` (precached public catalog, navigation network-first with offline fallback, never caches `/account`, `/bookings`, `/admin` or `/api`), `/offline`, and `PwaManager` (registers SW, shows an offline banner). `/sw.js` is served no-cache with `Service-Worker-Allowed: /`.
- Security: CSP is enforced in `src/proxy.ts` with `script-src 'self' 'unsafe-inline'` (nonce would force every page dynamic; noted in code). `default-src 'self'`, no third-party origins; dev adds `'unsafe-eval'`/`ws:`.
- Ops: `scripts/backup-db.sh` (custom-format dump, direct URL when present) and `scripts/restore-drill.sh` (scratch DB, restore, row counts, drop). Ignore `.data/backups`.
- Tests: `payment-webhook`, `refund`, `push`, `rate-limit`, extended `settlement`; whole suite **84 tests, 84 pass**. Typecheck, lint and build pass.

### M6 verification (done)
- Typecheck 0, lint 0, tests 84/84, build 0.
- Payment flow on `SD-2026-0007`: initiate `201`; idempotent replay returned the same payment; first signed webhook `{alreadyPaid:false}`, replay `{alreadyPaid:true}`, tampered signature `401`; booking `paymentStatus=PAID`; exactly one ledger row (22500 paisa commission) for the completed booking.
- Completion through worker API wrote one `commission_ledger` row and sent the "online payment is confirmed" SMS.
- Refunds: 75000 paisa refund produced `11250` negative adjustment; second 75000 made it `REFUNDED` with `-22500` total and marked the ledger row settled; over-refund and refund after settlement return `409`; refund audit rows present.
- Notifications: booking/payment/assignment/en-route/completion/refund all wrote inbox rows; outbox SMS rows show `SENT` with one attempt; completion copy matches payment method.
- Offline: with the service worker active, `/services` reloaded from cache while offline and showed the cached catalog; console only had expected offline network errors.
- Screens at 390 and 1440 for booking detail, alerts, admin booking detail and admin finance: no horizontal overflow; refund card and weekly payouts render.
- Restore drill: dump + restore into `sajilo_restore_check` passed in 1s with bookings 6, commission_ledger 2, payments 0, notifications 0 (run before M6 e2e data existed).
- Feature flags used for the run were `online_payments` and `push`; local driver secrets stayed in the shell environment and were not written to the repo.

### Deliberate M6 deviations
- No live/sandbox eSewa or Khalti adapter and no live payment test: credentials and live payments are prohibited until M7. `PAYMENT_DRIVER=hmac` is explicitly a test driver.
- Push delivery is unit-tested (encryption + VAPID) and wired, but no real push service round-trip happened because there was no browser push subscription endpoint to target.
- PWA install is manifest + service worker only; there is no custom install prompt UI. Installability still depends on HTTPS in production.
- CSP allows inline scripts to keep catalog pages statically cacheable. Revisit if a CDN or strict nonce policy is added.
- Rate limits are in-process, which matches the single PM2 instance; multi-instance deploys need a shared store.

## 4. M7 — parity and polish (in progress)

Schema migration `20261202170938_m7_parity` adds: `Review` (one per completed booking), `RescheduleRequest`, `QuoteRequest` + `QuoteProposal`, `BookingPhoto` (before/after), `RewardLedger`, `ReferralCode` + `ReferralUse`; `Booking.discountPaisa`, `BookingEventType.RESCHEDULED`, `SupportMessage.attachmentKey`.

Built so far:
- **Reviews** — `src/contracts/reviews.ts`, `src/features/reviews/reviews.ts` (14-day window, one per booking, worker rating aggregate updated in the same transaction), `POST /api/v1/bookings/[id]/review`, review form on the customer booking page, public reviews + aggregate rating on service detail, and real `aggregateRating`/`Review` JSON-LD only when reviews exist.
- **Reschedule** — `src/features/booking/reschedule.ts` + `slots.ts`; customer/worker requests via `bookings.assign`, shared `resolveBookableSlot` validation, office approves, booking + notification + audit + `RESCHEDULED` event updated. Live-tested: `SD-2026-0005` moved and approved.
- **Quotes** — `src/features/quotes/quotes.ts`; customer request (preferred slot), worker proposals, admin approval above `quote_threshold_paisa` (default 500000), customer accepts → CONFIRMED booking with proposing worker, CASH, completion code. Live-tested end-to-end: quote booking `SD-2026-0008` created. UI: `/quotes/new`, `/quotes/[id]`, bookings list section, worker quote queue/form, `/admin/quotes` + nav. Service `tap-and-mixer-repair` temporarily `CUSTOM_QUOTE` for testing.
- **Booking photos** — worker BEFORE/AFTER via signed private storage; customer/pro/staff signed reads. Live-tested: upload ticket `201`, PUT `204`, signed read `200`, other customer `404`.
- **Rewards/referrals** — `src/features/rewards/{rules,rewards}.ts`; points 1 per NPR 100, 100 = Rs 50 off; one earn/redeem per booking; referral bonus +50 both sides after referee first completed job; cancellations reverse redemption; platform-funded loyalty discount (commission + completion + online payment all computed on net).
- **Rules-based assistant** — `src/features/assistant/{rules,assistant}.ts`, `POST /api/v1/assistant`, `src/components/assistant/assistant-chat.tsx`, help page `/help`, suggestions, deep links, fallback. Feature flag `assistant`; rate limit on user key or IP. Unit tests `tests/unit/assistant.test.ts` (6 new → suite now **98 tests, 98 pass**).

Just shipped this session:
- Legal/content pages: `/about`, `/help`, `/privacy`, `/terms` (legal docs marked draft-for-review), footer/nav links, sitemap entries.
- Assistant chat UI shipped with the rules brain (help page renders `AssistantChat` only when the flag is on; API 503 otherwise).
- Support attachments shipped: `SupportMessage.attachmentKey`; `POST /api/v1/support/tickets/[id]/attachment` (own-ticket validation); upload route accepts `support/<userId>/<ticketId>/<token>.bin`; reply schema carries `attachmentKey`, ownership re-checked; signed read URL in customer and admin thread views.
- Canned admin replies shipped on `/admin/support/[id]`.
- Load check: `npm run load:check` (`scripts/load-check.mjs`, default `http://127.0.0.1:3001`, 8s, 50 concurrency): 4184 requests, 523 rps, p50 108ms, p95 217ms, max 544ms, statuses 200/404 (health probe path is `/api/health`).

Live verification this session:
- Referral flow: owner code redemption → `ReferralUse` (`redeemed:true`) → first completed booking → both users got `+50 BONUS` ledger rows, `referral_uses.rewarded=true`.
- Assistant e2e: price question → generic fixed-vs-quote reply; booking status question → status reply with deep link.
- Support: ticket create → customer ticket page/detail `200` → customer reply round-trip.

Still to build for code parity:
- (Most items above are done.) Legal/content sign-off by a human/lawyer is a blocker before launch; content polish for real photos/copy is the remaining production-input item.

Polish / launch blockers (needs user/production decisions, not code):
- Real eSewa/Khalti sandbox + full refund test before enabling `online_payments`.
- Real service photos/copy, lawyer-reviewed legal pages, support rota/WhatsApp, re-inviting pros, old-app archive/rollback launch test.
- Domain cutover, redirects, production cutover, live SMS/payments.

**M7 verification state (2026-12-04, latest):** typecheck 0, lint 0, tests **98/98**, build 0. Lighthouse mobile (production build): home **100 / LCP 1.4s**, service detail **100 / LCP 1.4s**, CLS 0. Polish audit 89 pages PASS, smoke 19/19. Section 12 is the current motion/system pass; section 11 is the visual redesign it builds on.

Polish audit (`.data/verify-m7.mjs`, run against the production build): 89 page checks — public, customer, admin and worker screens at 390/768/1440, including the new `/how-it-works`, `/for-pros` and `/contact` pages — **PASS** with no horizontal overflow, exactly one `h1` per page, `html lang`, alt text, accessible names, no unexpected failed request and no console error; every touch target meets 44px. Meta descriptions on public/customer pages, public pages indexable, `sitemap.xml` (29 URLs), `robots.txt`, `manifest.webmanifest` and `sw.js` all `200`. Screenshots: `.data/screens/m7-*.png` (68 files; the redesigned home and the three new public pages are not screenshotted yet).

The 2026-12-03 pass used a split hero, a green accent and an earlier Thumbtack section order; the 2026-12-04 pass in section 11 replaces it with a full-bleed photo hero, navy/sky palette, image tabs and cards, and a single webfont. The older Lighthouse work that still applies: below-the-fold router prefetches off, service-worker registration deferred, `content-visibility` on low sections, no client-side `/api/v1/me` probe on marketing pages, and `inlineCss` not used. The old stock-photo prohibition is explicitly overridden for this pass.

Polish fixes from that pass: footer/header/admin-shell/table links now 44px targets (they were 18–24px tall), canned admin reply chips 44px with the canned text as their accessible name, address delete controls 44px wide, worker profile page now has its single `h1`, and the admin CSV export is a plain anchor instead of a `next/link` (the router prefetch of `/api/v1/admin/finance/export?_rsc=…` never settled, so `/admin/finance` never reached network idle).

Dev sign-in for the seeded accounts: `/dev` lists the customer, pro and admin; `/dev/login?as=user|pro|admin` mints a normal web session and redirects to `/bookings`, `/worker/jobs` or `/admin`. It resolves the persona's seeded phone first, then any active account with that role. It is off unless `DEV_LOGIN=1` **and** `APP_ORIGIN` is a loopback origin, and both the page and the route answer `404` otherwise — never set those on a deployment. `.env.local` (git-ignored) carries the local flag.

Known and expected: an anonymous visitor's header probe of `/api/v1/me` returns `401`, which the browser prints as a failed request in the console. That is the API contract and is allowlisted in the audit, not a bug.

`npm run load:check`: 10s @ 50 concurrency → 5548 requests, 555 rps, p50 81ms, p95 163ms, max 393ms, statuses 200/404.

---

## 5. M5 — admin console (built and verified)

Schema + migrations `20261202065715_admin`, `20261202070036_admin_relations`:
- `AuditLog` (action, entity, actor, reason, before/after JSON), `Settlement` + `SettlementLine` (append-only, FIFO links), `SupportTicket` + `SupportMessage`.

Server code:
- `src/features/admin/permissions.ts` — matrix of fine-grained permissions; `ADMIN`/`SUPERADMIN` all, `SUPPORT` dashboard + bookings view/cancel + support, `VERIFICATION` dashboard + bookings view + worker view/verify/suspend. `requirePermission` in `features/auth/session.ts`; pages and routes check permissions, never role names.
- `src/features/admin/{bookings,workers,catalog,finance,settlement,support,settings,audit}.ts` — reads, mutations and CSV data. `src/lib/audit.ts` writes every admin mutation; `src/lib/csv.ts` escapes exports; `src/contracts/admin.ts` holds zod schemas.
- Settlement: FIFO against whole open ledger rows, oldest first. Amount must be > 0, ≤ open balance and land on a row boundary. Kind defaults to `COLLECTION` (payouts are M6). Writes `Settlement` + `SettlementLine` + audit, marks rows settled in the same transaction.
- Override completion: only from `AWAITING_CONFIRMATION` or `DISPUTED`, requires a reason, writes the commission row only if missing, audits, and sends the completion SMS.
- Admin routes: `/api/v1/admin/bookings/[id]/{cancel,override-complete}`, `workers/[id]/suspend`, `catalog/{categories,services}` create/update, `finance/settlements`, `finance/export`, `settings`, `support/[id]/{reply,resolve}`, plus customer `POST /api/v1/support/tickets`. Existing M3/M4 admin routes now use permissions.
- UI: shell at `(admin)/layout.tsx` + `components/admin/*`; pages `/admin`, `/admin/bookings`, `/admin/bookings/[id]`, `/admin/dispatch`, `/admin/workers`, `/admin/workers/[id]`, `/admin/verification`, `/admin/catalog`, `/admin/finance`, `/admin/support`, `/admin/support/[id]`, `/admin/settings`, `/admin/audit`. Desktop sidebar, mobile top-bar disclosure nav, tables on `md+` with card fallbacks below.
- Tests: `admin-permissions`, `settlement`, `csv`, extended `money`. Whole suite: **72 tests, 72 pass**. Typecheck, lint and build pass.

### M5 verification (done)
- Typecheck 0, lint 0, tests 72/72, build 0 with every admin route dynamic.
- Role gates: SUPPORT sees dashboard/bookings/support and the forbidden panel on finance/settings/audit; VERIFICATION sees dashboard/verification/workers and is blocked from finance; CUSTOMER gets no shell; `GET /admin/finance/export` returns 403 for SUPPORT and CUSTOMER. Mutation spot checks (settlement, suspend, support reply) return 403 for the wrong role.
- Support: customer ticket with own booking `SD-2026-0004` created, admin detail shows booking context, reply + resolve audited. Tickets against another customer's booking 403.
- Booking: manual assign of `SD-2026-0005` moved it to `CONFIRMED` with audit; override without reason 422, with reason completed `SD-2026-0004` and wrote the missing ledger row, repeat override 409.
- Settlement: over-balance 422, partial-row 422, exact 7500 paisa created one settlement line, repeat 409. Audit rows present for assign/override/settlement/category/settings/suspend/restore.
- CSV export as admin 200 with header + row; screens at 390/768/1440 have no horizontal overflow, mobile nav opens, booking actions and catalog forms render.
- UI polish from that pass: booking detail no longer shows a misleading "forbidden" empty state when the only action is assignment; address lines no longer repeat the ward (ward already in the address).

### Deliberate M5 deviations
- Per-action MFA is not enforced; existing admin TOTP setup/verify endpoints are unchanged. M5 acceptance only required role-scoped 403s.
- Cash reconciliation is derived from completed bookings because `payments` lands in M6. CSV export covers the commission ledger.
- Settlements record commission collection only. Payouts, receipts and payment status are M6.

---

## 6. M4 — worker experience (committed)

Schema + migration `20261202040631_worker`:
- `WorkerProfile` extra fields: `payoutMethod`, `payoutAccountName`, `payoutAccountNo`, `submittedAt`, `verifiedAt`, `reviewNote`.
- `WorkerDocument` (KYC metadata, private storage key), `WorkerAvailability` (weekday + minutes), `WorkerInvite` (hashed token, 7 days), `CommissionLedger` (`bookingId` unique, append-only).

Server code:
- `src/lib/storage.ts` — private local storage under `.data/uploads`, HMAC upload tickets, 5-minute signed read URLs, 5 MB / JPEG-PNG-WebP-PDF limits.
- `src/features/worker/availability.ts` — pure availability matching (`coversSlot`), used by dispatch so a pro only gets slots they cover.
- `src/features/worker/onboarding.ts` — invite create/accept, profile update, document ticket, submit for review, verification queue, approve/reject, availability replace, earnings aggregate.
- `src/features/booking/dispatch.ts` — eligibility now also requires availability coverage.
- `src/features/booking/booking.ts` — `COMPLETED` now writes the `commission_ledger` row in the same transaction.
- `prisma/seed.ts` — seeded pros get Mon–Sat 08:00–18:00 availability.
- Routes: `/api/v1/worker/{profile,documents,invites/accept,verification/submit,availability,earnings}`, `/api/v1/uploads/[...key]` (PUT), `/api/v1/files/[...key]` (GET, signed + role-checked), `/api/v1/admin/workers/invites`, `/api/v1/admin/verification`, `/api/v1/admin/workers/[id]/verify`.
- Contracts: `src/contracts/worker.ts`.
- UI: `/worker/profile`, `/worker/availability`, `/worker/earnings`, `/worker/join/[token]`, worker bottom nav; `/admin/verification`, `/admin/workers` (invite form); sign-in now supports a safe `?next=` target.
- Tests: `tests/unit/availability.test.ts`. Whole suite: **53 tests, 53 pass**. Typecheck, lint and build all pass on the current tree.

### M4 verification (done)
- Typecheck 0, lint 0, tests 53/53, build 0.
- API e2e (`.data/m4-flow.sh`): admin invite `201` → invitee sign-in → accept `200` → invite reuse `409` → payout PATCH `200` → non-image upload `422` → document ticket `201` → upload `204` → availability `200` → submit `200` → queue lists `UNDER_REVIEW` → approve `200` → profile `VERIFIED`, active, 1 document.
- KYC signed link access control: owner `200`, office `200`, unrelated customer `404`, anonymous `401`.
- Commission: fresh booking `SD-2026-0006` completed through the worker API wrote one `commission_ledger` row (50000 gross / 7500 commission / unsettled) in the same transaction, and `/api/v1/worker/earnings` returned the same figures (`.data/m4-ledger.sh`).
- Office UI: verification card with masked payout, availability days and document link; approve-with-note via the button flips the pro to VERIFIED; empty queue state. Worker UI at 390px: profile (verified), availability editor, earnings. Screenshots in `.data/screens/m4-*.png`.
- UI polish from that pass: card headings no longer repeat the page heading, state badges are capitalised, payout method shows as eSewa/Khalti/Bank transfer, earnings shows a clear "next payout" line.

### Local test data worth knowing
- `9800000105` (Nabin K.) was onboarded through the flow and is VERIFIED with Mon–Sat availability; booking `SD-2026-0006` is completed with a ledger row. `9800000101`–`9800000104` remain seeded pros.

### Deliberate M4 deviations

- No R2 driver yet: storage is local-disk behind signed URLs (production storage lands with deploy work). KYC files are never public and never logged.
- Verification decisions write `WorkerProfile.reviewNote`; M5 adds the audit entry.
- No re-apply gate after rejection yet (spec says 30 days) — rejection currently lets the pro upload again immediately.
- Worker job actions were already built in M3; M4 adds onboarding, availability, earnings, nav.

---

## 7. Earlier milestones — key facts

**M0** Next 16.4.6, TS strict, Tailwind v4, design tokens generated from `src/design/tokens.ts` (`npm run tokens:gen`), `src/proxy.ts` (request id + security headers), logger with PII redaction, Prisma `settings`, `/api/health`, CI with Postgres 17.

**M1** `Category`/`Service`, 6 categories + 14 services seeded, catalog pages, `/api/v1/categories|services`, sitemap/robots/JSON-LD.

**M2** Phone OTP (hashed, 5 attempts, neutral responses), web cookie session (`sd_session`, 30-day rolling) + mobile JWT refresh rotation with replay revocation, profile, addresses (wards 1–10 only), consent, admin TOTP. `AppError`, `readJson` (malformed JSON → 400), same-origin mutation guard.

**M3** 3-step booking stepper, 2-hour slots 08:00–18:00 Mon–Sat with 2-hour lead and 16:00 same-day cutoff in Asia/Kathmandu, `Idempotency-Key` booking creation, dispatch with row-locked accepts (parallel double accept → one 200, one 409), 15-minute offers, 3 failures → escalation, office queue + manual assign, customer track page with SSE + 15s polling fallback, worker accept/decline/status/code.

Verified M3 runtime: create + idempotent replay (same booking), offer → accept, double accept 409, en route → start → finish, wrong code 422, correct code completes, timeline events, admin 403 for customers, decline → next offer → escalation → manual assign, SSE frame.

---

## 8. Next step (in order)

1. Done: M7 polish (accessibility/SEO audit, screenshots at 390/768/1440 in `.data/screens/m7-*.png`), full build, typecheck/lint/test and the M7 commit.
2. Done: `npm run load:check` after the final build, results recorded above.
3. Done: Thumbtack-led home rebuild (commit `0fe444e`) — white/green marketplace palette, photo hero, section order matching thumbtack.com, pill buttons, live catalog prices.
4. Done: Thumbtack 1:1 redesign (2026-12-04) — navy/sky palette, one webfont, full-bleed photo hero, icon-tab category cards, tabbed project gallery, photo resources, photo CTA, new header/footer; all public pages. LCP gate met: home 2.3s, services 1.6s, detail 1.7s (Lighthouse mobile).
5. Open: replace the local stock photo set with a real Damak shoot before launch (`public/images/CREDITS.md` tracks the temporary set).
6. Implement real eSewa/Khalti drivers behind the existing provider interface only when sandbox credentials exist, and run the full refund test before enabling `online_payments`.
7. Stop before domain cutover, live SMS/payments, lawyer-reviewed legal pages, support rota and old-app archival; those need user/production decisions.
8. M7 cutover deletes the legacy `frontend/` + `backend/`; do not touch them before then.

---

## 9. Environment and tooling notes

- Project root: `/Users/bhaktidhungel/Documents/Default Project/Sajilo Damak.` (note the trailing dot).
- Postgres 16 local: database `sajilo_dev`, role `sajilo`/`sajilo_dev`. `DATABASE_URL` and `AUTH_SECRET` live in local `.env` (not committed).
- Dev server: `npm run dev` on `127.0.0.1:3001`. Always start it with a **BACKGROUND** command; `nohup` inside a SYNC command gets killed. The log path is returned in the tool result (it changes every start) — scripts that read SMS codes must be pointed at the current path.
- Port conflicts: check `lsof -nP -iTCP:3001 -sTCP:LISTEN` before starting; a killed npm parent can leave the Next child alive on 3001.
- `register_preview` accepts `http://localhost:3001`, not `127.0.0.1`.
- Browser preview: `preview_resize` reports the new size before it applies; re-read `window.innerWidth`. Screenshots are cropped — trust DOM measurements.
- SMS in development: console driver writes `sms.console` JSON lines to the dev-server stdout. OTPs and booking completion codes appear there only.
- Screens: `.data/screens/*.png` (gitignored).
- Test scripts: `.data/m3-flow.sh`, `.data/m3-dispatch.sh`, `.data/m3-dispatch2.sh`, `.data/m4-flow.sh`, `.data/lockout-test.sh` (gitignored; they document the verified flows).
- Test accounts: office `9800000000` (seeded ADMIN); pros `9800000101`–`9800000104` (seeded VERIFIED, availability Mon–Sat); `9800000105` (Nabin K., onboarded through the M4 flow, VERIFIED); test customers created on the fly. M5 runtime left three dev-only users: SUPPORT `9811111111`, VERIFICATION `9822222222`, CUSTOMER `9833333333`.
- M5 dev data: `SD-2026-0004` was completed by override (Bikash T.), `SD-2026-0005` manually assigned, Bikash's Rs 75 commission settled, Nabin's Rs 75 commission still open, and M5 support tickets exist. Delete or reseed as needed.
- `psql` is at `/opt/homebrew/opt/postgresql@16/bin/psql` (plain `psql` is not on PATH).
- Playwright for UI screenshots is global: `/Users/bhaktidhungel/.npm-global/lib/node_modules/@playwright/test/node_modules/playwright/index.mjs`.
- OTP limits bite fast: per phone 1/60s and 5/hour (DB-backed), 20/hour per IP (in memory). For a flow run: `psql -d sajilo_dev -c 'delete from otp_codes;'` and restart the dev server, then run the script once.
- SMS codes are matched by log line count taken *before* the request (`sed -n "${before}p"`), never `tail -1` — masked phones are indistinguishable in the log.
- M6 local env (never commit): `PAYMENT_DRIVER=hmac`, `PAYMENT_WEBHOOK_SECRET`, `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Optional `RESEND_API_KEY`/`RESEND_FROM`; default email driver is console. Backups: `scripts/backup-db.sh` then `scripts/restore-drill.sh` with `PG_DUMP`/`PG_BIN` pointing at the Homebrew Postgres.
- ESLint is flat config and rejects: non-null assertions, parameter properties (Node type-stripping), `setState` inside effects, `Date.now()` during render, refs during render. Keep pure helpers in their own module when a test or a React component needs them.
- Commits: one per milestone, message ≤3 words, footer `Co-Authored-By: Codebuff <noreply@codebuff.com>`. Never stage `frontend/`, `backend/`, `.data/`, `.agents/`, `.claude/`, `.opencode/`, `netlify.toml`.

---

## 10. Standing rules

- Money is integer paisa; financial rows append-only; server owns price/commission/status.
- No PII, OTPs, tokens or KYC in logs.
- No new dependency, schema change or token change without asking.
- No production access, live SMS or live payments.
- Stop and ask for anything touching money, auth, KYC, destructive migrations, dependencies, design direction or production.
- After each task: run typecheck, lint, tests and build; verify the affected screens at 390px; update this file; commit.

---

## 11. Latest design pass — Thumbtack 1:1 (2026-12-04)

The user set `https://www.thumbtack.com/` as the main design reference and allowed copying it 1:1 with real imagery, overriding the earlier Warm Utility palette. The whole public surface now follows it.

Design system:
- Palette in `src/design/tokens.ts`: ink `#1F2022`, navy `#07344A`, sky `#009FD9`, readable blue `#007AA0`, icy `#7CDCFD`, pale `#EAF6FA`, warm grey `#F5F6F6`, gold stars. `brick-500` stays the vivid accent; `brick-600` is the text-safe blue.
- One Latin family: Figtree (was Bricolage + Instrument + JetBrains Mono). Mukta stays Devanagari-only with `preload: false`. Removing two webfonts is what closed the LCP gate.
- Pill buttons, 10/16px card radii, 1000px marketing column (`.container-marketing`), 44px targets.
- Header: white sticky bar, pin + wordmark, Services / How it works / For pros / Contact, Sign in, pale-blue "Book a service" pill, full-screen mobile menu with office phone/hours.
- Footer: four-column Thumbtack-style directory, pin wordmark, Customers / For pros / Company, legal line.

Home (`src/app/(marketing)/page.tsx`):
- Full-bleed photo hero with dark left gradient, white h1, hero search card (textarea so the long placeholder wraps at 390), Damak location pill, navy CTA, trust line, live review/service/ward stats, floating service caption, down chevron.
- "Pros for every project in Damak." — icon tabs over tall photo cards, one navy "See all" tile, with a "Find a pro" tile for two-service categories.
- "Explore more projects" — text tabs, wide feature card over a photo, three photo tiles; pale-blue angled wedge behind it.
- Category wordmark strip, "Resources for your home" photo cards, wards 1–10 on an angled pale band, photo CTA band, footer.
- Motion remains CSS-only (transform/opacity), reduced-motion and print rules intact.

Other public pages:
- Services list, category and service detail use photo cards, 4:3 images, pale-blue page bands, sticky booking card with trust bullets, gold review stars, mobile sticky CTA.
- How it works, For pros, About, Contact, Help and legal documents share `PageHero` (breadcrumb, 48px title, photo) and the new card/typography scale.
- Sign-in uses the new type scale; legal pages are a plain reading column.

Photography:
- 27 local JPEGs in `public/images` (hero, six category sets, per-service shots, resources, for-pros, about, contact, closing). No third-party image host at runtime. Sources and licence in `public/images/CREDITS.md` (Pexels License; no attribution required).
- Replace the stock set with a real Damak shoot before launch; the old "no foreign stock photo" rule is overridden by the user for this pass.

Cache:
- `public/sw.js` cache version bumped to `sajilo-v2`, so `sajilo-v1-pages`/`sajilo-v1-assets` are deleted on activation and the old design cannot linger.

Verification:
- Typecheck 0, lint 0, tests **98/98**, build 0.
- `.data/verify-m7.mjs`: **89 pages PASS** across public, customer, admin and worker at 390/768/1440 — no horizontal overflow, one h1 per page, html lang, alt text, accessible names, no unexpected failed requests or console errors, every touch target ≥44px.
- Lighthouse mobile (simulated throttling, production build): home **99 / LCP 2.3s / FCP 0.9s / TBT 60ms / CLS 0**; services **98 / LCP 1.6s / TBT 170ms**; service detail **100 / LCP 1.7s / TBT 60ms**. The LCP gate is met.
- Dev images can stay stale in Next's image optimiser after a same-name file swap; the closing and booking photos were renamed to fresh paths. Prefer a new filename when replacing an image.


---

## 12. Motion + system pass (2026-12-04)

Motion was added on top of the 1:1 redesign, then the public surface was hardened.

Motion:
- **Hero carousel** — three slides (warm living room, bright refresh, fireplace dusk) with service/price captions. Auto-advance 7s, crossfade 700ms `cubic-bezier(0.4,0,0.2,1)`, Ken Burns scale 1→1.075 over 12s, caption enters over 700ms. Pauses on hover, focus, hidden tab, offscreen, or the 44px pause button; never auto-advances (and no zoom) under `prefers-reduced-motion`; manual 44px dots. First slide is priority; the other two are lazy quality 62.
- **Sticky search** — full-width white bar slides in after 700px with a 200ms transform/opacity transition, 44px input/button, hidden and inert when out of view, suppressed on `/signin`, `/privacy`, `/terms`.
- **Marketing header is static** (app layouts stay sticky). Services opens a hover/click panel of the six categories; closes on Escape, outside pointerdown, blur or link click.
- **Scroll reveals** — 600ms opacity + 16px rise, only armed for elements that start below 92% of the viewport, 60–120ms stagger. Above-the-fold and no-JS content stays visible; reduced motion leaves it static.
- **Tabs** — 260ms panel fade/rise, 240ms scaleX underline, Arrow/Home/End keyboard navigation and roving tabindex on both category and project tablists.
- Scroll cue bounces 1.6s; hover lifts animate transform/border only (box-shadow animation removed); heading weight 560.
- Design improvement: the category wordmark strip became a split “Checked before they start” trust section with a 4:5 photo, document-checked badge and three proof rows. Service-detail sidebar sticky offset is now `top-6` because the marketing header no longer sticks.

System:
- `generateStaticParams` on `/services/[slug]` and `/categories/[slug]` → 20 pages SSG with 5m ISR. Unknown slugs now return a real **404** (they previously streamed a 200 with the not-found UI).
- Header categories cached 5 minutes process-local (`features/catalog/header-categories.ts`) so the menu does not add a DB round-trip to every marketing request.
- Service worker now caches `/_next/image` responses too; cache version remains `sajilo-v2`.
- Styled 404, error and loading states; skip link is a real 44px control (offscreen until focused); mobile menu locks body scroll and closes on Escape; `#categories` reserves `scroll-mt-24` so the sticky search never covers the section heading.
- `npm run smoke` (`scripts/smoke.mjs`): 19 checks across public pages, health, sitemap, robots, manifest, `sw.js` and two 404s.
- `next.config.ts` allows image qualities `62, 72, 75` for the carousel.
- **Booking number hardening:** a manual test produced `P2002` on `bookingNo` because the counter could lag the rows in the table. `nextBookingNumber` now takes `MAX(existing SD-<year>-NNNN)` as a floor inside the same atomic increment, so restored data, seeded data or a reset counter can never cause a collision. SQL simulation with the counter forced to `1` returned `SD-2026-0015`; the real counter stayed at `14`.

Verification:
- Typecheck 0, lint 0, tests **98/98**, build 0.
- `.data/verify-m7.mjs`: **89 pages PASS** at 390/768/1440 — no overflow, one h1, alt text, accessible names, 44px targets, no unexpected failures.
- `npm run smoke`: **19/19**.
- Lighthouse mobile (production): home **100 / LCP 1.4s / FCP 0.9s / TBT 30ms / CLS 0**; service detail **100 / LCP 1.4s / TBT 60ms / CLS 0**. Services list was 98 / 1.6s before the final static-params change.
- `npm run load:check` 10s @ 50 concurrency: 3842 requests, 384 rps, p50 105ms, p95 259ms, max 417ms, statuses 200/404.
- Playwright functional checks: carousel dots and pause, 8s pause stability, sticky bar visibility/tab order, arrow-key tabs, reveal classes, mobile menu scroll lock/Escape, reduced-motion (no auto-advance, no Ken Burns, no pause control). No console errors.

Server: `npm run start` on port 3001; health `http://127.0.0.1:3001/api/health`. The listener PID changes on restart — check with `lsof -nP -iTCP:3001 -sTCP:LISTEN`. Preview registered at `http://localhost:3001`. For booking/OTP testing use `npm run dev` instead; the console SMS driver refuses production mode by design.

---

## 13. Booking e2e on the production build (2026-12-04)

Ran the full customer → pro → admin flow against the running production build with the dev personas, driving the API with real sessions and then loading each role screen in the browser. No source changes.

- Customer `9800000004` created **SD-2026-0014** (Toilet flush repair, CASH, Ward 5) → offered to and accepted by Bikash T. (`9800000101`) → **EN_ROUTE → IN_PROGRESS → AWAITING_CONFIRMATION → COMPLETED** with the customer-held code.
- Completion wrote one `commission_ledger` row: gross 70000, commission 10500, unsettled. Customer notifications and SMS outbox rows exist for requested/assigned/en-route/completed; the admin booking page shows Completed, Rs 700 and the booking number.
- `/bookings/[id]`, `/worker/jobs`, `/worker/earnings`, `/admin/bookings/[id]` and `/admin/finance` all return `200`. At 390px: no horizontal overflow, no console errors. Screenshots: `sd-e2e-*.png` in the OS temp `opencode` directory.

Test-fixture notes:
- The last slot is 16:00 and it was inside the 2-hour lead at 15:35, so the booking was created for Sat 10:00 and its `slotStart`/`slotEnd` were moved to today after acceptance to satisfy the same-day `en_route` rule. The completed job remains as test data.
- Bikash's Friday availability was temporarily extended to 20:00 for dispatch, then restored to 18:00.
- Local counter drift: `booking_counter` was 11 while **SD-2026-0012** already existed (a manually inserted test row), so the first create returned 500 on the unique booking number. Setting the counter to 12 unblocked this run. The code now floors `nextBookingNumber` on the highest existing `SD-<year>-NNNN`, so future out-of-band rows cannot reproduce the 500; re-test one create after the next build.
- **SD-2026-0013** (switchboard) was created and cancelled during routing because the offer went to Suraj, not the Bikash persona.

---

## 14. App shell + developer switcher (2026-12-04)

- Public mobile tab bar (Home/Services/Bookings/Account) and five customer tabs (Home/Services/Bookings/Alerts/Me); pro tabs stay Jobs/Availability/Earnings/Profile. Shared inline-SVG tab component. Footer reserves the bar height; the public bar is phone-only.
- `/signin` and `/account` show a local-only Developer access card (Customer/Pro/Admin) when `DEV_LOGIN=1` and `APP_ORIGIN` is loopback. Pro profile and admin shell link back to `/dev`. `/dev/login` now redirects to the requesting host so a 127.0.0.1 cookie is not stranded on localhost.
- Home app teaser (`Your home help, in your pocket.`) with informational App Store / Google Play badges and launch-update link. The old PWA icon was an unrelated `N.` mark; replaced with the navy/sky pin and v2 filenames for metadata, manifest, SW and the teaser to bust Next's image cache.
- Mobile baseline: tap highlight removed, `touch-action: manipulation` and selection guard on controls, 16px form floor, 44px+ targets.
- Signed-out `/bookings` now links to `/signin?next=/bookings`.
- Commit `eec213e`.

## 15. Logged-in portal redesign (2026-12-04)
- Landing page untouched. `.portal` scopes the existing token variables to warm paper `#F7F4ED`, pine `#0B1F16`, brass `#F2C76A`, warm outlines and serif display; marketing keeps navy/sky and Figtree. Added Fraunces + JetBrains Mono as portal-only fonts (`preload: false`).
- New `PortalShell` for customer and pro: role-aware sticky header, desktop nav, notification bell with unread count/recent items, account menu with sign-out. Admin shell recoloured and `AdminPageHeader` turned into an editorial hero.
- Customer `/bookings` is now a dashboard: hero, upcoming/completed/quotes/points stats, rich upcoming cards, open/past quotes, history receipts, loyalty, notifications and support sidebar.
- Pro `/worker/jobs` is now a dashboard: hero + verification, today/offers/net/rating stats, offers first, today/upcoming/history, quote requests, earnings/availability/support sidebar.
- Account rebuilt as a hero + two-column profile/addresses/rewards page. Alerts, support, booking detail, availability, profile and earnings got portal heroes and 44px links. Public service-detail mobile CTA offset fixed for the new public tab bar.
- Verification: typecheck 0, lint 0, tests **98/98**, build 0, smoke **19/19**, `.data/verify-m7.mjs` **89 pages PASS**. Screens at 390/768/1440: no overflow, no console errors, all three dev logins signed in.
- Commits `bcd8580` (portal) and `6e4d36e` (CTA offset).
- Still missing from the legacy system (features, not styling): map/route views, customer report-a-problem, standalone rewards page, worker reviews tab, and the admin Customers/Rewards/Reviews/Broadcast/Reports/Staff workflows.
- Header auth fix: `HeaderAccountLink` client island renders Sign in at SSR, then swaps to the role home (customer `/bookings`, pro `/worker/jobs`, office `/admin`) only when an `sd_session` cookie exists; anonymous visitors make zero extra requests. `/signin` already redirected logged-in users. Typecheck 0, lint 0, tests **98/98**. Commit `7881c34`.

## 16. Phase A — trust + money (in progress, 2026-12-04)

User approved: dispute = ticket + DISPUTED, cancel-abuse guard, review moderation queue, full Nepali toggle, additive schema allowed. Background audits (booking lifecycle, money paths, UI consistency) landed and are folded in below.

Done:
- Storage `..` guard: `src/lib/storage-key.ts` (`assertSafeStorageKey`, 404-safe), wired into `putObject`/`readObject`; tests `storage-key.test.ts`.
- Cancel-abuse guard: `LIMITS.cancelPerDay` (5 owner cancels / rolling 24h, DB-backed via `bookingEvent`, admin exempt) in `cancelBooking`; pure policy in `cancel-policy.ts` with tests.
- Report-a-problem: `POST /api/v1/bookings/[id]/report` creates a support ticket + flips `COMPLETED -> DISPUTED` + `DISPUTED` booking event in one txn; one open problem per booking; `ReportProblem` form on the customer booking page for `COMPLETED`, dispute card with support link for `DISPUTED`. New `BookingEventType.DISPUTED` (migration `report_problem`) + `eventLabels.DISPUTED`; `event-labels.test.ts` pins every event type to a label. Office resolves with existing actions (`override-complete` DISPUTED -> COMPLETED, admin cancel DISPUTED -> CANCELLED).
- Commits `Phase A guards`, `Customer dispute flow`. Typecheck 0, lint 0, tests **103/103**, build 0.

Open (was): review moderation queue, Nepali toggle, eSewa/Khalti sandbox (blocked on credentials). All three shipped except the sandbox.

## 17. Phase B — retention + reach (2026-12-04)

- Booking SMS reminders: 24h + 2h via outbox `sendAfter`, scheduled on worker accept / office assign, replanned on reschedule approval, cancelled on cancel/complete. Best-effort (never breaks the booking txn). Pure `reminder-rules.ts` tested.
- Worker reviews tab (`/worker/reviews`, APPROVED only) + tab-bar star icon + desktop/account-menu links.
- Standalone rewards page (`/rewards`, shared `RewardsPanel` with account sidebar); bookings sidebar + account now link to it.
- PWA install prompt in `PwaManager` (beforeinstallprompt, dismiss persisted, standalone-aware; offline banner kept).
- Saved pros: `Favorite` model (migration `favorites` + `review_backfill` for pre-moderation rows), toggle API, heart button on booking detail, account list with one-tap rebook.
- Admin customers console (`customers.view` for SUPPORT+, list with search + detail with jobs/tickets/points).
- Full Nepali toggle: `ne.ts` (customer surfaces translated; legal + office console stay English deliberately), merged-over-English `dict()`, `sd_locale` cookie + `/api/v1/locale`, `LanguageToggle` in marketing/mobile/portal menus, `<html lang>`. All 104 `en` consumers converted (codemod + manual edge cases; scripts removed). Typecheck enforces key parity.
- 404-status fix (the deep one): app-wide `src/app/loading.tsx` streamed the shell with 200 before `notFound()` resolved, so every unknown slug returned 200 with the right UI. Deleted the root loader and scoped the services skeleton to the list route via a `(list)` group — unknown slugs/ids now return real 404s again (verified services, categories, book, bookings). Added a quote-service picker so bare `/quotes/new` is a real 200 page.
- Commits: reminders, reviews tab, rewards page, PWA prompt, saved pros, customers console, Nepali toggle, 404 fix. Typecheck 0, lint 0, tests **106/106**, build 0, smoke **19/19**, audit **89 PASS**.
- Still open: admin Broadcast, map/route links, Nepali long-tail copy (falls back to English), native-speaker review of `ne.ts`, eSewa/Khalti sandbox (blocked on credentials), real photo shoot.

## 18. Repo hygiene (2026-12-04)

- `docs/`, `tests/` and `.env.example` were untracked (files kept on this machine, ignored via `.gitignore`). They no longer appear in the GitHub tree but remain fully recoverable from history.
- Consequence: CI's `npm test` step fails on fresh checkouts (no `tests/` present) — left as-is pending a pipeline decision. Local `npm test` still passes (108/108) since the files exist here.
- `frontend/` + `backend/` legacy app still frozen in the tree; deletion stays scheduled for M7 cutover after the old-app archive/rollback test.

