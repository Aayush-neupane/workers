# 06 — Agent Playbook

**For:** OpenCode, Claude Code, Codex and any future coding agent  
**Entry point:** root `AGENTS.md` → this document  
**Status:** Active for the build  
**Last updated:** 1 December 2026

---

## 1. Read order

Before the first line of code in a session, read:

1. `docs/01-prd.md` — what we are building and what is out of scope.
2. `docs/02-design.md` — tokens, components, mobile rules.
3. `docs/03-architecture.md` — data model, state machine, API.
4. `docs/05-security.md` — non-negotiable security rules.
5. `docs/07-method.md` — current milestone and gate.
6. `docs/08-build-prompt.md` — the task prompt for this milestone.
7. `docs/09-skills.md` — which skill to load.

Read `04-infrastructure.md` only when the task touches deploy, env, backups or the VPS.

**Next.js 16 note:** this is not the Next.js of older training data. Before using an unfamiliar API, read the relevant guide in `node_modules/next/dist/docs/`. Do not guess route segment config, caching semantics or Server Action behaviour.

---

## 2. Hard rules

1. **Never touch production.** No production database, no production secrets, no live SMS, no live payments.
2. **Never delete financial rows.** `bookings`, `payments`, `commission_ledger`, `settlements`, `audit_log` are append-only.
3. **Never change money, auth or KYC without tests.** Those three areas stop and ask.
4. **Never add a dependency without approval.** Use the platform, the standard library or an existing package first.
5. **Never change the Prisma schema without a migration and a review.** No `db push` outside local.
6. **Never bypass a check.** No `--no-verify`, no skipped tests, no `any` to silence a type error.
7. **Never hardcode design values.** Use tokens; no random hex, px or radius.
8. **Never ship a screen without a 390px check.** Mobile is the primary product.
9. **Never expose PII in logs, Sentry, analytics or error messages.**
10. **Never rewrite docs silently.** If behaviour changes, update the relevant doc in the same commit.
11. **Never invent data.** Seed data is clearly fake; no fake reviews or counters in the UI.
12. **Never force-push `main`.** Short feature branches, squash merge.

---

## 3. Repository map

| Path | Ownership |
|---|---|
| `src/app/(marketing)` | Public pages, SEO |
| `src/app/(customer)` | Booking, track, account, support |
| `src/app/(worker)` | Jobs, schedule, earnings, documents |
| `src/app/admin` | Admin console |
| `src/app/api/v1` | API route handlers |
| `src/features/*` | Domain logic; no UI, no Prisma in components |
| `src/components/ui` | Design system primitives |
| `src/components/app` | Composed product components |
| `src/lib` | DB, auth, money, dates, storage, SMS, email, push |
| `src/contracts` | Zod request/response schemas |
| `src/design/tokens.ts` | Platform-neutral tokens |
| `src/i18n` | English strings, Nepali-ready |
| `prisma/schema.prisma` | Data model |
| `prisma/migrations` | Forward-only migrations |
| `scripts/cron` | Dispatch, reminders, outbox, backups |
| `tests/unit`, `tests/integration`, `tests/e2e` | Tests |
| `docs` | Source of truth |
| `deploy` | nginx, PM2, deploy scripts |
| `frontend/`, `backend/` | **Legacy. Do not edit.** Removed after cutover. |

**Boundary rule:** route handler → feature service → Prisma. Components never import Prisma. Features never import React.

---

## 4. Roles

Use subagents when the work divides cleanly. The main agent is the orchestrator.

| Role | Job | Output |
|---|---|---|
| **Orchestrator** | Pick one task, read docs, plan, delegate, integrate, verify | A finished task with tests and screenshots |
| **Explorer** | Find the files and symbols a task touches | A short path:line list, no edits |
| **Designer** | Translate a page spec into components and tokens | UI code + 390/768/1440 screenshots |
| **Builder** | Implement one vertical slice | Code + tests |
| **Reviewer** | Review the diff against this playbook | Findings, severity, exact fixes |
| **QA** | Run flows on real viewports, find edge cases | Repro steps + screenshots |

