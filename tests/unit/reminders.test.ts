import assert from "node:assert/strict";
import test from "node:test";
import { REMINDER_MIN_LEAD_MS, reminderDedupeKey, reminderSendAt } from "../../src/features/booking/reminder-rules.ts";

test("schedules only when the send time clears the lead window", () => {
  const slot = new Date("2026-12-10T10:00:00+05:45");
  const now = new Date("2026-12-09T08:00:00+05:45").getTime();
  assert.deepEqual(
    reminderSendAt(slot, 24, now)?.toISOString(),
    new Date("2026-12-09T10:00:00+05:45").toISOString(),
  );
  assert.deepEqual(
    reminderSendAt(slot, 2, now)?.toISOString(),
    new Date("2026-12-10T08:00:00+05:45").toISOString(),
  );
});

test("skips reminders inside the lead window", () => {
  const slot = new Date("2026-12-10T10:00:00+05:45");
  const late = slot.getTime() - REMINDER_MIN_LEAD_MS + 1;
  assert.equal(reminderSendAt(slot, 2, late), null);
  assert.equal(reminderSendAt(slot, 24, slot.getTime()), null);
});

test("dedupe keys are stable per booking, kind and slot", () => {
  const slot = new Date("2026-12-10T10:00:00+05:45");
  const moved = new Date("2026-12-11T10:00:00+05:45");
  assert.equal(
    reminderDedupeKey("b1", "24h", slot),
    `reminder:b1:24h:${slot.toISOString()}:sms`,
  );
  assert.notEqual(reminderDedupeKey("b1", "24h", slot), reminderDedupeKey("b1", "2h", slot));
  assert.notEqual(reminderDedupeKey("b1", "24h", slot), reminderDedupeKey("b1", "24h", moved));
});
