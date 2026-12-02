# Sajilo Damak — Agent Entry Point

Damak-only services marketplace. Verified pros, fixed prices, phone OTP, a customer-held completion code, cash-first payment, 15% commission. Rebuilt as one **Next.js 16 App Router** app, **mobile-first** and **API-first** for future iOS/Android apps.

**Current state:** M0 (foundation), M1 (catalog), M2 (auth, account, addresses), M3 (booking, dispatch, track, worker jobs, dispatch queue), M4 (worker onboarding, KYC, availability, earnings, commission ledger), M5 (admin console, audit log, settlements, support) and M6 (flagged online payments, refunds, notification outbox, push, PWA, CSP, backup drill) are built at the repo root. M7 is not built. See `HANDOFF.md` for live status and gotchas. `frontend/` and `backend/` are the legacy Vite/Express app and must not be edited. Cutover happens in M7.

## Read first

1. `docs/01-prd.md`
2. `docs/02-design.md`
3. `docs/03-architecture.md`
4. `docs/05-security.md`
5. `docs/06-agents.md`
6. `docs/07-method.md`
7. `docs/08-build-prompt.md`
8. `docs/09-skills.md`

Read `docs/04-infrastructure.md` only for deploy, env, backups or VPS work.

## Non-negotiables

- Mobile first: 390px, 44px touch targets, bottom nav, no hover-only UI.
- API first: core flows use `/api/v1`; web and future apps share the contract.
- Money is integer paisa. Financial rows are append-only.
- Server is the source of truth for price, commission and booking status.
- Never log phone numbers, OTPs, addresses, tokens or KYC.
- No new dependency, schema change or design-token change without asking.
- No production access, production database, live SMS or live payments.
- Never delete or edit `commission_ledger`, `payments`, `settlements` or `audit_log`.
- Do not touch `frontend/` or `backend/`.
- Use design tokens; no hardcoded colours, spacing or copy.

## Commands (once scaffolded)

```bash
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
```

## Next.js 16

This is not the Next.js of older training data. Before using an unfamiliar API, read the relevant guide in `node_modules/next/dist/docs/`.

## Workflow

One milestone at a time from `docs/07-method.md`. Read the docs, write failing tests, implement the smallest complete change, verify at 390/768/1440, commit one logical change, and report:

```text
Task:
Changed:
Tests:
Screens:
Risk:
Next:
```

Stop and ask for anything touching money, auth, KYC, a destructive migration, a new dependency, a design direction change or production.

## Docs

- `docs/00-questionnaire.md` — discovery record and open questions
- `docs/01-prd.md` — product requirements
- `docs/02-design.md` — design system and experience
- `docs/03-architecture.md` — data, API, state machine
- `docs/04-infrastructure.md` — VPS, Neon, deploy, backups
- `docs/05-security.md` — threat model and controls
- `docs/06-agents.md` — full agent playbook
- `docs/07-method.md` — milestones and launch
- `docs/08-build-prompt.md` — copy-paste prompts
- `docs/09-skills.md` — skill catalog

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