**Design skills:** Designer and Builder load `sajilo-design` + `frontend-ui-engineering`; QA loads `break-ui` + `web-design-guidelines` + `a11y-audit`. `mobile-native` is required for any shell or touch surface. Skills never override `02-design.md`.

### Subagent prompts

**Explorer**

```text
Read docs/03-architecture.md and docs/06-agents.md.
Find every file and symbol that must change to implement <task>.
Return path:line references only. Do not edit files. Note risks and missing tests.
```

**Builder**

```text
Implement <task> for milestone <M#>.
Read docs/01-prd.md, docs/02-design.md, docs/03-architecture.md, docs/06-agents.md.
Write the failing tests first, then the smallest implementation.
Run typecheck, lint and tests. Take 390/768/1440 screenshots if UI.
Do not touch money, auth or KYC without calling it out. Commit one logical change.
```

**Reviewer**

```text
Review the current diff against docs/06-agents.md and docs/05-security.md.
Check: correctness, money, auth, tenant scope, tests, mobile 390px, a11y, tokens,
error/empty/loading states, N+1 queries, secrets, PII logs.
Return findings as: severity, file:line, problem, fix. Do not rewrite the code.
```

**QA**

```text
Test <flow> on a 390px viewport with a mid-range Android profile and iPhone Safari.
Try: empty state, slow network, offline, back button, double submit, expired OTP,
wrong code, cancelled booking, unauthorised role.
Return repro steps and screenshots. Do not fix.
```

---

## 5. Workflow

```text
1. Pick exactly one task from the milestone.
2. Read the docs and the files the task touches.
3. Write a 5-line plan: files, data, tests, UI, risk.
4. Write failing tests for logic and API.
5. Implement the smallest complete change.
6. Run: typecheck → lint → unit → integration.
7. Run the flow in the browser at 390px; screenshot.
8. Check empty, loading, error, offline and unauthorised states.
9. Review your own diff; fix what you would comment on.
10. Commit one logical change with a Conventional Commit.
11. Report: what changed, tests, screenshots, risks, next.
```

Do not start a second task in the same commit. Do not “clean up” unrelated code while implementing.

---

## 6. Test-driven development

### What must be test-first

- Money arithmetic, commission, settlement FIFO.
- Booking state transitions and guards.
- Dispatch eligibility and ranking.
- OTP expiry, attempts and rate limits.
- Authorization and resource ownership.
- Payment webhook verification and idempotency.

### What can be test-after

- Presentational components.
- Static marketing pages.
- Copy changes.
- Simple CRUD with no branching.

### Test pyramid

| Layer | Tool | Example |
|---|---|---|
| Unit | `node:test` | `commission(120000, 1500) === 18000` |
| Integration | `node:test` + test DB | Two concurrent accepts → one booking |
| E2E | Playwright | OTP → book → dispatch → complete → review |
| Contract | Zod | Request/response shape used by web and future app |
| Visual | Screenshots | 390/768/1440 per milestone |
| Accessibility | axe + manual | Booking form keyboard path |

### Rules

- A bug fix starts with a failing test that reproduces it.
- Do not mock the database for integration tests that assert transactions.
- Do not snapshot entire pages; assert behaviour and key text.
- Keep tests deterministic: fixed clock, seeded data, no real SMS/email.
- Never delete or skip a test to make CI green. Fix the cause or escalate.

---

## 7. Definition of done

A task is done only when all are true:

- [ ] Acceptance criteria in the milestone are met.
- [ ] Unit/integration tests added or updated.
- [ ] `npm run typecheck` passes.
- [ ] `npm run lint` passes.
- [ ] `npm test` passes.
- [ ] The flow works at 390px with touch.
- [ ] 768px and 1440px screenshots reviewed.
- [ ] Empty, loading, error and offline states exist.
- [ ] Keyboard and screen-reader path checked for forms.
- [ ] No hardcoded colours, spacing or copy.
- [ ] No PII in logs, errors or analytics.
- [ ] Authorization checked on the server.
- [ ] Docs updated if behaviour changed.
- [ ] One logical commit, no secrets.
- [ ] Report includes risk and next step.

