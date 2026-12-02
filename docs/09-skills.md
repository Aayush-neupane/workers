# 09 — Skills

**Purpose:** reusable procedures that make agents consistent on the parts that are easy to get wrong  
**Status:** Catalog for the build  
**Last updated:** 1 December 2026

---

## 1. What a skill is

A skill is a small, versioned procedure with:

- a clear trigger (“when to use this”),
- the inputs it needs,
- the steps to follow,
- hard guardrails,
- a verification step.

A skill is **not** a permission. It never overrides the docs, the security rules or a human decision. When a skill conflicts with `docs/01-prd.md`, `03-architecture.md` or `05-security.md`, the docs win.

---

## 2. Location and format

```text
.agents/skills/
  sajilo-design/
    SKILL.md
    references/
  booking-state-machine/
    SKILL.md
  money-ledger/
    SKILL.md
  ...
.claude/skills -> ../.agents/skills
```

`SKILL.md` template:

```markdown
---
name: booking-state-machine
description: Use when changing booking status, dispatch, completion or cancellation.
---

# Booking State Machine

## When to use
...

## Inputs
...

## Steps
1. ...
2. ...

## Guardrails
- ...

## Verification
- ...

## Files
- ...
```

Rules:

- One skill = one job. If it needs “and also,” split it.
- Keep `SKILL.md` under 200 lines; move long references to `references/`.
- Every skill ends with a verification command or checklist.
- Skills are committed with the repo; no global installs.
- Review skills after every milestone; delete ones that do not earn their keep.

---

## 3. Catalog

| Skill | Use when | Risk if skipped |
|---|---|---|
| `sajilo-design` | Building or reviewing any UI | Inconsistent, desktop-first, inaccessible |
| `a11y-audit` | Any UI before merge and at each milestone gate | Keyboard traps, unlabeled controls, contrast failures |
| `booking-state-machine` | Changing booking status, dispatch, cancel, complete | Invalid transitions, double assignment |
| `money-ledger` | Touching prices, commission, settlement, refunds | Revenue loss, ledger drift |
| `otp-auth` | Touching login, sessions, OTP, roles | Account takeover, SMS abuse |
| `nepal-payments` | eSewa/Khalti, webhooks, refunds | Double credit, unpaid bookings |
| `prisma-neon` | Schema, migration, query, index | Data loss, slow queries, broken deploy |
| `playwright-flows` | Adding E2E coverage | Regressions in the money path |
| `security-review` | Before merging a sensitive change | OWASP-level holes |
| `deploy-vps` | Releasing or rolling back | Outage, lost build, shared-VPS damage |
| `seo-local` | Public pages, metadata, JSON-LD | Invisible catalog, wrong local signals |
| `mobile-parity` | Building flows that will become apps | Web-only auth, tokens or UI |
| `content-nepal` | Copy, prices, dates, Nepali terms | Wrong money format, tone-deaf copy |

---

## 4. Custom skills

### 4.1 `sajilo-design`

**When:** any page, component or visual change.

**Inputs:** page spec from `02-design.md`, screenshot target, content.

**Steps**
1. Read the page pattern and tokens.
2. List the components and states needed.
3. Build at 390px first.
4. Add 768 and 1440 layouts.
5. Check empty, loading, error and offline.
6. Screenshot all three widths.
7. Run the design QA checklist.

**Guardrails**
- No hardcoded colour, spacing, radius or font size.
- No hover-only action.
- 44px touch targets.
- One primary action per screen.
- Real copy, not lorem ipsum.
- No stock photos of other countries.

**Verification:** screenshots + token grep + keyboard path.

---

### 4.2 `booking-state-machine`

**When:** any change to booking status, dispatch, cancellation, completion, dispute or no-show.

**Inputs:** current state, target state, actor, guard, side effects.

**Steps**
1. Draw the transition.
2. Check the state table in `03-architecture.md`.
3. Write the allowed and rejected test cases.
4. Implement the guard in the feature service, not the component.
5. Append a `booking_events` row in the same transaction.
6. Check concurrency (double accept, double complete).
7. Update the state table if the model changed.

**Guardrails**
- No status update without an event.
- No completion without the code or an audited override.
- No return to an earlier state except dispute resolution.
- No client-supplied status.
- No assignment of an overlapping job.

**Verification:** `npm test -- booking` plus an integration test for concurrency.

---

