import assert from "node:assert/strict";
import test from "node:test";
import { canReschedule } from "../../src/features/booking/reschedule-rules.ts";

// slotsOverlap was deleted as dead code (overlap is checked with DB range
// queries in reschedule.ts/dispatch.ts); canReschedule is the live rule here.

test("only live bookings can be moved online", () => {
  assert.equal(canReschedule("CONFIRMED"), true);
  assert.equal(canReschedule("AWAITING_WORKER"), true);
  assert.equal(canReschedule("EN_ROUTE"), false);
  assert.equal(canReschedule("IN_PROGRESS"), false);
  assert.equal(canReschedule("AWAITING_CONFIRMATION"), false);
  assert.equal(canReschedule("COMPLETED"), false);
  assert.equal(canReschedule("CANCELLED"), false);
  assert.equal(canReschedule("DISPUTED"), false);
  assert.equal(canReschedule("EXPIRED"), false);
  assert.equal(canReschedule("NO_SHOW"), false);
});
