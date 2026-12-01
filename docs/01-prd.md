# 01 — Product Requirements Document

**Product:** Sajilo Damak  
**Version:** 2.0 — Next.js reboot  
**Status:** Build-ready draft  
**Owner:** DMK Group  
**Last updated:** 1 December 2026

---

## 1. Summary

Sajilo Damak is a **Damak-only services marketplace** for verified home-service professionals. Customers browse fixed-price services, book a two-hour slot, and get a vetted pro. Every job closes with a customer-held completion code. Payment is cash on completion by default, with eSewa and Khalti as optional prepayments. The platform earns a **15% commission** on labour.

The v2 rebuild replaces the Vite/React + Express codebase with one **Next.js 16 App Router** application. The product is designed **mobile-first** and **API-first** so the same backend can serve a PWA now and native iOS/Android apps later.

The working brand stays **Sajilo Damak** and the tagline **“Ramro Sewa, Sajilo Jeevan.”** A rename is a post-launch decision, not a blocker.

---

## 2. Problem

Finding a reliable electrician, plumber or cleaner in Damak is still a WhatsApp-and-referral process:

- **Price uncertainty.** Customers do not know what a job should cost until the worker arrives.
- **Trust gap.** Anyone can claim to be a professional; documents and references are rarely checked.
- **No accountability.** No-shows, unfinished work and price changes have no neutral record.
- **Fragmented discovery.** Recommendations live in Facebook groups and personal contacts, not in a searchable catalog.
- **Cash-only friction.** Online payment is optional at best; commission collection is manual.

The current Sajilo Damak already proves the model: invite-only pros, fixed prices, completion codes, a commission ledger and cash settlement. The reboot fixes the experience, the mobile performance and the technical foundation.

---

## 3. Vision

> **Book a verified pro in under 90 seconds. Know the price before you book. Release the job only when it is done.**

The product should feel like a calm utility, not a crowded gig marketplace. Trust is the feature: verified people, transparent prices, a code the customer controls, and a record that cannot be rewritten.

---

## 4. Positioning

| | TaskRabbit | Fiverr | Thumbtack | **Sajilo Damak** |
|---|---|---|---|---|
| Model | Hourly task booking | Gig marketplace | Local lead generation | **Fixed-price local booking** |
| Supply | Open application | Open marketplace | Open pro network | **Invite-only, document-verified** |
| Price | Hourly estimate | Seller packages | Quote requests | **Published price before booking** |
| Geography | Cities | Global | Local | **Damak wards 1–10 only** |
| Trust | Reviews, background checks | Reviews, levels | Reviews, pro profiles | **Verification + completion code + audit trail** |
| Payment | Card | Card | Quote | **Cash-first, eSewa/Khalti optional** |

**Sajilo is not:** a bidding marketplace, a directory, a classifieds board, or a national gig platform.

**Sajilo is:** the trusted local service layer for one city, with a curated supply and a price the customer can see.

---

## 5. Goals and non-goals

### Goals for the first 90 days

| Goal | Target |
|---|---|
| Active verified pros | 20 |
| Live categories | 6 |
| Completed bookings | 50 in the first 60 days |
| Average rating | 4.7+ |
| Cancellation rate | under 5% |
| Repeat rate within 90 days | 40% |
| Mobile booking completion | under 3 minutes median |
| Home LCP on 4G | under 2.5s |
| Support first response | under 2 hours during office hours |

### Non-goals for launch

- Nationwide coverage or multi-city UI.
- Open worker signup.
- Bidding or reverse auctions.
- Native iOS/Android apps at launch (PWA first, apps next).
- Subscriptions, memberships or advertising.
- Selling materials or products.
- Financing, wallets, escrow or stored value.
- A public worker directory.
- AI-generated pricing.

---

## 6. Personas

### 6.1 Customer — “Sita”, 38, homeowner, Damak

- Books on an Android phone, often on mobile data.
- Uses Facebook and WhatsApp daily; pays cash.
- Worries about safety, price surprises and no-shows.
- Wants a clear price, a real person, and a number to call if something goes wrong.

**Job to be done:** “When something at home breaks, I want a verified person at a known price without asking five neighbours.”

### 6.2 Worker — “Ram”, 34, electrician, Damak

- Skilled, known locally, not a web-native user.
- Works from a mid-range Android phone; prefers Nepali but can read simple English.
- Wants steady jobs, clear addresses and weekly payouts.
- Does not want to chase customers for payment or argue about price.

