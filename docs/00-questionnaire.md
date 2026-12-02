# Sajilo Damak v2 — Discovery Interview

**Purpose:** settle the product, design, architecture and build method before a line of code is written.

**How to answer:** reply with only the IDs you want to change. Anything unanswered uses the recommended default.

> Example: `N2: descriptive; N3: trust; D3: Swiss trust; I1: upgrade the VPS; rest default.`
>
> If you trust the defaults, reply **"all defaults"** and I will write the nine docs with the decisions recorded above.

**Status:** interview closed · 14 decisions locked in round 1 · round-2 answers recorded · the nine docs are the source of truth.

---

## Round 2 answers

- **Name:** keep **Sajilo Damak** and the tagline for now. No rename before launch; revisit after traction.
- **Design references:** TaskRabbit, Fiverr, Thumbtack. Synthesise the best of all three; do not clone any of them.
- **VPS:** upgrade approved and will happen before production. Docs assume 2 vCPU / 4 GB / 40 GB.
- **Domain:** not decided. `sajilodamak.com` is the working domain in the docs.
- **Apps:** iOS and Android are planned. The system, API, tokens and UI must be app-ready from day one.
- **Priority:** mobile-first. Every screen is designed at 390px first, then tablet and desktop.

---

## Locked in round 1

| Area | Decision |
|---|---|
| Relationship to Pana | Separate product. Shared stack, design family and DMK ownership. No shared accounts or database. |
| Rebuild scope | Core MVP first, then parity. Old site stays live until cutover. |
| App location | Replace `frontend/` + `backend/` with one Next.js app at the repo root. |
| Brand | **Sajilo Damak** retained for now. Rename is a post-launch decision. |
| Geography | Damak only, wards 1–10. Multi-city schema hook, no UI. |
| Sign-in | Phone OTP first. Email optional. |
| Money | 15% commission, cash-first. eSewa/Khalti optional. |
| Existing data | Fresh database. Re-invite pros. No migration. |
| Hosting | Share Pana's VPS. Separate app, database and bucket. |
| Language | English now, Nepali-ready. |
| Design | New direction, not an evolution of the current pine/marigold look. |
| Components | Fresh Sajilo UI kit. Borrow patterns from Pana, no shared package. |
| Workflow | Docs + TDD, agent-built with human review gates. |
| Timeline | No fixed date. Milestone order matters more than calendar. |

**Known risk:** Pana currently runs on **1 vCPU / 2 GB RAM / 20 GB disk**. A second Next.js app, build cache, uploads and logs will not fit comfortably. The upgrade to **2 vCPU / 4 GB / 40 GB** is approved before production; the infra doc assumes it.

---

## How answers become docs

| Questions | Document |
|---|---|
| N, P, U, B, C | `01-prd.md` |
| D | `02-design.md` |
| A | `03-architecture.md` |
| I | `04-infrastructure.md` |
| S | `05-security.md` |
| G | `06-agents.md` |
| G, L | `07-method.md` |
| L | `08-build-prompt.md` |
| K | `09-skills.md` |

---

# N. Name, domain and brand

**N1 ⚑** Name language: Nepali word, English word, or coined word? [default: short Nepali word]

**N2 ⚑** Should the name describe the category (`sewa`, `ghar`, `care`) or be abstract like Pana? [default: abstract, with the category in the tagline]

**N3 ⚑** Naming direction:
- trust: Bharosa, Bishwas
- ease: Sahaj, Sajilo
- neighborly: Sathi, Aafno, Hami
- place: Damak, Nagar
- utility: Sewa, Kaam
[default: ease/trust; two syllables]

**N4** Keep "Damak" in the name, or only in the tagline and SEO? [answered: keep in the name — Sajilo Damak]

**N5 ⚑** Keep the tagline "Ramro Sewa, Sajilo Jeevan"? [default: keep]

**N6 ⚑** Is a `.com` required, or is `.com.np` acceptable? [default: `.com` preferred, `.com.np` bought defensively]

**N7** Annual domain budget? [default: under $60/year]

**N8** How visible is DMK Group? [default: footer credit and About page only]

