# 02 — Design System and Experience

**Product:** Sajilo Damak  
**Direction:** Warm Utility  
**Status:** Build-ready  
**Last updated:** 1 December 2026

---

## 1. Design brief

Sajilo Damak should feel like a **trusted local utility**: warm enough for a neighbourhood, precise enough for money and bookings, and fast enough to use on a mid-range Android phone on mobile data.

The name and tagline stay. The visual language is new: a warm paper/ink palette with one brick accent, a new type system, and an app-first interaction model.

**One-line test:** if a first-time customer opens the site on a phone, they should know within five seconds what Sajilo does, what it costs, and why the pros are safe.

---

## 2. Reference analysis

The three references solve different parts of the problem. We take the best of each and reject the parts that do not fit a curated, fixed-price, single-city marketplace.

**Reference links:** [TaskRabbit](https://www.taskrabbit.com) · [Thumbtack](https://www.thumbtack.com) · [Fiverr](https://www.fiverr.com). Review their home, service detail and booking entry at 390px; borrow structure, not visuals.

### TaskRabbit — borrow the warmth and the search-first entry

**Borrow**
- Human, friendly tone; real people rather than abstract “professionals.”
- A single, obvious search entry: “What do you need help with?”
- Simple category framing and transparent starting prices.
- Trust explained in plain language, not badge soup.

**Avoid**
- Generic stock photography that could be any city.
- Hourly pricing that makes the final bill uncertain.
- A visual language that feels imported rather than local.

### Thumbtack — borrow the local clarity and app-like structure

**Borrow**
- Location is part of the product, not a setting.
- Category → service → local availability is easy to scan.
- Cost guidance and “what affects the price” explanations.
- A clean, mobile-first layout with a strong sense of place.

**Avoid**
- Lead-generation friction where the customer waits for multiple quotes for a simple fixed-price job.
- A quote-first model for work that already has a known price.
- Too many competing CTAs on one screen.

### Fiverr — borrow the scanability, reject the marketplace noise

**Borrow**
- Service cards that communicate price, scope and proof at a glance.
- Strong search, filters and category navigation.
- Clear package structure: what is included, what is not.
- Reviews placed close to the decision.

**Avoid**
- Dense badge walls, countdowns and race-to-the-bottom signals.
- A seller-marketplace feel where the customer has to compare dozens of strangers.
- Visual clutter that slows down a simple booking.

### The synthesis

> **TaskRabbit’s warmth, Thumbtack’s local clarity, Fiverr’s scanability — with fixed prices and invite-only pros.**

Sajilo is calmer than Fiverr, more local than TaskRabbit, and more decisive than Thumbtack.

---

## 3. Direction: Warm Utility

### 3.1 What it is

- **Warm:** paper-toned surfaces, warm ink, brick accents, real local photography, plain language.
- **Utility:** price and time are the loudest elements; every screen has one primary action; no decorative noise.
- **Mobile-native:** bottom navigation, bottom sheets, sticky CTAs, thumb-sized controls, safe-area handling.
- **App-ready:** tokens and components map cleanly to React Native later.

### 3.2 What it is not

- Not a luxury editorial site. Pana owns that territory.
- Not a discount marketplace. No countdowns, fake scarcity or badge walls.
- Not a directory. There is always a price and a next action.
- Not a clone of TaskRabbit, Fiverr or Thumbtack.

### 3.3 Design pillars

1. **Price first.** The price is the largest number on a service card.
2. **One decision per screen.** One primary action, one obvious next step.
3. **Proof, not promises.** “Invited, document-checked, reviewed” beats “100% trusted.”
4. **Thumb reach.** Primary actions sit in the lower third on mobile.
5. **Calm density.** Enough information to decide, no more.
6. **Local texture.** Damak place names, real pros, NPR formatting, Nepali terms.
7. **Fast by design.** No hero video, no heavy carousel, no layout shift.

---

## 4. Brand

| Element | Decision |
|---|---|
| Name | **Sajilo Damak** (retained for now) |
| Tagline | **Ramro Sewa, Sajilo Jeevan** |
| Brand promise | Verified pros. Fixed prices. A code you control. |
| Personality | Warm, capable, plain-spoken, locally rooted |
| Voice | Short sentences. No hype. Nepali terms where natural. |
| Logo | Refreshed wordmark + the existing स mark simplified; old logo remains until sign-off |
| Colour equity | New palette: warm paper, warm ink, brick accent. The old pine/marigold is retired. |
| Typography | New system (below), not the current Fraunces editorial pairing |
| DMK Group | Footer credit and a short About mention; not in the main navigation |

The name should live in one config file (`src/config/brand.ts`) so a future rename does not require a string hunt.

---

## 5. Colour

### 5.1 Palette

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#F6F1E7` | Page background |
| `--surface` | `#FFFCF6` | Cards, sheets, inputs |
| `--surface-2` | `#EDE4D4` | Secondary surfaces, skeletons |
| `--ink` | `#1B1A17` | Primary text |
| `--ink-2` | `#4A463F` | Secondary text |
| `--muted` | `#6B6459` | Captions, metadata |
| `--line` | `#DDD3C2` | Hairline borders |
| `--line-strong` | `#BFB3A0` | Strong dividers |
| `--control-line` | `#8C8272` | Input and control borders (3:1) |
| `--brand-900` | `#14130F` | Dark brand surfaces, footer |
| `--brand-700` | `#211F1A` | Primary buttons, links |
| `--brick-500` | `#B4452A` | Accent, price emphasis, active states |
| `--brick-300` | `#D98E77` | Soft accent, badges |
| `--brick-100` | `#F7E3DA` | Accent background |
| `--success` | `#2E6B4E` | Success states |
| `--success-100` | `#DDEBE2` | Soft success backgrounds |
| `--danger` | `#B42318` | Errors, destructive actions |
| `--danger-100` | `#FEE4E2` | Error background |
| `--info` | `#1D4ED8` | Informational states |
| `--info-100` | `#E0EAFF` | Info background |
| `--white` | `#FFFFFF` | Text on brand and brick |

### 5.2 Rules

- Primary CTA: `brand-700` background, white text.
- Accent CTA: `brick-500` background, white text.
- Price emphasis uses `ink` with a brick underline or pill, not coloured text alone.
- Inline links are underlined; never colour-only.
- Body text never sits below `--muted` contrast.
- Input, select and control borders use `--control-line` (3:1); `--line` is decorative only.
- Colour is never the only signal for status; pair with text and an icon.
- Gradients are not used in the app UI. A single subtle paper texture may be used in marketing only.

### 5.3 Contrast targets

- Body text: 4.5:1 minimum.
- Large text: 3:1 minimum.
- UI controls and focus rings: 3:1 minimum.
- Disabled states may fall below 4.5:1 but must remain legible and labelled.

---

## 6. Typography

### 6.1 Families

| Role | Family | Why |
|---|---|---|
| Display / headlines | **Bricolage Grotesque** | Warm, slightly human, strong at large mobile sizes; distinct from Pana |
| Body / UI | **Instrument Sans** | compact, neutral, excellent for forms and tables |
| Prices / booking numbers / labels | **JetBrains Mono** | tabular numerals, receipt feel, clear in small sizes |
| Devanagari | **Mukta** | humanist, pairs with Instrument Sans, good at 12–16px |

All fonts are loaded with `next/font`, self-hosted, subset to Latin + Devanagari where possible. `display: swap`. No render-blocking font requests.

### 6.2 Scale

| Token | Mobile | Desktop | Use |
|---|---|---|---|
| `display-xl` | 32/36 | 56/60 | Home hero |
| `display-lg` | 28/32 | 44/48 | Page titles |
| `title` | 22/28 | 28/34 | Section titles |
| `heading` | 18/24 | 22/28 | Card titles |
| `body` | 16/24 | 16/26 | Default text |
| `body-sm` | 14/20 | 14/22 | Metadata, helper |
| `caption` | 12/16 | 12/18 | Labels, legal |
| `price-lg` | 24/28 | 28/32 | Service detail price |
| `price` | 18/22 | 20/24 | Cards |
| `mono-label` | 11/14 | 11/14 | Eyebrows, booking numbers |

### 6.3 Rules

- Headlines are tight: `letter-spacing: -0.02em` at display sizes.
- Body line length: 60–72 characters on desktop, 38–48 on mobile.
- Prices use tabular numerals.
- All caps only for mono labels, never for body.
- Nepali text gets 1.6–1.8 line height; never truncate a Nepali string to one line without a test.
- No more than three type sizes in one card.

---

## 7. Spacing, grid and shape

### 7.1 Spacing scale

`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80`

- Mobile page gutter: **16px**
- Tablet gutter: **24px**
- Desktop gutter: **32px**
- Section spacing mobile: **32–40px**
- Section spacing desktop: **64–80px**
- Card padding: **16px mobile / 20px desktop**
- Form field gap: **16px**
- Bottom nav height: **64px + safe area**

### 7.2 Grid

- Mobile: 4 columns, 16px gutter, 16px margins.
- Tablet: 8 columns, 24px gutter.
- Desktop: 12 columns, 32px gutter, max width **1200px**.
- Admin: 12 columns, 24px gutter, max width **1440px**.

### 7.3 Radius

| Token | Value | Use |
|---|---|---|
| `radius-sm` | 8px | Inputs, small chips |
| `radius-md` | 12px | Buttons, cards |
| `radius-lg` | 16px | Sheets, feature cards |
| `radius-full` | 999px | Pills, avatars, category chips |

### 7.4 Borders and elevation

- Default: 1px `--line` border, no shadow.
- Raised: `0 1px 2px rgba(20,32,26,0.06)`.
- Sheet: `0 -12px 32px rgba(20,32,26,0.12)`.
- Sticky CTA: top hairline + paper background, no heavy shadow.
- Avoid glassmorphism, neumorphism and large blur effects.

---

## 8. Iconography and imagery

### 8.1 Icons

- **Lucide** line icons, 1.5px stroke, 20/24px.
- Category icons: custom simple line marks drawn on the same grid.
- Icons never replace labels in the main navigation.
- Status icons always pair with text.

### 8.2 Photography

- Real Damak pros, homes, tools and streets. One half-day shoot.
- Warm natural light, no heavy filters, no fake uniforms.
- Consent forms for every person photographed.
- Service cards use a 4:3 crop; hero images 16:9.
- Fallback: a category illustration/monogram, never a generic stock photo of a different country.
- No images of children, documents or identifiable addresses without consent.

### 8.3 Illustration

- None at launch. The brand relies on type, colour, photography and iconography.
- A small set of spot illustrations may be added after launch for empty states.

---

## 9. Motion

- Duration: **150–200ms** for press and hover; **240–280ms** for sheets and page transitions.
- Easing: `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out).
- Animate only `transform` and `opacity`.
- Press state: scale 0.98 + background shift.
- Page transitions: subtle fade/slide, never a full-screen wipe.
- Bottom sheets: slide up with a backdrop fade.
- Respect `prefers-reduced-motion`; disable non-essential motion.
- No autoplay video, parallax or scroll-jacking.
- Loading uses skeletons, not spinners, for content areas.

---

## 10. Components

The component library lives in `src/components/ui`. Every component has a web implementation and a documented React Native mapping.

### 10.1 Core

| Component | Spec |
|---|---|
| `Button` | 48px height (44 minimum), 12px radius, primary/secondary/ghost/danger, full-width on mobile, loading state, disabled state |
| `IconButton` | 44×44, 12px radius, accessible label required |
| `Input` | 52px height, label above, helper text, error text, optional leading icon, 16px text to prevent iOS zoom |
| `Textarea` | 96px min height, character count for notes |
| `Select` | Native select on mobile, custom listbox on desktop |
| `Checkbox` / `Radio` | 24px control, 44px touch row |
| `Switch` | 44×24, label and description |
| `SearchField` | 52px, search icon, clear button, voice input later |
| `CategoryChip` | 44px height, icon + label, selected state |
| `Card` | 12px radius, hairline border, 16px padding |
| `ServiceCard` | Image, title, price, duration, rating, verified mark; compact and feature variants |
| `WorkerCard` | Avatar, first name, rating, jobs completed, verified |
| `Price` | Mono, tabular, NPR formatting, optional “from” label |
| `Rating` | Star + number + count; no star-only display |
| `Badge` | Verified, cash, online, status; text always present |
| `Avatar` | 40/56/80, image or initials, fallback colour |
| `TrustRow` | Three concrete proofs, icon + short text |
| `Stepper` | 3 steps, current step label, back action |
| `BottomSheet` | Mobile filters, slot picker, cancellation, confirmation |
| `Dialog` | Desktop confirmations only |
| `Toast` | Bottom above nav, 4s, one action |
| `EmptyState` | Icon, title, one sentence, primary action |
| `Skeleton` | Card, list, detail, table variants |
| `Alert` | Info/success/warning/error, title + body + action |
| `Tabs` | Underline on desktop, segmented on mobile |
| `BottomNav` | 4 items, 64px + safe area, active indicator |
| `TopBar` | Back, title, one action, safe-area top |
| `Table` | Admin only; sticky header, row actions, mobile card fallback |
| `BookingStatusTimeline` | Vertical on mobile, horizontal on desktop |
| `CompletionCodeInput` | 4 boxes, numeric keypad, paste support, error shake |
| `MapPanel` | Leaflet/OSM, pin, ward label, “open in maps” |
| `FileUpload` | Camera/gallery, progress, retry, private badge |
| `SectionHeader` | Eyebrow, title, optional link |

### 10.2 Component rules

- Every interactive element has a visible focus ring.
- Every icon-only control has an `aria-label`.
- Every destructive action asks for confirmation or offers undo.
- Every async action has loading, success and error states.
- Every list has an empty state.
- Every form field has a label, not just a placeholder.
- No component depends on hover for essential information.
- No component uses a fixed width that breaks at 360px.
- All money uses the `Price` component; no ad-hoc formatting.

---

## 11. Page patterns

### 11.1 Home (mobile)

```text
┌─────────────────────────────┐
│ Damak ▾              🔔     │  top bar, safe area
│ Ramro Sewa,                 │
│ Sajilo Jeevan.              │  display
│ [ What do you need?      ]  │  search
│ [Electrical] [Plumbing] …   │  chips, horizontal scroll
│                             │
│ Verified pros. Fixed price. │  trust strip
│ A code you control.         │
│                             │
│ Popular in Damak            │
│ [Service card]              │
│ [Service card]              │
│                             │
│ How it works  01 02 03      │
│ Reviews                     │
│ Service area map            │
│ FAQ                         │
│ Footer                      │
├─────────────────────────────┤
│ Home  Bookings  Alerts  Me  │  bottom nav
└─────────────────────────────┘
```

- Search is the first interactive element.
- Category chips scroll horizontally; no “see all” dead end.
- Service cards are vertical on mobile, 2-up on tablet, 3-up on desktop.
- The trust strip uses concrete claims, not adjectives.
- The map is a section, not the hero.

### 11.2 Service detail

- 16:9 image or category pattern.
- Category eyebrow, title, rating, verified-pro count.
- Price block: large price, “from” if needed, duration.
- Primary CTA sticky at the bottom on mobile; sidebar on desktop.
- “What’s included / not included / bring” lists.
- “Why these pros are verified” short proof.
- Reviews (3 visible, expand).
- FAQ and related services.
- JSON-LD `Service`.

### 11.3 Booking stepper

```text
Step 1  Service      (prefilled, editable)
Step 2  Schedule     date strip + 2-hour slots
        Address      saved address or new
Step 3  Review       price, payment method, terms
        [ Request booking ]
```

- One scrollable column on mobile.
- Sticky summary at the bottom: price + CTA.
- Slot buttons are 48px tall; unavailable slots are disabled with a reason.
- Address form uses ward select, landmark, pin.
- The submit button is disabled until valid; errors are inline.
- Success screen shows booking number, status and what happens next.

### 11.4 Track booking

- Status timeline with timestamps.
- Worker card after assignment: first name, photo, rating, verified.
- Completion code card when the worker is finishing: large digits, “share only after inspection.”
- Support button always visible.
- Cancel/reschedule actions follow policy.
- SSE updates; polling fallback.

### 11.5 Worker jobs

- Tabbed: Today, Upcoming, History.
- Job card: time, service, ward, payout, status.
- Job detail: address after accept, customer note, call button, status actions.
- Large primary action: Accept, En route, Start, Finish, Enter code.
- Earnings summary: gross, commission, net, next payout.

### 11.6 Admin

- Desktop sidebar; mobile top bar + drawer.
- Dense but readable tables with sticky headers.
- Row click opens a detail drawer, not a new page where possible.
- Filters persist in the URL.
- Destructive actions require a reason.
- Finance screens use mono numerals and a clear settled/unsettled state.
- Every override writes an audit entry.

### 11.7 Marketing pages

- About, legal, support, FAQ.
- Max 720px reading width.
- Same header/footer as the app but no bottom nav.
- No autoplay, no carousels, no cookie walls beyond essential consent.

---

## 12. Mobile-first rules

1. Design at **390×844** first. Then 360, 768, 1024, 1440.
2. Primary action in the lower third; sticky CTA above the safe area.
3. Bottom navigation for customer routes; hide on booking, track and legal pages.
4. Use bottom sheets for filters, slot pickers and confirmations.
5. Inputs are 16px minimum to prevent iOS zoom.
6. Touch targets are 44px minimum, 48px for primary actions.
7. Respect `env(safe-area-inset-*)` on iOS.
8. Never rely on hover, right-click or drag.
9. Test with one hand and with the keyboard open.
10. Keep the first screen under 300KB of JS; lazy-load maps and heavy widgets.
11. Use `100dvh`, not `100vh`.
12. Sticky headers must not cover focused inputs.

---

## 13. App-ready design system

The web is the first client, not the only one.

### 13.1 Token contract

Tokens live in `src/design/tokens.ts` and are exported as:

```ts
export const tokens = {
  color: { paper: "#F6F1E7", ink: "#1B1A17", brick: "#B4452A", ... },
  space: { 1: 4, 2: 8, 3: 12, 4: 16, ... },
  radius: { sm: 8, md: 12, lg: 16, full: 999 },
  type: { body: { size: 16, line: 24 }, ... },
  motion: { fast: 160, base: 220, ease: [0.22, 1, 0.36, 1] },
} as const;
```

- The CSS file imports the same values; there is one source of truth.
- A future React Native app imports the token object directly.
- No component hardcodes a hex, radius or spacing value.
- Token names are semantic where possible (`surface`, `danger`), not visual (`light-green`).

### 13.2 Component parity

| Web | React Native |
|---|---|
| `Button` | `Pressable` + shared variants |
| `Input` | `TextInput` + shared label/error |
| `BottomSheet` | `@gorhom/bottom-sheet` |
| `Toast` | `react-native-toast-message` or custom |
| `BottomNav` | Expo Router tabs |
| `Dialog` | `Modal` |
| `MapPanel` | `react-native-maps` |
| `FileUpload` | `expo-image-picker` / `expo-document-picker` |
| `CompletionCodeInput` | 4 `TextInput`s + shared logic |

Component APIs are documented in terms of props, states and behaviour, not DOM.

### 13.3 Interaction parity

- Press states, not hover states.
- Native back gesture must map to the same navigation stack.
- Deep links: `/s/[slug]`, `/book/[service]`, `/track/[bookingNo]`, `/invite/[token]`.
- Push payload contains `type`, `bookingId`, `href` and a human title.
- Auth: mobile uses bearer tokens; no cookie-only flow.
- Offline: show cached catalog and a clear “you are offline” banner.
- Permissions: camera only when uploading; notifications after first booking.

### 13.4 Store readiness

- Account deletion is available in-app and on the web.
- No external payment links for digital goods (not applicable; services are real-world).
- Privacy policy and terms are reachable without login.
- No misleading subscription or trial language.
- Screenshots and store copy use the same design system.

---

## 14. Content and tone

### 14.1 Voice

- Plain English, short sentences.
- Nepali terms where they are the natural word: *sewa*, *ward*, *dai/didi* (sparingly), *NPR/Rs*.
- No “revolutionary,” “seamless,” “world-class,” “unlock.”
- No fake urgency or invented social proof.
- Errors say what happened and what to do next.

### 14.2 Examples

| Context | Copy |
|---|---|
| Home headline | “Ramro Sewa, Sajilo Jeevan.” |
| Home subhead | “Verified pros in Damak. Fixed prices. Cash on completion.” |
| Search placeholder | “What do you need help with?” |
| Trust strip | “Invited pros. Document-checked. Completion code.” |
| Book CTA | “Book this service” |
| Booking submit | “Request booking” |
| Confirmation | “Request sent. We will confirm within 2 hours.” |
| Completion code | “Share this code only after you have inspected the work.” |
| Empty bookings | “No bookings yet. Start with a service above.” |
| Error | “That slot is no longer available. Pick another time.” |
| Cancellation | “Free until the pro is on the way. After that, Rs 200 applies.” |

### 14.3 Formatting

- Currency: `Rs 1,200` (no decimals for whole rupees). Store paisa.
- Dates: `Sat, 5 Dec` on cards; `5 December 2026, 10:00–12:00` in detail.
- Time: 24-hour in admin, 12-hour with am/pm for customers.
- Phone: `98XXXXXXXX` display; never show full numbers publicly.
- Booking number: `SD-2026-0042`.
- Nepali numerals: Latin digits at launch; Nepali digits when the locale is `ne`.

---

## 15. Accessibility

- WCAG 2.2 AA target.
- Semantic landmarks: header, nav, main, footer.
- One `h1` per page; heading order is logical.
- Skip link on desktop.
- Focus visible on every control; focus ring uses `brand-700` with a white offset.
- Form errors are announced with `aria-describedby` and `role="alert"`.
- The completion code input supports paste and screen-reader labels per digit.
- The map has a text alternative listing the ward and address.
- Status is never colour-only.
- Motion respects `prefers-reduced-motion`.
- Video, if added later, has captions.
- Tap targets 44px; spacing between adjacent targets 8px.
- Test with VoiceOver (iOS), TalkBack (Android), NVDA (Windows), keyboard only.

---

## 16. Dark mode

- Not in the launch UI, but tokens are ready.
- Dark palette: `paper #12110E`, `surface #1A1814`, `ink #F3EEE2`, `line #33302A`; brand surfaces lighten and brick stays the accent.
- Images get a subtle dark overlay; no pure black.
- Dark mode ships after launch only if analytics show demand.

---

## 17. Design QA

Every milestone is checked against this list:

- [ ] Screenshots at 360, 390, 768, 1024, 1440.
- [ ] No horizontal scroll at 320px.
- [ ] Longest service name, worker name and ward label fit.
- [ ] Nepali sample string does not clip.
- [ ] All touch targets 44px+.
- [ ] Keyboard-only path through booking works.
- [ ] Screen reader labels on icon buttons and code inputs.
- [ ] Contrast checked for text, buttons, badges and disabled states.
- [ ] Loading, empty, error and offline states exist.
- [ ] No layout shift when fonts and images load.
- [ ] Maps and heavy widgets lazy-load.
- [ ] Reduced-motion mode has no essential animation.
- [ ] Forms work with the keyboard open on iOS and Android.
- [ ] Sticky CTA does not cover the footer or inputs.
- [ ] Every page has one clear primary action.

---

## 18. Handoff

Design is delivered as:

1. **Tokens** — `src/design/tokens.ts` + `src/styles/tokens.css`.
2. **Components** — `src/components/ui/*` with states and usage notes.
3. **Page specs** — this document plus screenshots at 390/768/1440.
4. **Content** — strings in `src/i18n/en.ts`, no hardcoded copy in components.
5. **Motion** — documented durations and easing; no ad-hoc animation.
6. **Accessibility notes** — labels, roles and focus behaviour per component.

No design is “done” until it is implemented at 390px, keyboard-tested and screenshot-reviewed.

---

**Related:** `01-prd.md`, `03-architecture.md`, `06-agents.md`, `08-build-prompt.md`.
