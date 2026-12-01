# 07 — Build Method

**Approach:** Design-first, mobile-first, API-first, vertical slices  
**Timeline:** No fixed date; milestone gates  
**Status:** Active  
**Last updated:** 1 December 2026

---

## 1. Principles

1. **One vertical slice at a time.** Each milestone ships a usable path, not a layer of scaffolding.
2. **Design before build.** The direction, tokens and key screens are settled before UI code.
3. **Mobile before desktop.** Every feature is proven at 390px first.
4. **API before client.** The contract exists before the web or app consumes it.
5. **Tests before money.** Ledger, state and auth logic are test-first.
6. **Demo before merge.** A milestone is not done until it can be shown end to end.
7. **Cutover after parity.** The old site stays live until the new one can replace it without losing features.
8. **No calendar theatre.** Dates are forecasts; gates are facts.

---

## 2. Tracks

| Track | Work | Output |
|---|---|---|
| **Design** | Direction, tokens, components, key screens, usability | Design system + page specs |
| **Platform** | Schema, API, auth, dispatch, ledger, notifications | Working backend |
| **Product** | Customer, worker, admin flows | Usable screens |
| **Quality** | Tests, accessibility, performance, security | Evidence at each gate |
| **Launch** | Supply, content, legal, support, cutover | A live marketplace |

Design and platform run in parallel. Product follows the design system and the API contract.

---

## 3. Phase 0 — Decisions and groundwork

Before M0:

- [x] Brand name confirmed as **Sajilo Damak** for launch.
- [ ] Final domain chosen (working: `sajilodamak.com`).
- [ ] VPS upgrade scheduled to 2 vCPU / 4 GB / 40 GB.
- [ ] Neon project created (Singapore).
- [ ] R2 bucket created (private).
- [ ] Sparrow SMS sender ID and templates submitted.
- [ ] Resend domain verified.
- [ ] eSewa/Khalti merchant onboarding started.
- [ ] GitHub repo and deploy key ready.
- [x] Design references reviewed (TaskRabbit, Fiverr, Thumbtack).
- [x] Design direction chosen: Warm Utility.

**Exit:** every long-lead item is in motion; no engineering blocked by procurement.

---

## 4. Milestones

### M0 — Foundation

**Goal:** a deployable skeleton with the design system and CI.

**Build**
- Next.js 16 App Router, TypeScript strict, Tailwind v4.
- `src/design/tokens.ts` + CSS variables + fonts.
- Base layout, header, footer, bottom nav, error/loading/not-found.
- Prisma + Neon connection; initial migration; seed script.
- `/api/health`; request id; structured logging; Sentry.
- GitHub Actions: install, prisma generate, typecheck, lint, test, build.
- Staging deploy on port 3002; production slot on 3001.

**Acceptance**
- `npm run dev` works from a clean clone.
- CI is green.
- Staging is reachable and protected.
- Health endpoint checks the DB.
- A 390px page renders with tokens and no layout shift.
- Deploy and rollback runbooks are tested.

**Demo:** a token-styled “hello” home on staging with a health check.

---

### M1 — Catalog and design system

**Goal:** a customer can discover a service and understand the price.

**Build**
- Home, category, service list, service detail.
- Search (ILIKE), category chips, service cards.
- Design system components: Button, Input, Card, ServiceCard, Badge, Price, Rating, EmptyState, Skeleton, BottomNav.
- Seed 6 categories, 12–15 services, 20 fake workers and reviews (marked demo).
- SEO: metadata, sitemap, robots, JSON-LD.
- Real photography placeholders with correct aspect ratios.

**Acceptance**
- Home LCP < 2.5s on a throttled 4G profile.
- All six categories render; search returns results and an empty state.
- Service detail shows price, duration, inclusions and a sticky mobile CTA.
- 390/768/1440 screenshots reviewed.
- Lighthouse mobile performance 85+.

**Demo:** browse from home to a service and tap Book (booking not built yet).

---

### M2 — Auth, account and addresses

**Goal:** a customer can sign in with a phone and save an address.

**Build**
- OTP request/verify, sessions, mobile token endpoints.
- Profile, consent, account page.
- Address CRUD with ward validation (1–10).
- Rate limits, OTP hashing, resend timer.
- Admin MFA shell (TOTP setup and verify).
- Session revocation.

**Acceptance**
- OTP arrives in staging with the console driver; a real SMS test passes once.
- 5 wrong attempts invalidate the code.
- A session survives a browser restart; logout revokes it.
- Address outside wards 1–10 is rejected.
- Mobile refresh token rotates; replay of the old token fails.
- Auth tests cover expiry, attempts, revocation and enumeration.

**Demo:** sign in, add an address, refresh, sign out.

---

### M3 — Booking core and dispatch

**Goal:** the first end-to-end booking with an assigned worker.

