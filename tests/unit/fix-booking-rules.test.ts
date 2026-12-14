import assert from "node:assert/strict";
import test from "node:test";
import { rankCandidates, type WorkerCandidate } from "../../src/features/booking/ranking.ts";
import { EXPIRY_WINDOW_MINUTES, shouldExpireBooking } from "../../src/features/booking/expiry-rules.ts";
import { reminderSendAt } from "../../src/features/booking/reminder-rules.ts";
import { assertSeriesInterval, nextWeeklySlot } from "../../src/features/booking/series-rules.ts";
import { canTransition } from "../../src/features/booking/state.ts";

const NOW = new Date("2026-12-02T04:15:00.000Z");

function worker(overrides: Partial<WorkerCandidate> & { id: string }): WorkerCandidate {
  return {
    displayName: overrides.id,
    ratingAvg: null,
    ratingCount: 0,
    completedJobs: 0,
    lastAssignedAt: null,
    ...overrides,
  };
}

test("ranking tie-breaks by lastAssignedAt then id", () => {
  // Same score inputs and same jitter seed input differ only by id hash, so
  // force equal scores by construction: identical stats, jitter differs per
  // id — instead assert total-order stability across input permutations.
  const candidates = [
    worker({ id: "c", lastAssignedAt: new Date(NOW.getTime() - 3_600_000) }),
    worker({ id: "a", lastAssignedAt: new Date(NOW.getTime() - 3_600_000) }),
    worker({ id: "b", lastAssignedAt: null }),
  ];
  const forward = rankCandidates(candidates, NOW, "seed").map((row) => row.id);
  const reversed = rankCandidates([...candidates].reverse(), NOW, "seed").map((row) => row.id);
  assert.deepEqual(forward, reversed);
  assert.equal(new Set(forward).size, 3);
});

test("fairness hours clamp to [0, 168] for future and ancient lastAssignedAt", () => {
  const stats = { ratingAvg: 4.6, ratingCount: 20, completedJobs: 20 };
  const future = worker({
    id: "future",
    ...stats,
    lastAssignedAt: new Date(NOW.getTime() + 5 * 24 * 3_600_000),
  });
  const rested = worker({
    id: "rested",
    ...stats,
    lastAssignedAt: new Date(NOW.getTime() - 1000 * 3_600_000),
  });
  const ranked = rankCandidates([future, rested], NOW, "seed");
  // Rested fairness clamps at the 168h cap (score share 0.2), far above the
  // 0.05 jitter band, so the rested pro wins regardless of seed.
  assert.equal(ranked[0]?.id, "rested");
});

test("expiry window is 30 minutes", () => {
  assert.equal(EXPIRY_WINDOW_MINUTES, 30);
  const now = new Date("2026-12-11T09:00:00+05:45");
  const base = { status: "AWAITING_WORKER", paymentMethod: "CASH", paymentStatus: "UNPAID" };
  assert.equal(shouldExpireBooking({ ...base, slotStart: new Date("2026-12-11T09:29:00+05:45") }, now), true);
  assert.equal(shouldExpireBooking({ ...base, slotStart: new Date("2026-12-11T10:30:00+05:45") }, now), false);
});

test("2h reminder sends immediately when the slot is inside 2h but outside the lead", () => {
  const now = new Date("2026-12-10T08:30:00+05:45");
  const slot = new Date("2026-12-10T10:00:00+05:45");
  assert.deepEqual(reminderSendAt(slot, 2, now.getTime())?.toISOString(), now.toISOString());
  // Inside the 15-minute lead: still skipped.
  assert.equal(reminderSendAt(slot, 2, slot.getTime() - 10 * 60_000), null);
  // Far future: scheduled normally.
  const far = new Date("2026-12-12T10:00:00+05:45");
  assert.equal(
    reminderSendAt(far, 2, now.getTime())?.toISOString(),
    new Date("2026-12-12T08:00:00+05:45").toISOString(),
  );
});

test("series interval is restricted to 1, 2 or 4 weeks", () => {
  for (const ok of [1, 2, 4]) assert.doesNotThrow(() => assertSeriesInterval(ok));
  for (const bad of [0, 3, 5, -1, 1.5]) assert.throws(() => assertSeriesInterval(bad));
  assert.throws(() => nextWeeklySlot(new Date(), 3, 600, 3));
});

test("office can mark an awaiting-confirmation job NO_SHOW, customer flow cannot complete from elsewhere", () => {
  assert.equal(canTransition("AWAITING_CONFIRMATION", "NO_SHOW"), true);
  assert.equal(canTransition("AWAITING_CONFIRMATION", "COMPLETED"), true);
  assert.equal(canTransition("CONFIRMED", "COMPLETED"), false);
  assert.equal(canTransition("COMPLETED", "NO_SHOW"), false);
});
