import assert from "node:assert/strict";
import test from "node:test";
import { FixedWindowLimiter } from "../../src/lib/rate-limit.ts";

test("allows up to the limit, then reports a retry window", () => {
  let now = 1_000;
  const limiter = new FixedWindowLimiter(() => now);

  assert.equal(limiter.check("api:user", 2, 60_000).allowed, true);
  assert.equal(limiter.check("api:user", 2, 60_000).allowed, true);
  const blocked = limiter.check("api:user", 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterMs, 60_000);

  now += 60_000;
  assert.equal(limiter.check("api:user", 2, 60_000).allowed, true);
});

test("keys are independent and reset clears every window", () => {
  const limiter = new FixedWindowLimiter(() => 5_000);
  limiter.check("a", 1, 60_000);
  assert.equal(limiter.check("b", 1, 60_000).allowed, true);
  assert.equal(limiter.check("a", 1, 60_000).allowed, false);

  limiter.reset();
  assert.equal(limiter.check("a", 1, 60_000).allowed, true);
});
