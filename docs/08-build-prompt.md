# 08 — Build Prompts

**Purpose:** copy-paste prompts that drive one milestone at a time  
**Status:** Ready  
**Last updated:** 1 December 2026

---

## 1. How to use

1. Start a fresh agent session.
2. Paste the **Master prompt** — it carries the read order, hard rules and skill policy.
3. Paste **one milestone prompt**.
4. Let the agent read the docs and work.
5. Review the diff, screenshots and tests.
6. Commit, then start the next session with the next milestone.

Do not paste all milestones at once. Do not skip the docs. Do not let the agent deploy to production.

---

## 2. Master prompt

```text
You are building Sajilo Damak v2, a Damak-only services marketplace, as one
Next.js 16 App Router application.

READ FIRST, in this order:
- docs/01-prd.md
- docs/02-design.md
- docs/03-architecture.md
- docs/05-security.md
- docs/06-agents.md
- docs/07-method.md
- docs/09-skills.md
Read docs/04-infrastructure.md only if the task touches deploy, env or backups.

PRODUCT IN ONE LINE:
Verified local pros, fixed prices, phone OTP, a customer-held completion code,
cash-first payment, and a 15% commission ledger.

NON-NEGOTIABLE:
- Mobile-first: design at 390px before desktop.
- API-first: core flows use /api/v1; future apps consume the same contract.
- Money is integer paisa; never float.
- Financial rows are append-only; never delete or rewrite them.
- Server is the source of truth for price, commission and status.
- Never log phone numbers, OTPs, addresses, tokens or KYC.
- Use design tokens; no hardcoded colours, spacing or copy.
- No new dependency without asking.
- No Prisma schema change without a migration and review.
- Do not touch frontend/ or backend/ (legacy) until the cutover milestone.
- No production access, no production secrets, no live SMS or payments.
- Read node_modules/next/dist/docs/ before using unfamiliar Next.js 16 APIs.

SKILLS (docs/09-skills.md):
Core now — load the ones the task needs:
- sajilo-design — any page, component or visual change.
- frontend-ui-engineering — accessible, responsive implementation.
- mobile-native — mobile shell, touch targets, safe areas, input zoom.
- break-ui — worst-case data before calling a screen done.
- web-design-guidelines — pre-merge UI audit.
- a11y-audit — keyboard, labels, contrast, zoom, touch targets.
- design-taste-frontend — marketing home and new page patterns only.

Reference only — do not treat as rules:
- emil-design-eng — product polish: press states, sheets, component feel.
- ui-ux-pro-max — palette and UX reference when a screen is stuck.
- impeccable — broader critique after the product review.
- animate — bottom sheet or stepper motion, CSS only.

Later — do not load for this build:
- apple-design, apple-design-web, animate-expo — native app phase.
- banner-design, canvas-design, slides — launch marketing.
- brandkit — launch brand board and identity assets.
- imagegen-frontend-web, imagegen-frontend-mobile — concept imagery only;
  never fake pros or reviews.
- improve-animations, remove-animations, animation-performance — after
  real motion exists.

Do not load style-specific skills (design-taste-frontend-v1,
high-end-visual-design, minimalist-ui, industrial-brutalist-ui, gpt-taste,
stitch-design-taste), component replacements (ui-styling, design-system,
design), port/mockup skills (redesign-existing-projects, image-to-code), or
artifact skills (artifacts-builder, theme-factory, brand, brand-guidelines,
animation-vocabulary, find-animation-opportunities).

WORKFLOW:
1. Restate the task in 3 lines.
2. List the files and data it touches.
3. Write failing tests for logic and API.
4. Implement the smallest complete change.
5. Run: npm run typecheck && npm run lint && npm test
6. Check the flow at 390px, then 768 and 1440; screenshot.
7. Review your own diff against docs/06-agents.md.
8. Commit one logical change with a Conventional Commit.
9. Report using the handoff format.

STOP AND ASK when a change touches money, auth, KYC, a destructive
migration, a new dependency, a design token change, or production.

HANDOFF FORMAT:
Task:
Changed:
Tests:
Screens:
Risk:
Next:
```

---

## 3. M0 — Foundation