### 4.3 `money-ledger`

**When:** prices, commission, settlement, refund, receipt, payout or reports.

**Inputs:** gross paisa, commission bps, payment method, settlement amount.

**Steps**
1. Confirm the amount is integer paisa.
2. Compute commission once, with `Math.round`.
3. Write the ledger row in the completion transaction.
4. For settlement, lock the open rows and apply FIFO.
5. For a refund, write an adjustment; never edit the original.
6. Add tests for zero, rounding, max, refund and over-settlement.
7. Reconcile the sum against the booking.

**Guardrails**
- No float.
- No client-supplied commission.
- No delete or update of ledger rows.
- Settlement cannot exceed the open balance.
- Cash and online ledgers have opposite signs; make that explicit.

**Verification:** unit tests + a SQL reconciliation query that returns zero drift.

---

### 4.4 `otp-auth`

**When:** OTP, session, token, role, login, logout, account status.

**Inputs:** phone, purpose, channel (web/mobile), role.

**Steps**
1. Confirm the OTP spec: 6 digits, 5 min, 5 attempts, 60s resend.
2. Hash the code; never store plaintext.
3. Apply phone, IP and global rate limits.
4. Create a session row; set the cookie or return tokens.
5. Add revocation on logout, ban and phone change.
6. Add tests for expiry, attempts, enumeration and replay.
7. Check the role guard on every protected route.

**Guardrails**
- No phone enumeration.
- No OTP in logs or responses.
- No long-lived mobile access token.
- No cookie-only mobile path.
- No admin route without MFA and a role check.

**Verification:** auth tests + a manual staging SMS test.

---

### 4.5 `nepal-payments`

**When:** eSewa, Khalti, payment initiation, webhook, refund, reconciliation.

**Inputs:** provider, amount, booking, reference.

**Steps**
1. Create the payment row server-side with a unique reference.
2. Redirect or hand off to the provider.
3. Verify the webhook signature, amount, currency and reference.
4. Make the webhook idempotent by provider reference.
5. Mark paid only on verified server evidence.
6. Test a replay and a mismatched amount.
7. Test a refund end to end.
8. Reconcile the provider file daily.

**Guardrails**
- Never trust the redirect.
- Never trust the client amount.
- Never enable the button before a refund test passes.
- No live keys in staging.
- No card data stored.

**Verification:** sandbox tests + one small live transaction before enabling.

---

### 4.6 `prisma-neon`

**When:** schema change, migration, slow query, index, transaction.

**Inputs:** model change, query, expected volume.

**Steps**
1. Change `schema.prisma`.
2. Run `prisma migrate dev --name <change>` locally.
3. Read the SQL; check for destructive operations.
4. Add indexes for the query patterns.
5. Test the migration on a staging branch.
6. Use the direct URL for `migrate deploy`.
7. Back up before a production migration.

**Guardrails**
- No `db push` outside local.
- No destructive migration without a backup and a plan.
- No missing index on a list/filter path.
- No raw SQL without parameters.
- No N+1 in a list page.

**Verification:** migration SQL reviewed + query plan + staging run.

---

### 4.7 `playwright-flows`

**When:** a new critical flow or a regression in auth, booking, completion or payment.

**Inputs:** flow, seed data, test phone.

**Steps**
1. Seed a customer, worker, service and slot.
2. Use the console SMS driver; read the OTP from the test hook.
3. Walk the flow at 390px.
4. Assert status, ledger and notification.
5. Add an unauthorised and a double-submit case.
6. Run headed once; then headless in CI.

**Guardrails**
- No real SMS, email or payment.
- No production URL.
- No brittle selectors; use roles and labels.
- No snapshot of the whole page.

**Verification:** `npx playwright test` green and a screenshot on failure.

---

### 4.8 `security-review`

**When:** before merging anything touching auth, money, KYC, uploads, admin or public input.

**Inputs:** diff, threat model.

**Steps**
1. Check auth and ownership on every route.
2. Check input validation and output escaping.
3. Check rate limits.
4. Check PII in logs and errors.
5. Check upload constraints.
6. Check secrets and dependency changes.
7. Check CSRF and headers.
8. Return findings by severity.

**Guardrails**
- Do not approve with an unexplained P1.
- Do not rely on UI hiding.
- Do not accept “we will add tests later” for money or auth.

**Verification:** the launch checklist in `05-security.md`.

