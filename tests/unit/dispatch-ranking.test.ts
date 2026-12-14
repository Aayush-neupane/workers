import assert from "node:assert/strict";
import test from "node:test";
import { jitter, preferredFirst, rankCandidates, type WorkerCandidate } from "../../src/features/booking/ranking.ts";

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

  // Cap proof: at/above 100 jobs the experience component is identical, so
  // ordering must be decided by the jitter tie-breaker alone. Without the
  // cap, the 500-job worker's experience term (0.25 * 5) would beat any
  // jitter (max 0.05) and always rank first.
  const capped = rankCandidates(
    [
      worker({ id: "vet100", ratingAvg: 4.6, ratingCount: 10, completedJobs: 100 }),
      worker({ id: "vet500", ratingAvg: 4.6, ratingCount: 10, completedJobs: 500 }),
    ],
    NOW,
    "cap-check",
  );
  const jitterWinner =
    jitter("vet100", "cap-check") >= jitter("vet500", "cap-check") ? "vet100" : "vet500";
  assert.deepEqual(
    capped.map((row) => row.id),
    [jitterWinner, jitterWinner === "vet100" ? "vet500" : "vet100"],
    "completedJobs above the 100 cap must not add score",
  );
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

test("a requested pro jumps the queue when eligible", () => {
  const ranked = [worker({ id: "a" }), worker({ id: "b" }), worker({ id: "c" })];
  assert.deepEqual(
    preferredFirst(ranked, "c").map((row) => row.id),
    ["c", "a", "b"],
  );
  assert.deepEqual(
    preferredFirst(ranked, "unknown").map((row) => row.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    preferredFirst(ranked, null).map((row) => row.id),
    ["a", "b", "c"],
  );
});