**N9** Logo: wordmark, symbol, or both? [default: wordmark plus a simple geometric mark]

**N10** Devanagari lockup alongside Latin? [default: Latin primary, Devanagari secondary]

**N11** Voice: warm neighbor, professional concierge, or blunt utility? [default: warm, plain-spoken, no hype]

**N12** Maximum syllables for the name? [default: two]

**N13** Keep the current abstract logo mark? [default: no, new mark]

**N14** Keep the current green/marigold colour equity? [answered: no — new palette, brick accent]

**N15** Reserve the same handle on Facebook, Instagram, TikTok and WhatsApp? [default: yes]

**N16** Any names already in mind? [default: none]

---

# P. Product scope and MVP

**P1 ⚑** Confirm the core MVP list: browse, service detail, fixed-price booking, dispatch, worker accept, status flow, completion code, cash payment, reviews, admin. [default: yes]

**P2** Quotes/RFQ in MVP or parity? [default: parity]

**P3** Reschedule requests in MVP or parity? [default: parity]

**P4** Customer cancellation in MVP? [default: yes, one simple policy]

**P5** Reviews in MVP? [default: yes, after completion only]

**P6** Referrals and rewards in MVP or parity? [default: parity]

**P7** Assistant chat (rules + Gemini fallback) in MVP or parity? [default: parity]

**P8** PWA install and offline shell in MVP? [default: yes, low cost]

**P9** Web push notifications in MVP? [default: yes, booking status only]

**P10** Live tracking in MVP? [default: status timeline plus last-known map pin, no continuous GPS]

**P11** Support tickets in MVP, or WhatsApp/phone only? [default: simple form plus admin inbox]

**P12** Keep the Rs 5,000 quote-approval threshold? [default: yes]

**P13** Public worker profiles? [default: no; first name, rating and verified badge after assignment]

**P14** Who assigns a worker: platform or customer? [default: platform assigns; customer can request later]

**P15** Instant booking or request-then-confirm? [default: request; office confirms within 2 hours]

**P16** Catalog size at launch? [default: 6 categories, 12–15 services]

**P17** Launch categories? [default: electrical, plumbing, cleaning, appliance, painting, carpentry]

**P18** Add handyman/odd jobs? [default: later]

**P19** Emergency/same-day jobs? [default: later]

**P20** Recurring bookings or subscriptions? [default: no]

**P21** Multi-service cart in one booking? [default: no; one service per booking]

**P22** Tipping? [default: no]

**P23** Worker GPS check-in/check-out? [default: optional; status is the source of truth]

**P24** Before/after job photos? [default: parity]

**P25** Customer-uploaded photos for quotes? [default: parity]

**P26** Offline mode for workers? [default: no]

**P27** Admin on mobile? [default: responsive web, no separate app]

**P28** Bilingual service names and descriptions? [default: English now, fields ready for Nepali]

**P29** On-site inspection flow? [default: part of quotes, parity]

**P30** Materials: included in the price or billed separately? [default: separate; customer buys or approves]

**P31** Workmanship guarantee? [default: 7 days, admin discretion]

**P32** Service radius? [default: Damak wards 1–10 only]

**P33** Can a booking be made for someone else? [default: yes, contact name and phone]

**P34** Cancellation fee? [default: Rs 200 after the worker is en route]

**P35** No-show handling? [default: free rebook/refund, worker strike]

**P36** Dispute window after completion? [default: 48 hours]

**P37** Rating detail? [default: stars plus optional text]

**P38** Show ratings before booking? [default: no]

**P39** Repeat booking shortcut? [default: yes]

**P40** Guest browsing without an account? [default: yes; sign-in at booking]

---

# U. Roles, onboarding and flows

**U1** Roles: customer, worker, support, verification officer, admin, super-admin? [default: yes, six]

**U2** Which permissions can a sub-admin have? [default: verification, support, catalog, finance, read-only]

**U3** Worker onboarding steps: invite, phone verify, profile, documents, interview, activate? [default: yes]

**U4** Verification SLA? [default: 48 working hours]