```text
MILESTONE M0 — FOUNDATION.

GOAL
A deployable Next.js skeleton with the design tokens, database connection,
health check, CI and staging deploy.

BUILD
1. Initialise Next.js 16 App Router + TypeScript strict + Tailwind v4 at the
   repo root. Keep frontend/ and backend/ untouched.
2. Add src/design/tokens.ts and src/styles/tokens.css from docs/02-design.md.
   Load Bricolage Grotesque, Instrument Sans, JetBrains Mono and Mukta with
   next/font.
3. Base layout: marketing header/footer, customer bottom nav, page shell,
   loading.tsx, error.tsx, not-found.tsx.
4. Prisma + Neon connection, initial migration, seed placeholder.
5. /api/health that checks the database.
6. Request id, structured logging, Sentry stub, security headers.
7. GitHub Actions: npm ci, prisma generate, typecheck, lint, test, build.
8. deploy/ecosystem.config.cjs and deploy/nginx/sajilo.conf.
9. .env.example with every key documented; no secrets.

ACCEPTANCE
- Clean clone runs npm run dev.
- CI is green.
- /api/health returns 200 with a DB check.
- A 390px page renders with tokens and no layout shift.
- Staging deploy and rollback are documented and tested.
- No legacy files are modified.

DO NOT
- Build product features.
- Change the schema beyond the minimum needed for health.
- Add a UI library or animation dependency.
```

---

## 4. M1 — Catalog and design system

```text
MILESTONE M1 — CATALOG AND DESIGN SYSTEM.

GOAL
A customer can browse categories, search services and understand the price.

BUILD
1. Home, category, service list and service detail from docs/02-design.md.
2. Components: Button, Input, Card, ServiceCard, CategoryChip, Badge, Price,
   Rating, EmptyState, Skeleton, BottomNav, SectionHeader.
3. Search with Postgres ILIKE across name/category; empty state.
4. Seed 6 categories, 12–15 services, demo workers and reviews (clearly demo).
5. SEO: metadata, sitemap, robots, JSON-LD LocalBusiness/Service.
6. Image placeholders at the correct aspect ratios; no stock photos.
7. JSON-LD and canonical URLs.

ACCEPTANCE
- All six categories render.
- Search returns results and a useful empty state.
- Service detail shows price, duration, inclusions, exclusions and a sticky
  mobile Book CTA.
- Home LCP < 2.5s on a throttled 4G profile; Lighthouse mobile 85+.
- 360/390/768/1440 screenshots reviewed.
- No hardcoded hex, spacing or copy.

DO NOT
- Build booking or auth.
- Invent review counts or ratings that look real.
- Add a carousel or hero video.
```

---

## 5. M2 — Auth, account and addresses

```text
MILESTONE M2 — AUTH, ACCOUNT AND ADDRESSES.

GOAL
A customer can sign in with a phone, consent, and save a Damak address.

BUILD
1. OTP request/verify with 6 digits, 5-minute expiry, 5 attempts, 60s resend.
2. Web session cookie (httpOnly, Secure, SameSite=Lax) + sessions table.
3. Mobile access/refresh token endpoints per docs/03-architecture.md.
4. Profile, consent record, account page, logout, session revocation.
5. Address CRUD with ward validation 1–10, landmark and pin.
6. Admin TOTP MFA shell.
7. Rate limits per docs/05-security.md.
8. Console SMS/email drivers for local and staging.

ACCEPTANCE
- OTP arrives in staging; one real SMS test passes.
- 5 wrong attempts invalidate the code.
- Logout revokes the session; mobile refresh rotation rejects replay.
- Ward 11 is rejected with a clear message.
- Auth tests cover expiry, attempts, enumeration and revocation.
- 390px screenshots reviewed.

DO NOT
- Add OAuth, passwords or magic links.
- Store OTPs in plaintext.
- Use a cookie-only auth path for the mobile endpoints.
```

---

## 6. M3 — Booking core and dispatch

