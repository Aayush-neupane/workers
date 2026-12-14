import assert from "node:assert/strict";
import test from "node:test";
import {
  coversSlot,
  isValidAvailabilityRow,
  nepalMinutes,
} from "../../src/features/worker/availability.ts";
import { nepalInstant } from "../../src/lib/time.ts";

// 2026-12-02 is a Wednesday (weekday 3).
const WED_10 = nepalInstant("2026-12-02", 10 * 60);
const WED_12 = nepalInstant("2026-12-02", 12 * 60);
const WED_16 = nepalInstant("2026-12-02", 16 * 60);

test("Nepal minutes map 10:00 local to 600", () => {
  assert.equal(nepalMinutes(WED_10), 600);
});

test("a covered window matches the weekday and both edges", () => {
  const rows = [{ weekday: 3, startMinute: 8 * 60, endMinute: 18 * 60 }];
  assert.equal(coversSlot(rows, WED_10, WED_12), true);
  assert.equal(coversSlot(rows, WED_16, nepalInstant("2026-12-02", 18 * 60)), true);
});

test("a slot outside the window is not covered", () => {
  const rows = [{ weekday: 3, startMinute: 8 * 60, endMinute: 12 * 60 }];
  assert.equal(coversSlot(rows, WED_12, nepalInstant("2026-12-02", 14 * 60)), false);
});

test("another weekday never covers the slot", () => {
  const rows = [{ weekday: 2, startMinute: 8 * 60, endMinute: 18 * 60 }];
  assert.equal(coversSlot(rows, WED_10, WED_12), false);
});

test("no availability means no offers", () => {
  assert.equal(coversSlot([], WED_10, WED_12), false);
});

test("availability rows must be sane", () => {
  assert.equal(isValidAvailabilityRow({ weekday: 1, startMinute: 480, endMinute: 1080 }), true);
  assert.equal(isValidAvailabilityRow({ weekday: 7, startMinute: 480, endMinute: 1080 }), false);
  assert.equal(isValidAvailabilityRow({ weekday: 1, startMinute: 1080, endMinute: 480 }), false);
  assert.equal(isValidAvailabilityRow({ weekday: 1, startMinute: 480, endMinute: 480 }), false);
  assert.equal(isValidAvailabilityRow({ weekday: 1, startMinute: -1, endMinute: 600 }), false);
});

test("weekday 0 (Sunday) and the 1440 end-of-day boundary are valid", () => {
  assert.equal(isValidAvailabilityRow({ weekday: 0, startMinute: 0, endMinute: 1440 }), true);
  assert.equal(isValidAvailabilityRow({ weekday: 6, startMinute: 1380, endMinute: 1440 }), true);
  assert.equal(isValidAvailabilityRow({ weekday: 0, startMinute: 1440, endMinute: 1440 }), false);
  assert.equal(isValidAvailabilityRow({ weekday: 0, startMinute: 0, endMinute: 1441 }), false);
});

test("fractional and NaN minutes/weekdays are rejected", () => {
  assert.equal(isValidAvailabilityRow({ weekday: 1.5, startMinute: 480, endMinute: 1080 }), false);
  assert.equal(isValidAvailabilityRow({ weekday: 1, startMinute: 480.5, endMinute: 1080 }), false);
  assert.equal(isValidAvailabilityRow({ weekday: 1, startMinute: Number.NaN, endMinute: 1080 }), false);
  assert.equal(isValidAvailabilityRow({ weekday: Number.NaN, startMinute: 480, endMinute: 1080 }), false);
});