**U5** Can a rejected worker reapply? [default: yes, after 30 days with new documents]

**U6** Can a suspended worker finish booked jobs? [default: no new jobs; existing jobs reassigned]

**U7** Availability model: weekly day toggle, time slots, or both? [default: weekly days plus start/end hours]

**U8** Worker capacity per slot? [default: one job per 2-hour window]

**U9** Can a worker see the full address before accepting? [default: ward and landmark only; full address after accept]

**U10** What does the customer see about the worker before confirmation? [default: first name, photo, rating, verified badge]

**U11** Mask phone numbers until the job starts? [default: yes; in-app contact only]

**U12** Can a worker cancel after accepting? [default: yes with reason; admin review after 2 cancellations/month]

**U13** Reassignment rule when a worker declines or times out? [default: next best worker, admin alerted after 2 failures]

**U14** Late arrival policy? [default: 15-minute grace, customer can cancel free after 30 minutes]

**U15** Start/end proof: status button, GPS, photo, or code? [default: status button plus completion code]

**U16** What if the customer loses the completion code? [default: resend by SMS; support can regenerate with audit]

**U17** Quote negotiation: one counter-offer or chat? [default: one counter-offer, then admin decision]

**U18** Escalation path for a bad job? [default: in-app report, support ticket, admin dispute]

**U19** Notification preferences per user? [default: booking-critical always on; marketing opt-in]

**U20** Self-serve account deletion? [default: yes, with financial-record retention]

**U21** Self-serve data export? [default: later, on request]

**U22** Accessibility target? [default: WCAG 2.2 AA]

---

# B. Business, money and settlement

**B1** Commission base: labour only, or labour plus materials? [default: labour only]

**B2** When the customer pays cash, who owes the 15%? [default: the worker]

**B3 ⚑** How is commission settled: prepaid wallet, weekly invoice, or deduction from online payments? [default: prepaid wallet plus weekly invoice]

**B4** What happens when commission is overdue? [default: new jobs blocked after 7 days]

**B5** Minimum payout? [default: Rs 500]

**B6** Payout schedule? [default: weekly, Friday]

**B7** Payout rail? [default: eSewa and bank transfer]

**B8** Online payments at launch? [default: eSewa and Khalti optional; cash is default]

**B9** Who bears the eSewa/Khalti fee? [default: platform]

**B10** Refund policy for online prepayment? [default: full before en route; partial after, admin decision]

**B11** Who keeps the cancellation fee? [default: worker if en route, platform if no-show]

**B12** Price changes after booking? [default: only with in-app customer consent]

**B13** Coupons or discounts? [default: no at launch]

**B14** Worker bonuses or incentives? [default: no at launch]

**B15** VAT/PAN invoicing? [default: no VAT yet; store PAN details for future]

**B16** Daily cash reconciliation report? [default: yes]

**B17** Commission ledger from day one? [default: yes, FIFO settlement]

**B18** Refund reserve or holdback? [default: no]

**B19** Commission rate by category? [default: default 15%, overridable per category]

**B20** Commission rate by worker? [default: overridable for founding pros]

**B21** Customer receipt: SMS, email, in-app, or all? [default: in-app plus SMS]

**B22** Worker penalties for no-show or late cancellation? [default: strike system, manual review]

**B23** Does the platform hold customer money at any point? [default: only online prepayments, never cash]

**B24** Payout KYC: bank details, citizenship, or both? [default: bank/eSewa plus citizenship]

---

# D. Design direction

**D1 ⚑** Share 3 sites or apps whose feel you want. [default: none; I propose three one-page directions]

**D2 ⚑** Should the design doc present three art directions to choose from, or commit to one? [default: three short directions, then one recommendation]

**D3 ⚑** Mood: quiet civic utility, neighbourhood premium, Swiss trust, editorial local, or warm tech? [default: quiet civic utility with a warm accent]

**D4** Density: airy marketing plus dense app, or consistently airy? [default: airy marketing, efficient app]

**D5** Theme: light only, dark only, or both? [default: light primary, dark after launch]

