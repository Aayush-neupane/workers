import assert from "node:assert/strict";
import test from "node:test";
import {
  bookableDates,
  isOnSlotGrid,
  nepalDateKey,
  nepalInstant,
  slotsForDate,
  slotLabel,
  SLOT_START_MINUTES,
} from "../../src/lib/time.ts";

// 2026-12-02 is a Wednesday. 10:00 in Nepal is 04:15 UTC.
const NOW = new Date("2026-12-02T04:15:00.000Z");

test("a Nepal afternoon is still the same date in UTC", () => {
  assert.equal(nepalDateKey(new Date("2026-12-02T18:20:00.000Z")), "2026-12-03");
  assert.equal(nepalDateKey(new Date("2026-12-02T18:10:00.000Z")), "2026-12-02");
});

test("the grid is five two-hour windows from 8 AM", () => {
  assert.deepEqual([...SLOT_START_MINUTES], [480, 600, 720, 840, 960]);
  assert.equal(slotsForDate("2026-12-05", NOW).length, 5);
});

test("Sundays are closed", () => {
  // 2026-12-06 is a Sunday.
  const slots = slotsForDate("2026-12-06", NOW);
  assert.equal(slots.every((slot) => !slot.available), true);
  assert.equal(slots[0]?.reason, "Closed on Sundays");
});

test("today keeps only slots at least two hours away", () => {
  // Now is 10:00 Nepal; 8 AM and 10 AM are gone, 12 PM onwards remains.
  const slots = slotsForDate("2026-12-02", NOW);
  const available = slots.filter((slot) => slot.available).map((slot) => slot.label);

  assert.deepEqual(available, ["12:00 PM – 2:00 PM", "2:00 PM – 4:00 PM", "4:00 PM – 6:00 PM"]);
  assert.equal(slots.find((slot) => slot.label.startsWith("10:00"))?.reason, "Needs 2 hours notice");
});

test("same-day booking closes at 4 PM", () => {
  const late = new Date("2026-12-02T10:30:00.000Z"); // 16:15 in Nepal
  const slots = slotsForDate("2026-12-02", late);
  assert.equal(slots.every((slot) => !slot.available), true);
});

test("same-day booking closes at exactly 4 PM Nepal", () => {
  const atCutoff = new Date("2026-12-02T10:15:00.000Z"); // 16:00 in Nepal
  const slots = slotsForDate("2026-12-02", atCutoff);
  assert.equal(slots.every((slot) => !slot.available), true);
  assert.equal(slots[0]?.reason, "Same-day booking closed at 4 PM");
});

test("malformed and impossible dates are rejected, not rolled over", () => {
  assert.throws(() => slotsForDate("not-a-date", NOW), /Invalid date key/);
  assert.throws(() => slotsForDate("2026-02-30", NOW), /Invalid calendar date/);
  assert.throws(() => nepalInstant("2026-13-01", 600), /Invalid calendar date/);
});

test("past days and far future days are unavailable", () => {
  assert.equal(slotsForDate("2026-12-01", NOW)[0]?.reason, "That day has passed");
  assert.equal(slotsForDate("2026-12-19", NOW)[0]?.reason, "Too far ahead");
});

test("a slot is only bookable when it sits exactly on the grid", () => {
  assert.equal(isOnSlotGrid(nepalInstant("2026-12-03", 8 * 60)), true);
  assert.equal(isOnSlotGrid(nepalInstant("2026-12-03", 9 * 60)), false);
  assert.equal(isOnSlotGrid(nepalInstant("2026-12-06", 8 * 60)), false, "Sunday");
});

test("the windows read as a range and skip Sundays", () => {
  const slots = slotsForDate("2026-12-03", NOW);
  const first = slots[0];
  assert.ok(first);
  assert.equal(first.label, slotLabel(new Date(first.start), new Date(first.end)));
  // The 14-day window holds one Sunday (2026-12-06), which is never bookable.
  const dates = bookableDates(NOW);
  assert.equal(dates.length, 13);
  assert.equal(dates[0], "2026-12-02");
  assert.equal(dates.includes("2026-12-06"), false);
});
