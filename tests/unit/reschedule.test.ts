import assert from "node:assert/strict";
import test from "node:test";
import {
  canReschedule,
  slotsOverlap,
} from "../../src/features/booking/reschedule-rules.ts";

const slot = (start: string, end: string) => ({ start: new Date(start), end: new Date(end) });

test("overlapping slots clash, touching slots do not", () => {
  assert.equal(
    slotsOverlap(
      slot("2026-12-05T02:15:00.000Z", "2026-12-05T04:15:00.000Z"),
      slot("2026-12-05T03:15:00.000Z", "2026-12-05T05:15:00.000Z"),
    ),
    true,
  );
  assert.equal(
    slotsOverlap(
      slot("2026-12-05T02:15:00.000Z", "2026-12-05T04:15:00.000Z"),
      slot("2026-12-05T04:15:00.000Z", "2026-12-05T06:15:00.000Z"),
    ),
    false,
  );
});

test("only live bookings can be moved online", () => {
  assert.equal(canReschedule("CONFIRMED"), true);
  assert.equal(canReschedule("AWAITING_WORKER"), true);
  assert.equal(canReschedule("EN_ROUTE"), false);
  assert.equal(canReschedule("COMPLETED"), false);
  assert.equal(canReschedule("CANCELLED"), false);
});