**D6** Palette: fresh, or keep green/marigold? [answered: fresh — warm paper, ink, brick]

**D7** Signal colour: marigold, vermilion, teal, or cobalt? [answered: brick/vermilion]

**D8** Type: Pana-family (Jakarta/Newsreader/Mono), or distinct? [default: distinct but compatible; grotesk headlines, serif accent, mono labels]

**D9** Devanagari pairing? [default: Mukta or Noto Sans Devanagari]

**D10** Homepage: search-first utility or story-first brand? [default: search-first hero, trust proof below]

**D11** Headline tone: functional or emotive? [default: functional plus one warm line]

**D12** Photography: real Damak pros/homes, stock, illustration, or none? [default: real local photos, one shoot]

**D13** Map prominence: hero map, service-area section, or tracking only? [default: service-area section plus tracking]

**D14** Icon style? [default: Lucide line icons]

**D15** Corners? [default: 10–12px, not pill]

**D16** Borders and shadows? [default: hairline borders, almost no shadow]

**D17** Motion? [default: subtle, 150–250ms, reduced-motion respected]

**D18** Customer mobile navigation? [default: bottom bar]

**D19** Booking flow? [default: three-step stepper]

**D20** Form style? [default: labels above, large touch targets, inline errors]

**D21** Trust signals? [default: verified pro, completion code, cash receipt, real review count]

**D22** Accessibility? [default: AA, keyboard and screen-reader checked]

**D23** Nepali typography test at launch? [default: yes, even with English UI]

**D24** Empty, loading and error states designed? [default: yes, part of the kit]

**D25** Admin design? [default: utilitarian, same tokens, denser tables]

**D26** Custom illustration? [default: none at launch]

**D27** UI kit delivery? [default: tokens, components, usage page; no Storybook]

**D28** How close to Pana's warm paper/editorial feel? [default: family resemblance, not a copy]

**D29** Logo usage rules? [default: clear space, minimum size, dark/light variants]

**D30** Performance budget? [default: LCP under 2.5s on 4G, CLS under 0.1]

**D31** Font loading? [default: next/font, self-hosted, swap, subset Latin + Devanagari]

**D32** Dark mode before or after launch? [default: after, tokens ready]

---

# A. Architecture and data

**A1** Stack: Next.js 16 App Router, TypeScript, Tailwind v4? [default: yes, match Pana]

**A2** Database: Prisma + Neon Postgres? [default: yes]

**A3** One Next app with public, customer, worker and admin routes? [default: yes]

**A4** Mutations: Server Actions, Route Handlers, or both? [default: Route Handlers for API, Server Actions for simple forms]

**A5** Validation: Zod at every boundary? [default: yes, Zod v4]

**A6** Auth: custom jose sessions like Pana, or a library? [default: custom jose plus DB-backed sessions]

**A7** Session revocation on password/phone change and admin ban? [default: yes]

**A8** OTP spec: 6 digits, 5 minutes, 5 attempts, hashed at rest? [default: yes]

**A9** OTP delivery: SMS only, or SMS plus email fallback? [default: SMS primary, email fallback]

**A10 ⚑** SMS provider: Sparrow SMS or Twilio? [default: Sparrow, Nepal sender ID]

**A11** One account per phone number? [default: yes]

**A12** Workers still invite-only? [default: yes, admin-created invite]

**A13** Reuse the current schema or redesign in Prisma? [default: redesign, keep proven fields and state names]

**A14** Booking states: keep the current nine? [default: keep, add `no-show` and `expired`]

**A15** Money as integer paisa? [default: yes, never float]

**A16** Commission ledger from day one? [default: yes, append-only]

**A17** Delete policy? [default: never delete financial rows; void with status]

**A18** Audit log for admin and financial actions? [default: yes, append-only]

**A19** IDs? [default: UUID v7]

**A20** Maps? [default: Leaflet + OpenStreetMap, no API key]

**A21** Geocoding? [default: pin drop plus landmark text, ward validated]

**A22** Realtime tracking? [default: SSE on the track page, polling fallback]

**A23** File storage? [default: Cloudflare R2 private, signed URLs]