---

## 8. Code conventions

### TypeScript

- `strict: true`; no `any`, no non-null assertion without a comment.
- Prefer `type` for props and unions; `interface` for extensible objects.
- Use `unknown` at boundaries, then parse with Zod.
- Do not export a type and a value with the same name.
- Server-only modules import `server-only`.

### Naming

- Files: `kebab-case.ts`; components: `PascalCase.tsx`.
- Features: `booking`, `dispatch`, `worker`.
- Database: `snake_case` tables/columns via Prisma mapping.
- API JSON: `camelCase`; fields ending in `Paisa` are integers.
- Boolean names: `isActive`, `hasAccepted`, `canCancel`.

### Money

- Store paisa (`Int`).
- Use `src/lib/money.ts` for arithmetic and `formatNpr` for display.
- Never use `parseFloat` on money.
- Round commission once, at the ledger boundary, with `Math.round`.
- Tests cover zero, rounding, refunds and max values.

### Dates

- Store UTC; render `Asia/Kathmandu`.
- Use `src/lib/dates.ts`; no ad-hoc `new Date().toISOString()` in components.
- Slot boundaries are half-open `[start, end)`.
- Test the midnight and DST-free Nepal edge.

### Errors

- Domain errors use a typed `AppError` with a code.
- API errors: `{ error: { code, message, fieldErrors? } }`.
- Never expose stack traces or SQL.
- Log the cause server-side with a request id.

### React and Next

- Server Components by default; `"use client"` only for interaction.
- No data fetching in client components if a server component can do it.
- Use `loading.tsx`, `error.tsx` and `not-found.tsx` per route group.
- Use `next/image`; never a raw `<img>` for content images.
- Use `next/font`; no Google Fonts `<link>`.
- No `useEffect` for data that can be fetched on the server.

### Database

- Every list query has a limit and an index that supports it.
- Avoid N+1; use `include`/`select` deliberately.
- Transactions for booking creation, assignment, completion and settlement.
- No raw SQL unless Prisma cannot express it; parameterise.
- Migrations are forward-only and reviewed.

---

## 9. Design implementation rules

- Use only tokens from `src/design/tokens.ts`.
- Design at 390px first; check 360, 768, 1024, 1440.
- 44px minimum touch target; 48px for primary actions.
- Bottom nav for customer routes; hide on booking, track and legal pages.
- Use bottom sheets for mobile filters and confirmations.
- No hover-only information.
- Every form field has a visible label.
- Every async action has loading, success and error states.
- Every list has an empty state.
- Use `Price` for money, `Rating` for reviews, `Badge` for status.
- Respect `prefers-reduced-motion`.
- Check the longest string and a Nepali sample.
- Take screenshots before saying “done.”

---

## 10. API rules

- Base path `/api/v1`.
- Every route validates input with Zod.
- Every protected route calls a guard before data access.
- Every resource read checks ownership or role.
- Booking and payment creation require `Idempotency-Key`.
- Response shapes follow `03-architecture.md`.
- Rate limit public and auth routes.
- No Prisma calls in route handlers; call a feature service.
- No PII in URLs or logs.
- Document new endpoints in the architecture doc.

---

## 11. Git and commits

### Branches

```text
feat/m3-booking-flow
fix/m4-completion-code
chore/m0-ci
docs/m7-launch
```

### Commits

Conventional Commits, one logical change:

```text
feat(booking): add slot picker and idempotent create
fix(auth): invalidate OTP after five attempts
test(dispatch): cover concurrent accept
docs(design): add completion code component
chore(infra): add PM2 ecosystem config
```

