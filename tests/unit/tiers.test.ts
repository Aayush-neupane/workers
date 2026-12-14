import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { milestoneHit, tierFor } from "../../src/features/worker/tiers.ts";

describe("pro tiers", () => {
  it("grades by finished-job count", () => {
    assert.equal(tierFor(0), "new");
    assert.equal(tierFor(3), "rising");
    assert.equal(tierFor(10), "trusted");
    assert.equal(tierFor(50), "top");
  });

  it("boundary counts fall on the documented side of each threshold", () => {
    assert.equal(tierFor(1), "rising");
    assert.equal(tierFor(2), "rising");
    assert.equal(tierFor(9), "rising");
    assert.equal(tierFor(49), "trusted");
    assert.equal(tierFor(51), "top");
  });

  it("celebrates only milestone counts", () => {
    assert.equal(milestoneHit(10), true);
    assert.equal(milestoneHit(50), true);
    assert.equal(milestoneHit(100), true);
    assert.equal(milestoneHit(11), false);
    assert.equal(milestoneHit(0), false);
  });
});