**A24** Images? [default: Next/Image with R2 remote patterns]

**A25** Search? [default: Postgres full-text search; no external engine]

**A26** Caching? [default: ISR for catalog, dynamic for app]

**A27** i18n? [default: next-intl if routing is needed, otherwise a typed dictionary]

**A28** Feature flags? [default: DB settings table]

**A29** Background jobs? [default: PM2 cron plus scripts; no queue service]

**A30** Notifications? [default: in-app plus web push; SMS for OTP and booking-critical]

**A31** Tests? [default: node:test to match Pana]

**A32** E2E? [default: Playwright for booking, auth and payment flows]

**A33** API docs? [default: none; internal typed client]

**A34** Native mobile app? [default: PWA first; native only after traction]

**A35** Analytics? [default: Cloudflare Web Analytics, no extra server]

**A36** Error monitoring? [default: Sentry free plus `/api/health`]

**A37** Admin authentication? [default: same session plus TOTP MFA]

**A38** API shape? [default: REST-style Route Handlers, `/api/v1/...`]

**A39** Pagination? [default: cursor for lists, page numbers in admin]

**A40** Error format? [default: `{ error, code, fieldErrors? }`]

**A41** Logging? [default: structured JSON, request id, no PII]

**A42** Queue for SMS/email? [default: no queue; retry with a small outbox table]

---

# I. Infrastructure and operations

**I1 ⚑** Upgrade the shared VPS to 2 vCPU / 4 GB RAM / 40 GB disk? [default: yes, required]

**I2** Isolation on the shared VPS: separate Linux user `sajilo`, PM2 app, port 3001, nginx server block? [default: yes]

**I3** Separate Neon project in Singapore? [default: yes]

**I4** DNS and proxy through Cloudflare? [default: yes]

**I5** SSL: certbot like Pana, or Cloudflare origin certificate? [default: certbot]

**I6** Deploy: git pull, npm ci, build, PM2 restart? [default: yes]

**I7** CI: GitHub Actions for lint, typecheck and test on PR? [default: yes]

**I8** Staging: separate port plus Neon branch? [default: yes]

**I9** Backups: nightly `pg_dump`, local plus offsite, 14 days? [default: yes]

**I10** Upload backups: R2 versioning? [default: yes]

**I11** Uptime monitor? [default: UptimeRobot free]

**I12** Log rotation? [default: PM2 plus logrotate]

**I13** Secret storage: `.env` on server plus 1Password backup? [default: yes]

**I14** Transactional email? [default: Resend]

**I15** SPF, DKIM and DMARC for the sending domain? [default: yes]

**I16** SMS sender ID registration lead time? [default: start week 1]

**I17** eSewa/Khalti merchant onboarding lead time? [default: start week 1]

**I18** Rollback: keep the previous `.next` build? [default: yes, one-command rollback]

**I19** Maintenance mode page? [default: yes]

**I20** Alerts at 70% disk/RAM? [default: yes]

**I21** Deploy window? [default: any time, low traffic]

**I22** Monthly infra cost ceiling? [default: under $40/month excluding SMS]

**I23** Process manager: PM2 like Pana, or systemd? [default: PM2]

**I24** CDN for static assets? [default: Cloudflare, no separate CDN]

**I25** Disaster recovery: documented rebuild from git plus Neon restore? [default: yes, tested once]

---

# S. Security, privacy and trust

**S1** Threat model covers OTP abuse, payment fraud, KYC leak and admin takeover? [default: yes]

**S2** Admin MFA (TOTP) required? [default: yes]

**S3** RBAC: customer, worker, support, verification, admin, super-admin? [default: yes]

**S4** Session cookie: httpOnly, Secure, SameSite=Lax, 30-day rolling? [default: yes]

**S5** CSRF protection on mutations? [default: yes, origin check plus token]

**S6** Rate limits: OTP per phone/IP, login, booking and public API? [default: strict OTP, 10/min general]

**S7** Daily OTP cost cap? [default: yes, per phone, per IP and global]

**S8** KYC documents private, encrypted and served by signed URL? [default: yes]