- Never commit `.env`, keys, dumps or screenshots with PII.
- Squash merge to `main`.
- Delete the branch after merge.
- Do not commit generated `.next` or `node_modules`.

### Pull requests

Include:

- What changed and why.
- Screenshots at 390/768/1440 for UI.
- Test commands and results.
- Risk and rollback.
- Docs updated.

---

## 12. Context and memory

- The docs are the memory. Do not rely on a chat transcript.
- Read only the files the task touches; use `rg` to locate symbols.
- Do not paste the whole codebase into a prompt.
- Keep a short task note in the PR description, not in a hidden file.
- If a decision changes, update the ADR table in `03-architecture.md` and the relevant doc.
- At the end of a milestone, write a 10-line handoff in `docs/07-method.md` or the PR.

---

## 13. Model policy

| Work | Model class | Why |
|---|---|---|
| Architecture, schema, money, auth, security review | Strongest available | Mistakes are expensive |
| Feature implementation | Strong general model | Balance |
| Exploration, file finding, seed data, repetitive UI | Cheaper/fast model | Low risk, high volume |
| Final diff review | Strong model, fresh context | Catches blind spots |

- Never let a cheap model make a money, auth or migration decision alone.
- Use a fresh-context reviewer for any change touching `commission_ledger`, `sessions`, `otp_codes`, `payments` or KYC.
- Track spend per milestone; no silent runaway loops.

---

## 14. Escalation

Stop and ask a human when:

- A change touches money, commission, refunds or settlement.
- A change touches auth, sessions, OTP or roles.
- A change touches KYC storage or access.
- A migration drops or renames a column with data.
- A new dependency is proposed.
- A design direction or token changes.
- A requirement is ambiguous or conflicts with the PRD.
- Production is down or data may be lost.
- A test cannot be made to pass without weakening it.

Escalation format:

```text
Blocker:
Why it matters:
Options (2–3):
Recommendation:
What I need from you:
```

---

## 15. Forbidden actions

- `prisma db push` against production.
- `prisma migrate reset` outside local.
- `DROP TABLE`, `TRUNCATE`, or mass `DELETE` on financial tables.
- Editing or deleting `audit_log` or `commission_ledger` rows.
- Disabling RLS/role checks “temporarily.”
- Logging OTPs, tokens, phone numbers or full addresses.
- Committing secrets, `.env`, dumps or real KYC.
- Using real customer data in tests.
- Force-pushing `main`.
- Editing `frontend/` or `backend/` after the new app starts, except to archive.
- Shipping a screen without a mobile check.
- Adding a dependency to avoid writing 20 lines.

---

## 16. Review checklist

### Correctness

- [ ] The happy path works.
- [ ] The edge cases in the acceptance criteria work.
- [ ] Concurrent requests cannot double-book or double-settle.
- [ ] Money is integer paisa and rounded once.
- [ ] Status transitions respect the state machine.
- [ ] Authorization is checked server-side.

### Security

- [ ] No PII in logs or errors.
- [ ] Input validated with Zod.
- [ ] Ownership checked.
- [ ] Uploads constrained.
- [ ] Secrets not in client code.
- [ ] Rate limits on public/auth routes.

### UX

- [ ] 390px first; 768/1440 checked.
- [ ] Touch targets 44px+.
- [ ] Empty/loading/error/offline states.
- [ ] Keyboard and screen reader.
- [ ] No layout shift.
- [ ] Copy follows the tone.

### Maintainability

- [ ] Feature logic outside components.
- [ ] No duplicated money/date logic.
- [ ] No N+1 query.
- [ ] Tests cover the new branch.
- [ ] Docs updated.

---

## 17. Handoff format

End every task with:

```text
Task: <one line>
Changed: <files/areas>
Tests: <commands and results>
Screens: <390/768/1440 paths or notes>
Risk: <what could break>
Next: <the next task or decision>
```

Keep it short. The next agent should be able to continue without reading the chat.

---

**Related:** `07-method.md`, `08-build-prompt.md`, `09-skills.md`.
