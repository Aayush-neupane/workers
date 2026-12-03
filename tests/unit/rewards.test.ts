import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  discountForPoints,
  pointsFor,
  REDEEM_DISCOUNT_PAISA,
  REDEEM_POINTS,
} from "../../src/features/rewards/rules.ts";

describe("reward rules", () => {
  it("earns one point per full Rs 100", () => {
    assert.equal(pointsFor(0), 0);
    assert.equal(pointsFor(9_999), 0);
    assert.equal(pointsFor(10_000), 1);
    assert.equal(pointsFor(200_000), 20);
    assert.equal(pointsFor(259_900), 25);
  });

  it("rejects bad amounts", () => {
    assert.throws(() => pointsFor(-1));
    assert.throws(() => pointsFor(100.5));
  });

  it("gives Rs 50 off only with enough points, capped at the price", () => {
    assert.equal(discountForPoints(REDEEM_POINTS - 1, 100_000), 0);
    assert.equal(discountForPoints(REDEEM_POINTS, 100_000), REDEEM_DISCOUNT_PAISA);
    assert.equal(discountForPoints(250, 2_000), 2_000);
  });
});