**Job to be done:** “When I have a free slot, I want a job that is already priced and confirmed, so I can just do the work.”

### 6.3 Office admin — “Mina”, operations

- Assigns jobs, handles reschedules and disputes.
- Verifies workers and documents.
- Reconciles cash and commission.
- Needs a fast desktop console and a usable phone view.

### 6.4 Verification officer

- Reviews citizenship, identity and trade evidence.
- Needs a queue, document viewer, notes and an audit trail.
- Cannot see payment or customer data beyond what verification requires.

### 6.5 Support agent

- Handles tickets, cancellations and refunds within policy.
- Needs booking context, event history and a way to escalate.

---

## 7. Jobs to be done

| Actor | Job | Success looks like |
|---|---|---|
| Customer | Find a trusted pro for a known problem | Price and next slot visible in under 30 seconds |
| Customer | Book without a phone call | Confirmation within 2 hours, no back-and-forth |
| Customer | Know the job is done properly | Completion code only shared after inspection |
| Customer | Resolve a problem | Support sees the full booking history |
| Worker | Get a priced job near home | Offer with address, time and payout |
| Worker | Get paid without chasing | Cash collected; commission ledger clear |
| Admin | Keep supply and demand balanced | Unassigned queue empty; no double bookings |
| Admin | Trust the money | Every commission row traceable to a booking |
| Verification | Approve only real pros | Documented decision and audit log |

---

## 8. Product principles

1. **Price before prose.** The price and duration are visible before the description.
2. **One thumb.** Every customer flow works at 390px with one hand.
3. **Trust is concrete.** “Verified” means a named check, not a badge graphic.
4. **The customer closes the job.** The completion code is the source of truth.
5. **Cash is a first-class payment method.** The ledger must work without online payments.
6. **No dead ends.** Every empty, error and offline state offers a next action.
7. **The API is the product.** Web and future apps consume the same contract.
8. **Nepali-ready, not Nepali-later.** Copy, fonts and number formats are structured for translation.
9. **Quiet over loud.** No fake urgency, no invented counters, no dark patterns.
10. **One city, done well.** Damak depth beats national breadth.

---

## 9. Scope

### 9.1 MVP — build first (M0–M6)

| Area | Included |
|---|---|
| Discovery | Home, search, categories, service list, service detail, SEO |
| Accounts | Phone OTP, profile, addresses, consent |
| Booking | Fixed-price booking, slot picker, ward/landmark, confirmation |
| Dispatch | Eligibility, ranking, offers, reassignment, admin override |
| Worker | Invite onboarding, documents, verification, availability, jobs, status, earnings |
| Completion | Customer-held completion code, cash payment, receipt |
| Reviews | One verified review per completed booking |
| Notifications | In-app, web push, SMS for OTP and booking-critical events |
| Admin | Dashboard, bookings, workers, catalog, finance, support, settings, audit |
| PWA | Installable shell, offline catalog, push |
| Platform | API-first, mobile tokens, app-ready tokens and components |

### 9.2 Parity — before cutover (M7)

| Area | Included |
|---|---|
| Quotes | Request, inspect, quote, compare, approve |
| Reschedule | Customer and worker requests, admin approval |
| Rewards | Points per completed booking, redemption |
| Referrals | Referral code, bonus on first completed booking |
| Assistant | Rules-based answers with optional AI fallback and caps |
| Photos | Before/after job photos, quote photos |
| Online payments | eSewa and Khalti, verified webhooks, refunds; built behind a flag in M6, enabled after a live test in M7 |
| Support | Ticket threads, attachments, canned replies |
| Polish | Performance, accessibility, SEO, analytics, load test |

### 9.3 Later

- Native iOS and Android apps (Expo/React Native, same API).
- Multi-city and multi-zone expansion.
- Emergency/same-day dispatch.
- Handyman and odd-job category.
- Recurring bookings and maintenance plans.
- Materials procurement.
- Worker training and certification.
- Loyalty beyond simple rewards.
- Nepali UI as the default.

---

## 10. Core flows

### 10.1 Customer — fixed-price booking

```text
Home / search
  → Service detail (price, duration, what is included)
  → Choose date + 2-hour slot
  → Address (ward 1–10, landmark, pin)
  → Review price, payment method, terms
  → Request booking
  → Confirmation within 2 hours (SMS + in-app)
  → Track status: confirmed → en route → in progress
  → Worker finishes and asks for completion code
  → Customer inspects, shares 4-digit code
  → Job completed; cash paid; receipt and review prompt
```