---

### 4.9 `deploy-vps`

**When:** releasing, rolling back or changing the shared VPS.

**Inputs:** git SHA, migration list, env changes.

**Steps**
1. Confirm the VPS has headroom.
2. Pull, install, migrate, build, reload.
3. Check `/api/health`.
4. Smoke test home, service, OTP, booking and admin.
5. Keep `.next.prev`.
6. Watch logs and Sentry for 10 minutes.

**Guardrails**
- No production deploy from a dirty tree.
- No concurrent build with Pana.
- No destructive migration without a dump.
- No shared secrets with Pana.
- No rsync of source files.

**Verification:** health 200 + smoke test + rollback command ready.

---

### 4.10 `seo-local`

**When:** public pages, service/category pages, metadata, structured data.

**Inputs:** page, target query, location.

**Steps**
1. One `h1`, clear title and description.
2. Canonical URL.
3. `LocalBusiness`, `Service`, `Review`, `BreadcrumbList` JSON-LD.
4. Sitemap and robots.
5. Internal links from home/category.
6. OG image.
7. Check mobile rendering and page speed.

**Guardrails**
- No keyword stuffing.
- No fake reviews or locations.
- No indexable worker profiles at launch.
- No duplicate titles across services.

**Verification:** Rich Results test + sitemap crawl.

---

### 4.11 `mobile-parity`

**When:** building any core flow that will exist in the future iOS/Android app.

**Inputs:** flow, API contract, token usage.

**Steps**
1. Confirm the flow uses `/api/v1`, not a Server Action only.
2. Confirm auth works with bearer tokens.
3. Confirm the payload has no web-only fields.
4. Confirm tokens are used, not hardcoded styles.
5. Check safe areas, 44px targets and bottom sheets.
6. Add a deep-link path.
7. Note the React Native mapping.

**Guardrails**
- No cookie-only auth.
- No DOM-only logic in shared code.
- No hover requirement.
- No unbounded payloads for mobile.

**Verification:** call the API with a bearer token from a script; check at 390px.

---

### 4.12 `content-nepal`

**When:** writing UI copy, SMS, emails, legal or service descriptions.

**Inputs:** audience, context, action.

**Steps**
1. Read the tone section in `02-design.md`.
2. Use plain English with natural Nepali terms.
3. Format money as `Rs 1,200`; store paisa.
4. Use 12-hour time for customers, 24-hour for admin.
5. Keep SMS under 160 characters where possible.
6. Check the Nepali sample for clipping.
7. Remove hype and fake urgency.

**Guardrails**
- No “revolutionary,” “seamless,” “world-class.”
- No invented counters or reviews.
- No misleading price language.
- No PII in marketing examples.

**Verification:** read aloud + longest-string UI check.

---

### 4.13 `a11y-audit`

**When:** before merging any UI, and at every milestone gate.

**Inputs:** route or screen, 390/768/1440 screenshots, keyboard path.

**Steps**
1. Run axe or Lighthouse accessibility on the route; record violations.
2. Tab through the page: focus visible, order logical, no traps, `Esc` closes sheets and dialogs.
3. Check labels: every input has a visible label; every icon button has an accessible name.
4. Check errors: announced with `role="alert"` and linked with `aria-describedby`.
5. Check contrast: 4.5:1 body, 3:1 large text and controls; disabled states still legible.
6. Check touch targets: 44px minimum, 8px between adjacent targets.
7. Check reflow at 320px and 200% zoom; no horizontal scroll.
8. Check reduced motion and that status is never colour-only.
9. Test the completion code input with paste and a screen reader.
10. File findings by severity and fix before the gate.

**Guardrails**
- No `div` or `span` as a button.
- No placeholder-only labels.
- No removed focus outline.
- No keyboard trap; no hover-only action.
- No colour-only status or error.
- No autoplay or motion that ignores `prefers-reduced-motion`.

**Verification:** axe/Lighthouse report + keyboard notes + screenshots at 390 and 1440.

---

## 5. Reuse existing skills

Use installed skills where they already solve the problem. Do not duplicate them.

### 5.1 Design chain (required)

Every UI task draws from this chain. Each skill has a different job; none replaces `02-design.md`.

