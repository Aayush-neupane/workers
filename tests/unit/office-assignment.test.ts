import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

test("pros never get offers: no offer routes, no accept/decline server actions", () => {
  assert.equal(existsSync(join(root, "src/app/api/v1/worker/offers")), false);
  const dispatch = read("src/features/booking/dispatch.ts");
  assert.doesNotMatch(dispatch, /export async function (acceptOffer|declineOffer|offerNext)\b/);
  assert.doesNotMatch(dispatch, /bookingOffer\.create/);
  assert.doesNotMatch(read("src/features/worker/jobs.ts"), /offer/i);
});

test("dispatch only suggests or escalates; the office assigns", () => {
  const dispatch = read("src/features/booking/dispatch.ts");
  assert.match(dispatch, /export async function prepareAssignment\(/);
  assert.match(dispatch, /kind: "suggested"/);
  assert.match(dispatch, /Pros never pick jobs/);
});

test("assignWorker moves only unassigned or not-yet-started jobs", () => {
  const dispatch = read("src/features/booking/dispatch.ts");
  assert.match(dispatch, /STARTED_STATUSES\.includes\(current\.status\)/);
  assert.match(dispatch, /reassign \? "BOOKING_REASSIGN" : "BOOKING_ASSIGN"/);
  assert.match(dispatch, /where: \{ id: full\.id, status: current\.status, workerId: current\.workerId \}/);
});

test("the pro gets a notice on assignment and on reassignment", () => {
  const route = read("src/app/api/v1/admin/bookings/[id]/assign/route.ts");
  assert.match(route, /notifyAssignedPros\(assigned\)/);
});

test("the pro UI has no accept or decline controls", () => {
  const card = read("src/components/worker/worker-job-card.tsx");
  assert.doesNotMatch(card, /accept|decline/i);
  assert.match(card, /cannotMakeIt/);
});

test("pros cannot price quotes; only the office prices a request", () => {
  assert.equal(existsSync(join(root, "src/app/api/v1/worker/quotes")), false);
  const quotes = read("src/features/quotes/quotes.ts");
  assert.doesNotMatch(quotes, /submitQuoteProposal|listWorkerQuoteRequests/);
  assert.match(quotes, /export async function submitOfficeQuote\(/);
  assert.match(quotes, /action: "QUOTE_PRICE"/);
});

test("copy never promises pro offers, quotes to choose from, or pro sign-up", () => {
  const banned =
    /New offers|Accept offer|Respond before the offer|Pros are reviewing|quote received|Send this quote|compare pros|browse pros|join as a pro|apply as a pro|compare quote|choose from quotes/i;
  for (const file of ["src/i18n/en.ts", "src/i18n/ne.ts", "src/features/assistant/rules.ts", "src/app/(marketing)/for-pros/page.tsx"]) {
    assert.doesNotMatch(read(file), banned, file);
  }
  assert.match(read("src/i18n/en.ts"), /Book a trusted home pro through our Damak office/);
});

test("the office sees the customer's recommended pro on the queue and the booking", () => {
  assert.match(read("src/features/booking/dispatch.ts"), /requestedWorker: \{ select: \{ id: true, displayName: true \} \}/);
  assert.match(read("src/features/admin/bookings.ts"), /requestedWorker: row\.requestedWorker/);
  assert.match(read("src/app/(admin)/admin/dispatch/page.tsx"), /booking\.requestedWorker/);
  assert.match(read("src/app/(admin)/admin/bookings/[id]/page.tsx"), /recommendedId=\{booking\.requestedWorker/);
  assert.match(read("src/components/admin/assign-worker-form.tsx"), /free\.find\(\(worker\) => worker\.id === recommendedId\)/);
});

test("customer and worker components take their labels from the dictionary", () => {
  for (const file of [
    "src/components/booking/reveal-completion-code.tsx",
    "src/components/booking/preferred-pro-picker.tsx",
    "src/components/portal/next-visit-card.tsx",
  ]) {
    assert.doesNotMatch(read(file), /\{"[A-Z][a-z]+"\}|>Ward</, file);
  }
});

test("an accepted quote assigns the office-chosen pro with the assignment notice", () => {
  const quotes = read("src/features/quotes/quotes.ts");
  assert.match(quotes, /await notifyProAssigned\(\{/);
  assert.doesNotMatch(quotes, /customer accepted your quote/);
});