```text
MILESTONE M3 — BOOKING CORE AND DISPATCH.

GOAL
The first end-to-end booking: request, assign, track, complete.

BUILD
1. Three-step stepper: service, schedule/address, review/confirm.
2. Slot picker: 2-hour windows, 8am–6pm, Mon–Sat, 2-hour lead time.
3. Booking creation with Idempotency-Key, events and the state machine.
4. Dispatch eligibility, ranking, 15-minute offers, decline/timeout,
   reassignment, admin escalation.
5. Minimal admin unassigned queue and manual assign.
6. Customer track page with SSE and polling fallback.
7. Minimal worker job view: accept/decline, status actions, enter code.
8. Completion code generation (hashed) and direct SMS/push on status changes.
9. Concurrency tests for double accept and double submit.

ACCEPTANCE
- A booking can be created, assigned, tracked and completed.
- Concurrent accepts produce exactly one assignment.
- Double submit creates one booking.
- No eligible worker escalates to admin.
- Track updates without refresh.
- Every state transition is tested, allowed and rejected.
- 390px booking flow works with the keyboard open.

DO NOT
- Build payments, reviews or the full admin console.
- Allow a worker to complete without the code.
- Use client-supplied prices or commission.
```

---

## 7. M4 — Worker experience

```text
MILESTONE M4 — WORKER EXPERIENCE.

GOAL
A worker can be onboarded, accept a job and complete it from a phone.

BUILD
1. Invite acceptance, profile, documents upload to R2 (private, signed URLs).
2. Verification queue and states: draft, awaiting, under review, verified,
   rejected, suspended.
3. Availability editor.
4. Jobs today/upcoming/history, accept/decline, en route, start, finish.
5. Completion code entry; wrong code stays open; correct code completes and
   writes the commission_ledger row in the same transaction.
6. Earnings: gross, commission, net, next payout.
7. Worker bottom navigation and safe-area handling.

ACCEPTANCE
- Invite → verify → activate works end to end.
- Worker cannot accept an overlapping job or an unassigned service.
- Wrong code does not complete; correct code writes the ledger.
- Screens usable one-handed at 390px.
- KYC files are not public and not logged.

DO NOT
- Allow public worker signup.
- Expose customer phone before en route.
- Put KYC files in a public bucket.
```

---

## 8. M5 — Admin console

```text
MILESTONE M5 — ADMIN CONSOLE.

GOAL
The office can run the marketplace without SQL.

BUILD
1. Dashboard: today, unassigned, in progress, disputes, commission due.
2. Bookings: list, filter, detail, events, assign, cancel, override complete.
3. Workers: list, invite, documents, verify, suspend.
4. Catalog: categories and services CRUD.
5. Finance: ledger, FIFO settlement, cash reconciliation, export.
6. Support tickets and messages.
7. Settings, audit log, RBAC and permission guards.
8. Desktop tables with mobile card fallback.

ACCEPTANCE
- Each role sees only permitted pages and APIs.
- Manual assign and override are audited with a reason.
- Settlement cannot exceed the open balance.
- Support resolves a ticket with booking context.
- Admin read-only screens work at 390px.
- 403 tests for every role boundary.

DO NOT
- Hide admin routes only in the UI.
- Allow settlements above the ledger balance.
- Delete audit or ledger rows.
```

---

## 9. M6 — Payments, notifications and PWA

```text
MILESTONE M6 — PAYMENTS, NOTIFICATIONS AND PWA.

GOAL
Online payment, refunds, receipts and notifications are production-ready.

BUILD
1. Refund adjustments and weekly payout view on the commission_ledger written
   at completion in M4; settlement UI is in M5.
2. Cash receipt and daily reconciliation report.
3. eSewa/Khalti feature-flagged: initiate, webhook verify, idempotency, refund.
4. Notification outbox with SMS/email retries; web push subscriptions.
5. PWA manifest, service worker, offline shell, install prompt.
6. CSP enforcement and rate-limit hardening.
7. Nightly backup job; restore drill.

ACCEPTANCE
- Exactly one ledger row per completed booking.
- Commission is correct for rounding and refunds.
- Replayed webhook does not double-credit.
- Refund creates an auditable adjustment.
- Push/SMS fire on the defined events.
- PWA installs; offline shows cached catalog and a clear banner.
- Restore drill passes.

DO NOT
- Mark a payment paid from the client redirect.
- Enable online payments before sandbox + refund tests pass.
- Delete or edit ledger rows on refund.
```

---

## 10. M7 — Parity, polish and cutover

