import assert from "node:assert/strict";
import test from "node:test";
import { isSameDaySlot, sameDaySurchargePaisa } from "../../src/features/booking/urgency.ts";
import { nepalInstant } from "../../src/lib/time.ts";

test("same-day adds 25% of the service price, rounded to paisa", () => {
  assert.equal(sameDaySurchargePaisa(10_000), 2_500);
  assert.equal(sameDaySurchargePaisa(1_000), 250);
  assert.equal(sameDaySurchargePaisa(1_001), 250);
  // Half-up: 1002 * 25% = 250.5 -> 251.
  assert.equal(sameDaySurchargePaisa(1_002), 251);
});

test("only today's Nepal slot qualifies as same-day", () => {
  const now = nepalInstant("2026-12-10", 9 * 60);
  assert.equal(isSameDaySlot(nepalInstant("2026-12-10", 14 * 60), now), true);
  assert.equal(isSameDaySlot(nepalInstant("2026-12-11", 8 * 60), now), false);
  // 00:15 Nepal is still the previous UTC day; the Nepal date decides.
  assert.equal(isSameDaySlot(nepalInstant("2026-12-10", 1), now), true);
});