**Build**
- Three-step booking stepper, slot picker, address selection, review/confirm.
- Booking creation with idempotency, events and status machine.
- Dispatch eligibility, ranking, offers, expiry, reassignment.
- Admin manual assign + unassigned queue (minimal).
- Customer track page with SSE/polling.
- Minimal worker job view: accept/decline, status actions, enter code (full worker experience in M4).
- Direct SMS/push for requested, assigned and en route (outbox and retries in M6).
- Completion code generation and hashing.

**Acceptance**
- A booking can be created, assigned, tracked and completed by a seeded worker.
- Concurrent accepts produce exactly one assignment.
- Double submit creates one booking.
- No eligible worker escalates to admin within 15 minutes.
- Track page updates without a refresh.
- State machine tests cover every allowed and rejected transition.

**Demo:** book a plumber, watch the offer, accept as worker, track, complete with a code.

---

### M4 — Worker experience

**Goal:** a worker can be onboarded and run a job from a phone.

**Build**
- Invite acceptance, profile, documents upload (R2), verification queue.
- Availability editor.
- Jobs today/upcoming/history, accept/decline, status actions.
- Completion code entry, earnings (gross/commission/net).
- Commission ledger row written in the completion transaction (minimal; settlement UI lands in M5).
- Suspension and reapply states.
- Worker bottom navigation.

**Acceptance**
- An invited worker completes onboarding and is activated by a verification officer.
- A worker cannot accept a job outside their services or an overlapping slot.
- Wrong completion code does not complete the job.
- Correct code completes the job and writes the ledger.
- Worker screens work at 390px with one hand.

**Demo:** invite → verify → accept → en route → finish → code → earnings.

---

### M5 — Admin console

**Goal:** the office can run the marketplace without SQL.

**Build**
- Dashboard, bookings list/detail, assign, cancel, override complete.
- Worker list, verification queue, suspend.
- Catalog CRUD.
- Finance ledger, settlement, cash reconciliation.
- Support tickets and messages.
- Settings, audit log, RBAC.
- Desktop tables + mobile card fallback.

**Acceptance**
- Each role sees only its permitted pages and APIs.
- A manual assign works and is audited.
- A settlement cannot exceed the open ledger balance.
- An override completion requires a reason and is audited.
- Support can resolve a ticket with full booking context.
- Admin flows work at 390px (read-only where appropriate).

**Demo:** run a full day of operations from the console.

---

### M6 — Payments, notifications and PWA

**Goal:** online payment, refunds, receipts and notifications are production-ready.

**Build**
- Refund adjustments and weekly payout view on the ledger written at completion (settlement UI is in M5).
- Cash receipt and reconciliation report.
- eSewa/Khalti optional: initiate, webhook, verify, refund.
- Notification outbox, SMS/email retries, push subscriptions.
- PWA manifest, service worker, offline shell, install prompt.
- CSP enforcement and rate-limit hardening.
- Backup job and restore drill.

**Acceptance**
- Every completed booking has exactly one ledger row.
- Commission is correct for rounding, discounts and refunds.
- A replayed webhook does not double-credit.
- A refund produces an auditable adjustment.
- Push and SMS fire on the defined events.
- The app installs on Android and iOS and shows a cached catalog offline.
- Restore drill passes.

**Demo:** complete a cash job, settle the commission, install the PWA, receive a push.

---

### M7 — Parity, polish and cutover

**Goal:** replace the old site without losing a feature.

**Build**
- Quotes/RFQ, reschedule requests, rewards, referrals, assistant, photos, support polish.
- Accessibility pass, performance pass, SEO pass.
- Load test (50 concurrent bookings/search).
- Content: real photos, service copy, FAQ, legal pages.
- Re-invite existing pros; import no data (fresh database).
- Domain cutover, redirects from old service URLs, announcement.
- Old app archived for 30 days.

**Acceptance**
- Every feature in the parity list works.
- Launch criteria in `01-prd.md` are met.
- 50 test bookings completed across categories.
- Security checklist signed.
- Old site redirects or is replaced; no broken links.
- Support rota and WhatsApp are live.
- Rollback to the old app is tested.

**Demo:** public launch.

---

## 5. Design process

### Step 1 — Direction (settled)

**Warm Utility** is the chosen direction in `02-design.md`: warm paper, ink, brick, utility-first.
Rejected alternatives, recorded for context: Neighbourhood Premium (darker, photographic, concierge) and Swiss Local (white, black, grid-heavy, typographic).

### Step 2 — Tokens and components (1 week)

- Colour, type, spacing, radius, motion.
- Buttons, inputs, cards, chips, nav, sheets, code input.
- Web + React Native mapping notes.

### Step 3 — Key screens (1 week)

- Home, service detail, booking, track, worker job, admin booking.
- 390px first, then 768/1440.
- Real content, not lorem ipsum.

### Step 4 — Usability test (2–3 days)

- 5 people: 3 customers, 2 workers.
- Tasks: find a plumber, book Saturday morning, find the completion code, accept a job.
- Record friction; fix before M3.

### Step 5 — Milestone design QA

- Screenshots at 360/390/768/1024/1440.
- Contrast, touch targets, keyboard, reduced motion.
- Nepali sample string.
- No “design later” placeholders.

---

## 6. Test and QA strategy