| Skill | Job | Gate |
|---|---|---|
| `sajilo-design` | Product page/component procedure and design QA | Start of every UI task |
| `frontend-ui-engineering` | Accessible, responsive implementation; forms, focus, states | While building |
| `mobile-native` | Phone feel: tap states, safe areas, `100dvh`, input zoom, no hover | Any shell or touch surface |
| `break-ui` | Worst-case data: long names, one-word names, missing fields, huge counts, Nepali | Before a screen is called done |
| `web-design-guidelines` | Web Interface Guidelines audit of the diff | Before UI merge |
| `a11y-audit` | Keyboard, labels, contrast, zoom, touch targets | Before UI merge and each milestone gate |
| `design-taste-frontend` | Anti-generic review: hierarchy, layout, type, spacing | Before M1 sign-off and each new page pattern |
| `webapp-testing` | 390/768/1440 browser run, console and network check | Every UI milestone |

**Minimum:** `sajilo-design` + `frontend-ui-engineering` + one 390px browser run. The rest are gates, not decoration.

### 5.2 Reference only

| Skill | Use for | Limit |
|---|---|---|
| `ui-ux-pro-max` | Palette, type and UX pattern reference when a screen is unresolved | Reference; never replace the chosen tokens |
| `impeccable` | Broader critique/polish after the product review | Does not override `02-design.md` |
| `emil-design-eng` | Product polish: press states, sheets, component feel, motion decisions | Reference; no new dependency, docs win |
| `animate` | Bottom sheet, stepper or status motion | CSS only unless a dependency is approved |

### 5.3 General skills

| Skill | Use for |
|---|---|
| `security-and-hardening` | OWASP review, input handling, auth |
| `addyosmani-test-driven-development` | Red-green-refactor discipline |
| `systematic-debugging` | Root-cause investigation before a fix |
| `code-review-and-quality` | Multi-axis diff review |
| `vercel-react-best-practices` | React/Next performance patterns (not Vercel-specific) |

### 5.4 Later

| Skill | When | Limit |
|---|---|---|
| `apple-design` / `apple-design-web` | Native app design and gestures, post-launch | Not for the web build |
| `animate-expo` | React Native app motion | Post-launch |
| `banner-design` / `canvas-design` | Launch ads, social and print | Marketing only |
| `slides` | Pitch or partner deck | Not product UI |
| `brandkit` | Launch brand board and identity assets | Name and palette are locked |
| `imagegen-frontend-web` / `imagegen-frontend-mobile` | Concept imagery and store screenshots | Never present generated people as real pros or fake reviews |
| `animation-performance` | Only when a shipped animation drops frames | Profile first |
| `improve-animations` / `remove-animations` | After motion exists, audit or prune it | Not before launch |

Not used for this build: style-specific skills (`design-taste-frontend-v1`, `high-end-visual-design`, `minimalist-ui`, `industrial-brutalist-ui`, `gpt-taste`, `stitch-design-taste`) would replace Warm Utility instead of implementing it. Component or system replacements (`ui-styling`, `design-system`, `design`) duplicate the existing kit and tokens. `redesign-existing-projects` and `image-to-code` are for ports and mockups, not a greenfield token-led build. `brand`, `brand-guidelines`, `artifacts-builder`, `theme-factory` are for other brand systems or artifacts. `animation-vocabulary` and `find-animation-opportunities` add naming or motion ideas a utility app does not need.

**Rule:** if an installed skill conflicts with the Sajilo docs, the Sajilo docs win. Skills are general; the product rules are specific.

---

## 6. Testing a skill

Before relying on a skill:

1. Pick a small, real task in the current milestone.
2. Run the skill exactly as written.
3. Check the output against the verification section.
4. Note where the agent guessed or skipped a step.
5. Tighten the skill; remove anything that did not matter.
6. Run it once more on a different task.

A skill that has never been run is a wish. Keep the ones that change behaviour.

---

## 7. Ownership and versioning

- Owner: the human maintainer.
- Review after every milestone.
- Version with the repo; no global installs.
- Delete a skill if it duplicates a doc, an installed skill or a one-line rule.
- Add a `CHANGELOG` note in the skill folder only if it grows beyond a single file.

---

## 8. What not to make a skill

- “Write good code.” Too vague.
- “Use React.” Already covered by the framework and docs.
- “Be careful with money.” Covered by `money-ledger` with tests.
- A skill that requires production access.
- A skill that hides a decision the human should make.

---

**Related:** `06-agents.md`, `08-build-prompt.md`.
