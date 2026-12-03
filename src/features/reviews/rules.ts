import type { BookingStatus } from "@prisma/client";

export const REVIEW_WINDOW_DAYS = 14;

export function canReviewBooking(input: {
  status: BookingStatus;
  completedAt: Date | null;
  hasReview: boolean;
  now?: Date;
}): boolean {
  if (input.status !== "COMPLETED" || input.hasReview || !input.completedAt) return false;
  const elapsed = (input.now ?? new Date()).getTime() - input.completedAt.getTime();
  return elapsed >= 0 && elapsed <= REVIEW_WINDOW_DAYS * 24 * 60 * 60_000;
}
