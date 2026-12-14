import assert from "node:assert/strict";
import test from "node:test";
import { createBookingSchema } from "../../src/contracts/booking.ts";

test("coupon codes normalize to uppercase", () => {
  const parsed = createBookingSchema.safeParse({
    serviceSlug: "tap-and-mixer-repair",
    addressId: "00000000-0000-0000-0000-000000000000",
    slotStart: "2026-12-09T10:00:00+05:45",
    couponCode: "tihar-50",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.couponCode, "TIHAR50");
});

test("short coupon codes are rejected", () => {
  const parsed = createBookingSchema.safeParse({
    serviceSlug: "tap-and-mixer-repair",
    addressId: "00000000-0000-0000-0000-000000000000",
    slotStart: "2026-12-09T10:00:00+05:45",
    couponCode: "AB1",
  });
  assert.equal(parsed.success, false);
});
