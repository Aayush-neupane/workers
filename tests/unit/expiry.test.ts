import assert from "node:assert/strict";
import test from "node:test";
import { shouldExpireBooking } from "../../src/features/booking/expiry-rules.ts";

const now = new Date("2026-12-11T09:00:00+05:45");

// Expiry window narrowed 120m -> 30m (<= EXPIRY_WINDOW_MINUTES).
test("an unassigned cash booking expires inside the thirty-minute window", () => {
  assert.equal(
    shouldExpireBooking(
      {
        status: "AWAITING_WORKER",
        slotStart: new Date("2026-12-11T09:30:00+05:45"),
        paymentMethod: "CASH",
        paymentStatus: "UNPAID",
      },
      now,
    ),
    true,
  );
});

test("a booking outside the window stays open", () => {
  assert.equal(
    shouldExpireBooking(
      {
        status: "AWAITING_WORKER",
        slotStart: new Date("2026-12-11T14:00:00+05:45"),
        paymentMethod: "CASH",
        paymentStatus: "UNPAID",
      },
      now,
    ),
    false,
  );
});

test("an assigned booking never expires, even near its slot", () => {
  assert.equal(
    shouldExpireBooking(
      {
        status: "CONFIRMED",
        slotStart: new Date("2026-12-11T09:15:00+05:45"),
        paymentMethod: "CASH",
        paymentStatus: "UNPAID",
      },
      now,
    ),
    false,
  );
});

test("a paid online booking is left for the office to refund", () => {
  assert.equal(
    shouldExpireBooking(
      {
        status: "AWAITING_WORKER",
        slotStart: new Date("2026-12-11T09:30:00+05:45"),
        paymentMethod: "ESEWA",
        paymentStatus: "PAID",
      },
      now,
    ),
    false,
  );
});
