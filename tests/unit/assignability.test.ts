import assert from "node:assert/strict";
import test from "node:test";
import { assignability } from "../../src/features/booking/assignability.ts";
import { nepalInstant } from "../../src/lib/time.ts";

// 2026-12-02 is a Wednesday (weekday 3). Working hours 08:00–18:00.
const WED_HOURS = [{ weekday: 3, startMinute: 480, endMinute: 1080 }];
const at = (minute: number, dateKey = "2026-12-02") => nepalInstant(dateKey, minute);

const slot = { id: "this-job", slotStart: at(600), slotEnd: at(720) };
const pro = (bookings: { id: string; slotStart: Date; slotEnd: Date }[], dailyCap = 4) => ({
  dailyCap,
  availability: WED_HOURS,
  bookings,
});

test("a pro inside working hours with no clash is free", () => {
  assert.deepEqual(assignability(pro([]), slot), { available: true, reason: null });
});

test("a slot outside working hours is not free", () => {
  const early = { id: "x", slotStart: at(300), slotEnd: at(420) };
  assert.deepEqual(assignability(pro([]), early), { available: false, reason: "outside-hours" });
});

test("an overlapping live booking blocks the pro", () => {
  const clash = { id: "other", slotStart: at(660), slotEnd: at(780) };
  assert.deepEqual(assignability(pro([clash]), slot), { available: false, reason: "booked" });
});

test("back-to-back bookings do not clash (half-open slots)", () => {
  const before = { id: "other", slotStart: at(480), slotEnd: at(600) };
  const after = { id: "later", slotStart: at(720), slotEnd: at(840) };
  assert.equal(assignability(pro([before, after]), slot).available, true);
});

test("the job being reassigned never blocks its own pro", () => {
  const own = { id: "this-job", slotStart: at(600), slotEnd: at(720) };
  assert.equal(assignability(pro([own]), slot).available, true);
});

test("the daily cap counts only that Nepal day", () => {
  const early = { id: "a", slotStart: at(480), slotEnd: at(600) };
  const late = { id: "b", slotStart: at(840), slotEnd: at(960) };
  const otherDay = { id: "c", slotStart: at(600, "2026-12-03"), slotEnd: at(720, "2026-12-03") };
  assert.equal(assignability(pro([early, late], 2), slot).reason, "day-full");
  assert.equal(assignability(pro([early, otherDay], 2), slot).available, true);
});
