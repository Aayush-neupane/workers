import assert from "node:assert/strict";
import test from "node:test";
import { MAX_REVIEW_PHOTOS, reviewPhotosVisible } from "../../src/features/reviews/photo-rules.ts";

test("review photos follow the review status", () => {
  assert.equal(reviewPhotosVisible("APPROVED"), true);
  assert.equal(reviewPhotosVisible("PENDING"), false);
  assert.equal(reviewPhotosVisible("REJECTED"), false);
  assert.equal(MAX_REVIEW_PHOTOS, 3);
});
