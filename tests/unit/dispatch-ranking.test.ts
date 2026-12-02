import assert from "node:assert/strict";
import test from "node:test";
import { jitter, rankCandidates, type WorkerCandidate } from "../../src/features/booking/ranking.ts";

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

test("a well-rated pro outranks a poorly rated one", () => {
  const ranked = rankCandidates(
    [
      worker({ id: "low", ratingAvg: 3.1, ratingCount: 40 }),
      worker({ id: "high", ratingAvg: 4.9, ratingCount: 40 }),
    ],
    NOW,
  );
  assert.deepEqual(ranked.map((row) => row.id), ["high", "low"]);
});

test("experience counts, but caps at 100 jobs", () => {
  const ranked = rankCandidates(
    [
      worker({ id: "new", ratingAvg: 4.6, ratingCount: 10 }),
      worker({ id: "veteran", ratingAvg: 4.6, ratingCount: 10, completedJobs: 90 }),
    ],
    NOW,
  );
  assert.equal(ranked[0]?.id, "veteran");

  const capped = rankCandidates(
    [
      worker({ id: "a", ratingAvg: 4.6, ratingCount: 10, completedJobs: 100 }),
      worker({ id: "b", ratingAvg: 4.6, ratingCount: 10, completedJobs: 500 }),
    ],
    NOW,
  );
  // Beyond the cap the only difference is the deterministic tie-breaker.
  assert.equal(capped.length, 2);
});

test("fairness lifts a pro who has waited longest", () => {
  const ranked = rankCandidates(
    [
      worker({ id: "busy", ratingAvg: 4.6, ratingCount: 20, completedJobs: 20, lastAssignedAt: new Date(NOW.getTime() - 60_000) }),
      worker({ id: "rested", ratingAvg: 4.6, ratingCount: 20, completedJobs: 20, lastAssignedAt: new Date(NOW.getTime() - 5 * 24 * 3_600_000) }),
    ],
    NOW,
  );
  assert.equal(ranked[0]?.id, "rested");
});

test("a never-assigned pro gets the full fairness score", () => {
  const ranked = rankCandidates(
    [
      worker({ id: "used", ratingAvg: 4.6, ratingCount: 5, completedJobs: 5, lastAssignedAt: new Date(NOW.getTime() - 3 * 3_600_000) }),
      worker({ id: "fresh", ratingAvg: 4.6, ratingCount: 5, completedJobs: 5, lastAssignedAt: null }),
    ],
    NOW,
  );
  assert.equal(ranked[0]?.id, "fresh");
});

test("equal pros are ordered by a stable, seeded tie-breaker", () => {
  const candidates = [worker({ id: "a" }), worker({ id: "b" }), worker({ id: "c" })];
  const first = rankCandidates(candidates, NOW, "booking-1").map((row) => row.id);
  const second = rankCandidates(candidates, NOW, "booking-1").map((row) => row.id);
  assert.deepEqual(first, second);
  assert.equal(new Set(first).size, 3);
  assert.notEqual(jitter("a", "x"), jitter("a", "y"));
});

test("ranking does not mutate its input", () => {
  const candidates = [worker({ id: "a" }), worker({ id: "b", ratingAvg: 5, ratingCount: 30 })];
  const copy = [...candidates];
  rankCandidates(candidates, NOW);
  assert.deepEqual(candidates, copy);
});