**Target:** under 90 seconds for a returning customer; under 3 minutes for a first-time customer.

### 10.2 Customer — quote request (parity)

```text
Service detail (inspection/quote)
  → Describe job + photos
  → Preferred visit window
  → Admin reviews and schedules inspection
  → Quote issued with line items
  → Customer approves or declines
  → Booking created from the quote
```

### 10.3 Worker — job day

```text
Offer (15 min to accept)
  → Accept / decline with reason
  → Job details: service, slot, ward, landmark, payout
  → En route
  → Start job
  → Finish → request completion code
  → Enter code → completed
  → Commission ledger updated; payout scheduled
```

### 10.4 Admin — dispatch

```text
Unassigned queue
  → Open booking
  → See eligible pros (verified, service, ward, availability)
  → Offer / assign manually
  → If no acceptance in 15 min, next pro
  → After 3 failures, escalate to office
```

### 10.5 Admin — verification

```text
Invite worker
  → Worker accepts, verifies phone, completes profile
  → Uploads citizenship + selfie + optional trade proof
  → Verification queue
  → Approve / reject with notes
  → Activate → eligible for dispatch
```

---

## 11. Functional requirements

### 11.1 Home and discovery

- Search by service name, category and common Nepali/English terms.
- Category chips for the six launch categories.
- “Popular in Damak” service cards with price, duration and rating.
- Trust strip: verified pros, fixed price, completion code, cash receipt.
- Service-area section with a map and ward list.
- Real reviews only; no invented counters.
- Mobile: search field above the fold; sticky bottom nav.

**Acceptance**
- Given a cold visit on a 4G phone, when the home loads, then LCP is under 2.5s and the search field is usable without scrolling.
- Given an unknown query, when search runs, then an empty state suggests categories and support.
- Given a service card, when tapped, then the service detail opens with price and next available slot.

### 11.2 Service detail

- Name, category, description, price model, base price, duration.
- Included, excluded and required items.
- Verified-pro count for the service.
- Sticky “Book this service” on mobile; sidebar on desktop.
- SEO metadata and `Service` JSON-LD.

**Acceptance**
- Given a fixed-price service, when the customer taps Book, then the booking stepper opens with the service pre-selected.
- Given a starting-price service, when displayed, then the label says “From Rs X” and the final price is confirmed before completion.
- Given a quote-only service, when tapped, then the quote request flow opens (parity).

### 11.3 Authentication

- Phone number is the identity; email is optional.
- OTP: 6 digits, 5-minute expiry, 5 attempts, 60-second resend.
- Consent to terms and privacy at first sign-in.
- Admin accounts require TOTP MFA.
- Web sessions: httpOnly cookie, 30-day rolling, revocable.
- Mobile: short-lived access token + rotating refresh token (architecture doc).

**Acceptance**
- Given a valid phone, when OTP is requested, then an SMS is sent and the code is stored hashed.
- Given 5 wrong attempts, when the 6th is tried, then the code is invalidated and a new request is required.
- Given a banned account, when OTP is verified, then access is denied with a support path.
- Given a successful web login, when the browser closes, then the session remains valid until expiry or revocation.

### 11.4 Addresses and serviceability

- Address book with label, ward, street/landmark, pin.
- Ward must be 1–10; outside Damak is rejected with a clear message.
- Default address; edit and delete.
- Customer can book for someone else with contact name and phone.

**Acceptance**
- Given ward 11, when saved, then the form shows “Outside our service area” and does not submit.
- Given a saved address, when booking, then it can be selected in one tap.
- Given a booking for someone else, when the pro arrives, then the alternate contact is visible.

### 11.5 Booking

- Three steps: service → schedule/address → review/confirm.
- Slots are two-hour windows, 8am–6pm, Monday–Saturday (Sunday optional).
- Minimum lead time: 2 hours; same-day allowed until 16:00.
- Payment method: cash default; eSewa/Khalti optional (parity).
- Estimate shown in NPR; money stored in paisa.
- Terms and cancellation policy linked before submit.
- Idempotent submission: double-tap does not create two bookings.

**Acceptance**
- Given an unavailable slot, when the customer selects it, then the slot is disabled with a reason.
- Given a successful request, when the customer returns, then the booking is visible with status “Waiting for confirmation.”
- Given two rapid submits with the same idempotency key, when processed, then exactly one booking exists.
- Given a booking outside the service area, when submitted, then it is rejected before payment.

### 11.6 Dispatch and assignment

