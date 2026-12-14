import assert from "node:assert/strict";
import test from "node:test";
import { rate } from "../../src/features/analytics/funnel-rules.ts";

test("funnel rates are null without a denominator", () => {
  assert.equal(rate(3, 0), null);
  assert.equal(rate(0, 0), null);
});

test("funnel rates are fractions", () => {
  assert.equal(rate(3, 10), 0.3);
  assert.equal(rate(10, 10), 1);
});

test("numerator above denominator is NOT clamped by the impl (rate > 1)", () => {
  // Current contract: rate() returns the raw quotient; callers that display
  // a percentage must clamp themselves.
  assert.equal(rate(10, 3), 10 / 3);
});
