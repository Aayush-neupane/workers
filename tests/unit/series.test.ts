import assert from "node:assert/strict";
import test from "node:test";
import { nepalWeekdayMinute, nextWeeklySlot } from "../../src/features/booking/series-rules.ts";

test("nepal weekday and minute use Kathmandu wall time", () => {
  // 2026-12-09 10:00 +05:45 = Wednesday 10:00 NPT.
  const slot = new Date("2026-12-09T10:00:00+05:45");
  assert.deepEqual(nepalWeekdayMinute(slot), { weekday: 3, startMinute: 600 });
});

test("Sunday is weekday 0 and midnight is minute 0", () => {
  // 2026-12-06 is a Sunday; 00:00 Nepal wall time.
  const sundayMidnight = new Date("2026-12-06T00:00:00+05:45");
  assert.deepEqual(nepalWeekdayMinute(sundayMidnight), { weekday: 0, startMinute: 0 });

  const fromSaturday = new Date("2026-12-05T10:00:00+05:45");
  const next = nextWeeklySlot(fromSaturday, 0, 0);
  assert.equal(next.toISOString(), sundayMidnight.toISOString());
});

test("next weekly slot is strictly in the future", () => {
  const from = new Date("2026-12-09T10:00:01+05:45");
  const next = nextWeeklySlot(from, 3, 600);
  assert.equal(next.toISOString(), new Date("2026-12-16T10:00:00+05:45").toISOString());

  const earlier = nextWeeklySlot(new Date("2026-12-09T09:00:00+05:45"), 3, 600);
  assert.equal(earlier.toISOString(), new Date("2026-12-09T10:00:00+05:45").toISOString());
});

test("a 2-week plan skips one week after the first match", () => {
  const from = new Date("2026-12-09T10:00:01+05:45");
  const next = nextWeeklySlot(from, 3, 600, 2);
  assert.equal(next.toISOString(), new Date("2026-12-23T10:00:00+05:45").toISOString());
});

test("a 4-week plan keeps the weekday and time", () => {
  const from = new Date("2026-12-09T10:00:01+05:45");
  const next = nextWeeklySlot(from, 3, 600, 4);
  assert.equal(next.toISOString(), new Date("2027-01-06T10:00:00+05:45").toISOString());
});