- Eligible workers: active, verified, service-trained, available, in the ward, no overlapping booking, under the daily cap.
- Ranking: rating, completion count, fairness (least recently assigned), distance if available.
- Offer to the top worker for 15 minutes; decline or timeout moves to the next.
- Three failures escalate to the admin queue.
- Admin can assign any eligible worker with an audit note.
- Row-level locking prevents double assignment.

**Acceptance**
- Given two bookings for the same worker and slot, when dispatch runs, then only one is assigned.
- Given a decline, when the next worker is offered, then the booking event records the decline.
- Given no eligible worker, when dispatch exhausts the list, then the admin sees an unassigned alert.

### 11.7 Worker job flow

- Accept or decline with a reason.
- See service, slot, ward, landmark, customer note, payout and commission.
- Status: en route → in progress → awaiting confirmation → completed.
- Request completion code; enter the code the customer shares.
- Cannot complete without the correct code; support can override with audit.
- Earnings show gross, commission and net.

**Acceptance**
- Given a wrong completion code, when submitted, then the job stays open and attempts are logged.
- Given a correct code, when submitted, then the booking is completed and the commission ledger is written in the same transaction.
- Given a job in progress, when the worker closes the app, then the status is preserved.

### 11.8 Reviews

- One review per completed booking, within 14 days.
- Stars 1–5, optional text, no PII.
- Published after moderation; worker can reply once (parity).
- Verified badge on the review.

**Acceptance**
- Given a cancelled booking, when the customer opens the booking, then no review action is shown.
- Given a duplicate review, when submitted, then it is rejected.
- Given a review with a phone number, when moderated, then it is hidden or redacted.

### 11.9 Notifications

| Event | In-app | Web push | SMS |
|---|---|---|---|
| OTP | — | — | Yes |
| Booking requested | Yes | Yes | Yes |
| Worker assigned | Yes | Yes | Yes |
| En route | Yes | Yes | Yes |
| Completion code | Yes | Yes | Yes |
| Completed / receipt | Yes | Yes | Yes |
| Review request | Yes | Yes | No |
| Support reply | Yes | Yes | No |
| Marketing | Opt-in | Opt-in | No |

- User can mute non-critical push.
- SMS templates are short, English, with Nepali terms where useful.
- Outbox retries three times; failures appear in the admin log.

### 11.10 Admin console

- Dashboard: today’s bookings, unassigned, in-progress, completed, disputes, commission due.
- Bookings: filter, search, detail, events, assign, reschedule, cancel, refund, complete with override.
- Workers: invites, profiles, documents, verification queue, suspension.
- Catalog: categories, services, prices, duration, active state.
- Finance: commission ledger, settlements, payouts, cash reconciliation, export.
- Support: tickets, messages, canned replies, escalation.
- Settings: platform fee, quote threshold, service area, notification caps.
- Audit: filter by actor, entity, date.
- Roles: super-admin, admin, verification, support, finance, read-only.

**Acceptance**
- Given a support agent, when they open finance, then the page is hidden and the API rejects the request.
- Given a manual completion, when saved, then an audit entry records the actor and reason.
- Given a settlement, when posted, then FIFO ledger rows are marked settled and the total cannot exceed what is owed.

### 11.11 Worker onboarding

- Admin creates an invite with name, phone and service.
- Worker accepts via OTP, completes profile, uploads documents.
- Verification officer reviews; approve/reject with notes.
- Activation requires verified documents and a payout account.
- Rejected workers can reapply after 30 days.
- Suspension blocks new jobs but preserves history.

### 11.12 PWA and mobile

- Installable manifest, icons, theme colour, offline shell.
- Cached catalog and last booking; no offline booking submission.
- Push permission requested after the first booking, not on landing.
- Safe-area insets on iOS.
- 44px minimum touch targets.
- No hover-only actions.
- Camera/file upload for documents and photos.

### 11.13 SEO and content

- Indexable home, category, service, about and legal pages.
- `LocalBusiness`, `Service`, `Review`, `BreadcrumbList` JSON-LD.
- Sitemap and robots generated.
- Canonical URLs, OG images per service.
- No indexable worker profiles at launch.

---

## 12. Business rules