**S9** PII encryption for phone and address? [default: app-level encryption for KYC, DB encryption for the rest]

**S10** Payment webhooks verified server-side with amount and signature? [default: yes]

**S11** Idempotency keys for payments and bookings? [default: yes]

**S12** Audit log immutable from the UI? [default: yes]

**S13** Retention: rejected KYC 90 days, financial 7 years, logs 30 days? [default: yes]

**S14** Account deletion anonymises PII but keeps financial records? [default: yes]

**S15** Privacy policy and consent aligned with Nepal's Privacy Act? [default: yes, lawyer-reviewed]

**S16** Cookie consent: essential only, no ad trackers? [default: yes]

**S17** Safety: report/block, masked contact, emergency contact? [default: report/block plus emergency contact]

**S18** Fraud controls: phone verification, admin review, collusion checks? [default: yes]

**S19** Upload validation: type, size, image re-encode? [default: yes; no antivirus at launch]

**S20** Security headers: HSTS, CSP, frame-ancestors, nosniff? [default: HSTS now, strict CSP before launch]

**S21** Dependency audit cadence? [default: weekly `npm audit` plus Dependabot]

**S22** Incident response owner and contact? [default: you plus Pana's admin]

**S23** Admin IP allowlist? [default: no, MFA is enough]

**S24** Pen test before launch? [default: internal OWASP checklist plus one external review]

**S25** Secrets never in git; `.env.example` only? [default: yes]

**S26** Encrypted backups? [default: yes, age or GPG]

**S27** Quarterly access review for admin accounts? [default: yes]

**S28** Vendor DPAs for Neon, R2, Resend and SMS? [default: accept standard terms, document them]

**S29** Marketing consent separate from transactional SMS? [default: yes]

**S30** Redact phone, address and OTPs from logs? [default: yes]

---

# C. Content, SEO and launch marketing

**C1 ⚑** Domain decided before design starts? [default: yes]

**C2** Indexable pages: home, services, categories, about, legal? [default: yes]

**C3** Worker profiles indexable? [default: no]

**C4** Per-ward landing pages? [default: later]

**C5** JSON-LD: LocalBusiness, Service, Review, Breadcrumb? [default: yes]

**C6** Blog or guides at launch? [default: no; three guides after launch]

**C7** About/team page? [default: yes, short and human]

**C8** Contact channels? [default: phone, WhatsApp and form]

**C9** Price display: exact NPR, "from", or quote? [default: exact for fixed, "from" for starting]

**C10** Copy tone: English with Nepali terms (sewa, ward, dai/didi)? [default: yes, lightly]

**C11** Review moderation policy? [default: publish verified reviews, hide PII]

**C12** OG images per service? [default: generated template]

**C13** Email templates? [default: receipt, confirmation, reminder, review request]

**C14** SMS templates? [default: OTP, confirmed, en route, completed]

**C15** Social proof numbers? [default: real numbers only; no fake counters]

**C16** Photo shoot for real pros and homes? [default: yes, one half-day in Damak]

**C17** FAQ content? [default: 8 questions from support history]

**C18** Sitemap and robots? [default: yes, generated]

---

# G. Agents, method and quality gates

**G1** Canonical instructions file: `AGENTS.md` with `CLAUDE.md` symlink? [default: yes]

**G2** Harness: OpenCode and Claude Code compatible? [default: yes]

**G3** Docs in `docs/`, linked from `AGENTS.md`? [default: yes]

**G4** TDD for logic/API, E2E for flows, visual checks for UI? [default: yes]

**G5** Definition of done: typecheck, lint, tests, screenshot, docs updated? [default: yes]

**G6** Commit after each task with Conventional Commits? [default: yes]

**G7** Branching: `main` plus short feature branches, squash merge? [default: yes]

**G8** Human review gate at every milestone? [default: yes]

**G9** Subagents: explorer, builder, reviewer, designer, QA? [default: yes]

**G10** Model policy: strong model for architecture/review, cheap for boilerplate? [default: yes]

**G11** Context rule: read the docs first, never re-paste the codebase? [default: yes]

**G12** Milestones: M0 scaffold, M1 catalog, M2 auth, M3 booking, M4 worker, M5 admin, M6 money, M7 polish? [default: yes]

**G13** Build one vertical slice first: browse → book → complete? [default: yes]

**G14** Seed a realistic Damak catalog and test users? [default: yes]

**G15** Visual checks: screenshots at 390px, 768px and 1440px per milestone? [default: yes]

**G16** Update docs whenever behaviour changes? [default: yes]

**G17** Agents never see production secrets? [default: yes, local/staging only]

**G18** Can an agent deploy? [default: no, human deploys]

**G19** Can an agent run migrations? [default: local and staging only]

**G20** Cost cap per milestone? [default: no cap, track spend]

**G21** Issue tracker? [default: GitHub Issues, one issue per task]

**G22** PR size limit? [default: under 400 changed lines where possible]

**G23** Agent autonomy: may choose libraries and schema? [default: architecture doc decides; agent asks before adding a dependency]

**G24** Escalation rule? [default: stop and ask when a change touches money, auth or KYC]

**G25** Test data: fake names and phones only? [default: yes]

**G26** Agent memory: `docs/` plus `AGENTS.md`, no hidden context? [default: yes]

---

# L. Build order and launch

**L1** Prompt format: one master prompt plus per-milestone prompts? [default: both]

**L2** First milestone scope: scaffold, tokens, catalog, auth shell? [default: yes]

**L3 ⚑** Launch criteria: 20 active pros, 6 categories, 50 completed test bookings? [default: yes]

**L4** Soft launch with 5 pros and 20 customers first? [default: yes]

**L5** Cutover from the old site: fresh domain, no data migration? [default: yes]

**L6** When is the old `frontend/` + `backend/` deleted? [default: after M7 passes and the old site is archived]

**L7** Beta users: friends/family or real customers? [default: 10 real customers]

**L8** Launch-week support? [default: you plus WhatsApp]

**L9** Rollback if launch fails? [default: old app kept deployable for 30 days]

**L10** Post-launch metrics: bookings, completion, dispute, repeat? [default: yes]

**L11** Marketing at launch: local Facebook groups, flyers, WhatsApp? [default: yes, small budget]

**L12** Worker recruitment: existing pros or new interviews? [default: existing verified pros first]

---

# K. Skills for the agent

**K1** Skills location: `.agents/skills/` canonical, `.claude/skills/` symlink? [default: yes]

**K2** Custom skills: booking-state-machine, money-ledger, otp-auth, nepal-payments, deploy-vps? [default: yes]

**K3** Reuse installed skills: frontend-ui-engineering, security-and-hardening, TDD, debugging? [answered: yes — full list in `09-skills.md` §5]

**K4** Design-review skill with screenshots? [answered: yes — `sajilo-design` + `web-design-guidelines` + screenshots]

**K5** Accessibility audit skill? [answered: yes — `a11y-audit` + `frontend-ui-engineering`]

**K6** Prisma migration skill? [default: yes]

**K7** Playwright flow skill? [default: yes]

**K8** SEO/content skill? [default: yes]

**K9** Skill format: `SKILL.md` plus references and scripts? [default: yes]

**K10** Test each skill on a small task before relying on it? [default: yes]

**K11** Share skills with Pana? [default: no; copy proven ones later]

**K12** Skill owner and review cadence? [default: you, after every milestone]

**K13** Version skills with the repo? [default: yes, no global installs]

**K14** Document what each skill must not do? [default: yes, especially money, auth and deploy]

---

## Answer shortcuts

- **"all defaults"** — I write all nine docs with the decisions recorded above and every default above.
- **"defaults except ..."** — list only the IDs you want to change.
- **"need options"** — I bring three concrete choices for that question before writing.
- **"hold"** — I write only `01-prd.md` and `02-design.md` until the rest is decided.

**The 14 blocking questions:** N1, N2, N3, N5, N6, P1, B3, D1, D2, D3, A10, I1, C1, L3 — and whether "all defaults" is acceptable.