### Device matrix

| Class | Device / viewport |
|---|---|
| Small Android | 360×800, Chrome, 4G throttle |
| Common iPhone | 390×844, Safari |
| Large phone | 430×932 |
| Tablet | 768×1024 |
| Desktop | 1440×900, Chrome + Safari |

### Scenarios every milestone

- Empty, loading, error, offline.
- Double submit, back button, refresh mid-flow.
- Expired OTP, wrong code, cancelled booking, no-show.
- Unauthorised role, direct URL access.
- Slow 3G, image failure, map failure.
- Long names, long addresses, Nepali text.
- Screen reader labels and keyboard-only booking.

### Load and failure

- 50 concurrent users on catalog + booking.
- 10 concurrent dispatch accepts for one booking.
- SMS provider timeout.
- Neon connection drop and reconnect.
- R2 signed URL expiry.
- Payment webhook replay.

### Release gate

- Typecheck, lint, unit, integration, E2E green.
- No P1/P2 security findings.
- Lighthouse mobile 85+ on home and service detail.
- Screenshots reviewed.
- Rollback tested.

---

## 7. Cutover plan

Because the database is fresh, cutover is a **replacement**, not a migration.

### Before cutover

- [ ] Parity features complete.
- [ ] 20 pros re-invited and verified.
- [ ] 12–15 services live with correct prices.
- [ ] 50 test bookings completed.
- [ ] Legal, support and WhatsApp ready.
- [ ] Domain and TLS ready.
- [ ] Backups and monitoring live.
- [ ] Old site archived (repo tag + database dump).
- [ ] Redirect map for old service URLs.

### Cutover day

1. Freeze the old site’s content changes.
2. Deploy the new app to production.
3. Run the smoke test (home, service, OTP, booking, admin).
4. Switch DNS/Cloudflare to the new origin.
5. Verify TLS, redirects, sitemap and robots.
6. Send the launch SMS/WhatsApp to pros and beta customers.
7. Monitor errors and support for 4 hours.

### After cutover

- Keep the old app deployable for 30 days.
- Watch error rate, booking funnel, OTP delivery and payment reconciliation.
- Daily 15-minute stand-up for the first week.
- Remove the old code only after 30 days of stable operation.

### Rollback

- DNS back to the old origin, or keep the old app on a separate port and switch nginx.
- The fresh database is not rolled back; bookings created on the new site are exported and handled manually.
- Announce the rollback only if the customer impact is visible.

---

## 8. Launch plan

### Soft launch

- 5 pros, 20 customers, one category (plumbing/electrical).
- Invite-only; support personally.
- Goal: 10 completed bookings, 3 reviews, zero unresolved disputes.

### Public launch

- All 6 categories, 20 pros.
- Local Facebook groups, WhatsApp status, flyers, one photo shoot.
- Launch offer: no customer fee; founding-pro commission at 12% for 90 days (optional).
- Daily ops review for 2 weeks.

### Launch-week support

- Office hours 9am–6pm; WhatsApp after hours.
- One person on dispatch; one on support.
- Escalation to engineering for auth/payment issues.
- A shared incident log.

---

## 9. Cadence

| Ritual | When | Output |
|---|---|---|
| Daily build | Every working day | One vertical slice or a fix |
| Demo | End of each week | 10-minute walkthrough on staging |
| Milestone gate | End of M0–M7 | Checklist + decision to proceed |
| Design review | Before UI merge | 390/768/1440 screenshots |
| Security review | Before M6 and M7 | Checklist findings |
| Retro | After each gate | What slowed us down; one change |

**Decision log:** append to `docs/07-method.md` or the PR when a decision changes scope, design or architecture. No verbal-only decisions.

---

## 10. Risk register

| Risk | Likelihood | Impact | Response |
|---|---|---|---|
| Supply shortfall | Medium | High | Recruit before launch; founding-pro terms |
| Scope creep from apps | High | Medium | PWA first; apps post-launch |
| SMS delivery/cost | Medium | High | Provider fallback; caps; monitor |
| Payment onboarding delay | High | Medium | Cash-first; online as parity |
| Shared VPS memory | Medium | High | Upgrade; one build at a time; split if needed |
| Design indecision | Medium | Medium | Three directions, one decision deadline |
| Domain/brand delay | Low | Medium | Working domain; decide before M7 |
| Cash reconciliation errors | Medium | High | Daily report; FIFO ledger; audit |
| Security incident | Low | High | Checklist, MFA, backups, incident plan |
| Agent overreach | Medium | Medium | Hard rules; review gates; no prod access |

---

## 11. Metrics for the build

- Milestone cycle time.
- Test count and failure rate.
- Lighthouse mobile score.
- Number of production rollbacks.
- Open P1/P2 bugs.
- OTP delivery rate.
- Booking completion rate.
- Support first response.
- Commission collected on time.

The build is healthy when the gates pass without weakening the tests, the mobile screenshots look intentional, and the ledger reconciles.

---

**Related:** `01-prd.md`, `06-agents.md`, `08-build-prompt.md`.