| Rule | Value |
|---|---|
| Commission | 15% of labour, configurable per category/worker |
| Commission base | Labour only; materials excluded |
| Cash commission | Worker owes the platform; settled by wallet/invoice |
| Commission due | 7 days after completion; new jobs blocked when overdue |
| Settlement | Weekly, Friday; minimum Rs 500; eSewa/bank |
| Quote approval | Quotes above Rs 5,000 require admin approval (parity) |
| Cancellation | Free before en route; Rs 200 after en route |
| No-show | Full refund/credit; worker strike; review |
| Dispute | 48 hours after completion |
| Review window | 14 days after completion |
| Service area | Damak wards 1–10 |
| Slots | 2-hour windows, 8am–6pm, Mon–Sat |
| Lead time | 2 hours; same-day until 16:00 |
| Capacity | One job per worker per slot |
| Completion code | 4 digits, hashed, customer-held |
| Currency | NPR display, paisa storage |
| Payout hold | None; refunds handled from platform balance |

---

## 13. Booking state machine — summary

```text
requested
  → awaiting-worker
  → confirmed
  → en-route
  → in-progress
  → awaiting-confirmation
  → completed

Any active state → cancelled (customer/admin, policy applies)
completed → disputed (customer, within 48 hours)
confirmed / en-route → no-show (worker or customer)
requested / awaiting-worker → expired (no assignment)
```

The full transition table, actors and invariants live in `03-architecture.md`.

---

## 14. Roles and permissions

| Capability | Customer | Worker | Support | Verification | Admin | Super-admin |
|---|---|---|---|---|---|---|
| Browse catalog | Yes | Yes | Yes | Yes | Yes | Yes |
| Book a service | Yes | No | No | No | No | No |
| See own bookings | Yes | Assigned | All | No | All | All |
| Accept/decline jobs | No | Yes | No | No | No | No |
| Enter completion code | No | Yes | Override | No | Override | Override |
| Review | Yes | No | No | No | No | No |
| Verify workers | No | No | No | Yes | Yes | Yes |
| Refund | No | No | Policy | No | Yes | Yes |
| Settle commission | No | No | No | No | Finance | Yes |
| Edit catalog | No | No | No | No | Yes | Yes |
| Edit roles | No | No | No | No | No | Yes |
| View audit log | No | No | No | Own | Yes | Yes |

---

## 15. Mobile-first and future-app requirements

These are product requirements, not implementation details.

1. **390px is the design width.** Every screen is designed and tested there first.
2. **App-like navigation.** Bottom nav for customers; tabbed job dashboard for workers; no deep hamburger menus.
3. **API-first.** Every core flow has a versioned API contract. Web and mobile use the same contract.
4. **Token parity.** Colours, type, spacing and radii exist as platform-neutral tokens, not only CSS variables.
5. **Auth parity.** Phone OTP works for web cookies and mobile bearer tokens. No web-only session assumptions.
6. **Push parity.** Notification payloads are provider-neutral; web push now, FCM/APNs later.
7. **Deep-link map.** Booking, service, track and invite URLs have a stable scheme.
8. **Offline honesty.** The app shows what is cached and never pretends a write succeeded offline.
9. **Store readiness.** No prohibited payment flows, no hidden account deletion, no misleading permissions.
10. **Shared vocabulary.** Status names, error codes and money formats are identical across web and apps.

---

## 16. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | LCP < 2.5s on 4G; INP < 200ms; CLS < 0.1; first-load JS < 300KB for app routes |
| Availability | 99.5% monthly, excluding announced maintenance |
| Scale (year 1) | 2,000 users, 300 bookings/month, 50 concurrent users |
| Security | OWASP Top 10 reviewed; OTP abuse controls; signed payment webhooks |
| Privacy | Nepal Privacy Act alignment; consent; retention; deletion |
| Accessibility | WCAG 2.2 AA; keyboard; screen reader; reduced motion |
| i18n | English now; Nepali strings and fonts ready; NPR formatting |
| SEO | Indexable catalog; structured data; sitemap |
| Observability | Health endpoint, structured logs, Sentry, uptime monitor |
| Backups | Neon PITR + nightly dump; restore tested before launch |
| Browser support | Last two versions of Chrome, Safari, Firefox, Edge; Android 10+ |
| Device support | 360px Android, iPhone SE, 390px iPhone, tablets, desktop |

---

## 17. Analytics

Privacy-friendly, no PII, no ad trackers. Events:

`home_view`, `search`, `category_view`, `service_view`, `booking_started`, `booking_step_view`, `booking_submitted`, `booking_confirmed`, `worker_assigned`, `job_started`, `job_completed`, `completion_code_failed`, `review_submitted`, `otp_requested`, `otp_verified`, `support_opened`, `pwa_installed`, `install_prompt_shown`.