```text
MILESTONE M7 — PARITY, POLISH AND CUTOVER.

GOAL
Replace the old site without losing a feature.

BUILD
1. Parity: quotes/RFQ, reschedule, rewards, referrals, assistant, photos,
   support polish.
2. Accessibility, performance and SEO passes.
3. Load test: 50 concurrent users; 10 concurrent accepts.
4. Real photos, service copy, FAQ, legal pages.
5. Re-invite pros; no data migration.
6. Domain cutover, redirects, sitemap, robots.
7. Launch checklist and rollback test.

ACCEPTANCE
- Every parity feature works.
- Launch criteria in docs/01-prd.md are met.
- 50 test bookings completed across 6 categories.
- Security checklist signed.
- Old URLs redirect; no broken links.
- Rollback to the old app is tested.
- Support rota and WhatsApp are live.

DO NOT
- Cut over before the launch checklist is complete.
- Delete the old app before 30 days of stable operation.
- Migrate data unless the owner explicitly reverses the fresh-database decision.
```

---

## 11. Design implementation prompt

```text
Implement the screen <name> from docs/02-design.md.

Read §2 (references), §10 (components), §11 (page patterns) and §12 (mobile rules).
Load `sajilo-design`, `frontend-ui-engineering` and `mobile-native` first.
Use `design-taste-frontend` only for the marketing home or a new page pattern.
`emil-design-eng` is a polish reference; `animate` only for sheet/stepper, CSS only.

RULES
- 390px first, then 768 and 1440.
- Use only tokens from src/design/tokens.ts.
- 44px minimum touch targets; 48px primary.
- Bottom nav on customer routes; hide on booking/track/legal.
- Bottom sheet for mobile filters and confirmations.
- No hover-only information.
- Labels above inputs; inline errors.
- Empty, loading, error and offline states.
- Longest string and Nepali sample test.
- Keyboard and screen-reader labels.
- Price uses the Price component; money is paisa.
- Run `break-ui`, `a11y-audit` and `web-design-guidelines` before calling it done.

DELIVER
- Component code.
- 390/768/1440 screenshots.
- Notes on any deviation from the spec.
```

---

## 12. Review prompt

```text
Review the current diff against docs/06-agents.md and docs/05-security.md.

CHECK
- Correctness and edge cases.
- Money, commission, ledger, rounding.
- Auth, roles, ownership.
- Concurrency and idempotency.
- Tests for new branches.
- 390px mobile behaviour and touch targets.
- Empty/loading/error/offline states.
- Accessibility labels and focus.
- Design tokens; no hardcoded values.
- PII in logs, errors or analytics.
- N+1 queries and missing indexes.
- Secrets and dependency changes.

UI DIFFS
- Run `web-design-guidelines`, `a11y-audit` and `break-ui` on changed screens.
- Flag any style skill or component library that would replace Warm Utility.

RETURN
Severity (P0–P3), file:line, problem, fix. Do not rewrite the code.
```

---

## 13. Bug fix prompt

```text
BUG: <one line>

REPRO
1. ...
2. ...
Expected:
Actual:

PROCESS
1. Reproduce with a failing test.
2. Find the root cause in the shared code, not the nearest caller.
3. Fix once; do not patch every call site.
4. Run typecheck, lint, tests.
5. Add a regression test.
6. Report the root cause and the blast radius.

Do not refactor unrelated code.
```

---

## 14. Parity prompt

```text
PARITY FEATURE: <name>

Read the old implementation in frontend/ or backend/ ONLY as a reference.
Do not copy its architecture, styling or auth assumptions.

Load `sajilo-design`, `frontend-ui-engineering` and `mobile-native`.
Run `break-ui`, `a11y-audit` and `web-design-guidelines` on the result.

1. Write the user story and acceptance criteria.
2. Map it to the new state machine, API and data model.
3. Reuse the new design system, not the old components.
4. Add tests, including the edge cases the old code missed.
5. Check the 390px flow.
6. Update docs/01-prd.md and docs/03-architecture.md.

Deliver a feature that is better than the old one, not a port.
```

---

## 15. Stop conditions

Stop and ask if:

- A prompt would require deleting or rewriting financial rows.
- A migration is destructive.
- A new dependency is needed.
- A secret or production URL is required.
- A design token or direction changes.
- The acceptance criteria are ambiguous.
- A test cannot pass without weakening it.
- The change touches money, auth or KYC and has no test.

---

**Related:** `06-agents.md`, `07-method.md`, `09-skills.md`.
