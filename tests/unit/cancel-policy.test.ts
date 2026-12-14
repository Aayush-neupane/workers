import assert from "node:assert/strict";
import test from "node:test";
import { cancelWindowStart, customerCancelBlocked } from "../../src/features/booking/cancel-policy.ts";
import { LIMITS } from "../../src/lib/rate-limit.ts";

test("allows 5 cancels per window; blocked once the count reaches the limit", () => {
  assert.equal(LIMITS.cancelPerDay.limit, 5);
  assert.equal(customerCancelBlocked(0), false);
  assert.equal(customerCancelBlocked(4), false);
  assert.equal(customerCancelBlocked(5), true);
  assert.equal(customerCancelBlocked(40), true);
});

test("window starts 24h before now", () => {
  const now = 1_700_000_000_000;
  assert.equal(cancelWindowStart(now).getTime(), now - 24 * 60 * 60_000);
});