Properties: service id, category id, ward, status, duration bucket, device class. Never phone, name, address or OTP.

---

## 18. Success metrics

| Dimension | Metric | Target |
|---|---|---|
| Demand | Booking requests per week | 25 by day 60 |
| Conversion | Service view → booking request | 8%+ |
| Supply | Verified pros accepting jobs | 20 |
| Quality | Average rating | 4.7+ |
| Reliability | Completion rate | 90%+ |
| Reliability | No-show rate | under 2% |
| Retention | Repeat within 90 days | 40% |
| Speed | Median booking time | under 3 min |
| Support | First response | under 2h |
| Finance | Commission collected within 7 days | 95% |
| Technical | Error rate | under 0.5% |
| Technical | LCP p75 | under 2.5s |

---

## 19. Launch criteria

The old site can be replaced only when all of these are true:

- [ ] 20 verified, active pros across 6 categories.
- [ ] 12–15 live services with correct prices and durations.
- [ ] 50 completed test bookings across all categories.
- [ ] Completion-code flow tested with 10 real customers.
- [ ] Cash reconciliation closes for 4 consecutive weeks.
- [ ] OTP delivery rate above 95% in Nepal.
- [ ] Payment sandbox and one live small transaction (if online is enabled).
- [ ] Security checklist signed off; admin MFA enabled.
- [ ] Backups restored successfully in a drill.
- [ ] Uptime monitor and Sentry live.
- [ ] Legal pages, refund policy and privacy policy published.
- [ ] Support rota and WhatsApp number live.
- [ ] 5 moderated usability sessions passed.
- [ ] Lighthouse mobile performance 85+ on home and service detail.
- [ ] Old app archived and rollback tested.

---

## 20. Risks and assumptions

| Risk | Impact | Mitigation |
|---|---|---|
| Supply is harder than demand | No jobs | Recruit 20 pros before launch; founding-pro commission rate |
| Cash commission collection | Revenue leak | Prepaid wallet, weekly invoice, block after 7 days |
| OTP SMS cost or failure | No sign-in | Rate limits, daily caps, email fallback, provider monitoring |
| Shared VPS runs out of memory | Outage | Upgrade to 2 vCPU/4GB; PM2 memory cap; build one app at a time |
| Online payment onboarding is slow | Fewer prepayments | Cash-first launch; eSewa/Khalti as parity |
| Domain or brand decision blocks launch | Delay | Use `sajilodamak.com` as working domain; final domain before M7 |
| App scope creeps into web build | Delay | PWA now; native app is a separate milestone after launch |
| Pro fraud or collusion | Trust damage | Phone verification, document checks, admin review, audit |
| Price disputes | Refunds | Price change requires in-app consent; quote approval threshold |
| Shared VPS security incident | Both products affected | Separate user, secrets, DB, bucket; firewall; least privilege |

**Assumptions**

- There is no production data worth migrating.
- The existing verified pros can be re-invited.
- Cash remains the dominant payment method at launch.
- One full-time developer plus agents can build the MVP.
- The office can confirm bookings within 2 hours on launch days.
- The domain will be chosen before the parity milestone.

---

## 21. Open questions

| # | Question | Owner | Needed by |
|---|---|---|---|
| 1 | Final domain and `.com` / `.com.np` | DMK | M7 |
| 2 | Resolved: cash at launch; online built in M6, enabled after a live test in M7 | DMK | — |
| 3 | Sunday service? | Operations | M3 |
| 4 | Exact cancellation fee split | Operations | M3 |
| 5 | Masked calling or phone reveal after accept? | Security | M3 |
| 6 | Photo shoot date and consent | Marketing | M1 |
| 7 | Nepali launch copy or English-only? | DMK | M7 |
| 8 | Native app target (Expo vs separate) | Engineering | Post-launch |

---

## 22. Release plan

| Phase | Scope | Gate |
|---|---|---|
| **M0–M2** | Foundation, catalog, auth | Internal demo on staging |
| **M3–M4** | Booking, dispatch, worker, completion | 10 test bookings with staff |
| **M5–M6** | Admin console, payments, notifications, PWA | Settlement, reconciliation and security review |
| **M7** | Parity features, polish, load test, cutover | Launch criteria above |
| **Post-launch** | Native apps, Nepali, multi-city | Traction and retention |

---

**Related documents:** `02-design.md`, `03-architecture.md`, `04-infrastructure.md`, `05-security.md`, `06-agents.md`, `07-method.md`, `08-build-prompt.md`, `09-skills.md`.
