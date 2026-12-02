# Handoff — Sajilo Damak

Living status file. **Update this after every task** so a new session can pick up without re-reading the whole history.

Last updated: 2026-12-02 (M5 admin console built and verified; next up is M6).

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
| M6 payments / notifications / PWA | Not started | — |
| M7 polish / cutover | Not started | — |

---

## 3. M5 — admin console (built and verified)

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

## 4. M4 — worker experience (committed)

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

## 5. Earlier milestones — key facts

**M0** Next 16.4.6, TS strict, Tailwind v4, design tokens generated from `src/design/tokens.ts` (`npm run tokens:gen`), `src/proxy.ts` (request id + security headers), logger with PII redaction, Prisma `settings`, `/api/health`, CI with Postgres 17.

**M1** `Category`/`Service`, 6 categories + 14 services seeded, catalog pages, `/api/v1/categories|services`, sitemap/robots/JSON-LD.

**M2** Phone OTP (hashed, 5 attempts, neutral responses), web cookie session (`sd_session`, 30-day rolling) + mobile JWT refresh rotation with replay revocation, profile, addresses (wards 1–10 only), consent, admin TOTP. `AppError`, `readJson` (malformed JSON → 400), same-origin mutation guard.

**M3** 3-step booking stepper, 2-hour slots 08:00–18:00 Mon–Sat with 2-hour lead and 16:00 same-day cutoff in Asia/Kathmandu, `Idempotency-Key` booking creation, dispatch with row-locked accepts (parallel double accept → one 200, one 409), 15-minute offers, 3 failures → escalation, office queue + manual assign, customer track page with SSE + 15s polling fallback, worker accept/decline/status/code.

Verified M3 runtime: create + idempotent replay (same booking), offer → accept, double accept 409, en route → start → finish, wrong code 422, correct code completes, timeline events, admin 403 for customers, decline → next offer → escalation → manual assign, SSE frame.

---

## 6. Next step (in order)

1. Start M6 (payments, notifications, PWA) from `docs/07-method.md` and `docs/08-build-prompt.md`. Money-moving work needs explicit approval before starting.
2. Keep `AGENTS.md` "Current state" and this file in sync at each commit.
3. M7 cutover deletes the legacy `frontend/` + `backend/`; do not touch them before then.

---

## 7. Environment and tooling notes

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
- ESLint is flat config and rejects: non-null assertions, parameter properties (Node type-stripping), `setState` inside effects, `Date.now()` during render, refs during render. Keep pure helpers in their own module when a test or a React component needs them.
- Commits: one per milestone, message ≤3 words, footer `Co-Authored-By: Codebuff <noreply@codebuff.com>`. Never stage `frontend/`, `backend/`, `.data/`, `.agents/`, `.claude/`, `.opencode/`, `netlify.toml`.

---

## 8. Standing rules

- Money is integer paisa; financial rows append-only; server owns price/commission/status.
- No PII, OTPs, tokens or KYC in logs.
- No new dependency, schema change or token change without asking.
- No production access, live SMS or live payments.
- Stop and ask for anything touching money, auth, KYC, destructive migrations, dependencies, design direction or production.
- After each task: run typecheck, lint, tests and build; verify the affected screens at 390px; update this file; commit.
