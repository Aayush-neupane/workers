import assert from "node:assert/strict";
import test from "node:test";
import { REVIEW_WINDOW_DAYS, canReviewBooking } from "../../src/features/reviews/rules.ts";

const completed = new Date("2026-12-01T10:00:00.000Z");
const now = new Date("2026-12-03T10:00:00.000Z");

test("a completed booking can be reviewed inside the window", () => {
  assert.equal(canReviewBooking({ status: "COMPLETED", completedAt: completed, hasReview: false, now }), true);
});

test("the window closes after 14 days", () => {
  const late = new Date(completed.getTime() + (REVIEW_WINDOW_DAYS + 1) * 24 * 60 * 60_000);
  assert.equal(canReviewBooking({ status: "COMPLETED", completedAt: completed, hasReview: false, now: late }), false);
});

test("only completed, unreviewed bookings are eligible", () => {
  assert.equal(canReviewBooking({ status: "CANCELLED", completedAt: completed, hasReview: false, now }), false);
  assert.equal(canReviewBooking({ status: "COMPLETED", completedAt: null, hasReview: false, now }), false);
  assert.equal(canReviewBooking({ status: "COMPLETED", completedAt: completed, hasReview: true, now }), false);
});
