import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notifyUser } from "@/features/notifications/notifications";
import { REVIEW_WINDOW_DAYS, canReviewBooking } from "@/features/reviews/rules";

/**
 * A pro asks their customer for a review, once per booking. Gated on the
 * same 14-day window as the review itself; repeat taps return the existing
 * request instead of another notification.
 */
export async function requestCustomerReview(input: {
  workerUserId: string;
  bookingId: string;
}): Promise<{ requested: boolean; already: boolean }> {
  const prisma = getPrisma();
  const worker = await prisma.workerProfile.findUnique({
    where: { userId: input.workerUserId },
    select: { id: true, displayName: true, isActive: true, verificationState: true },
  });
  if (!worker || !worker.isActive || worker.verificationState !== "VERIFIED") {
    throw new AppError("FORBIDDEN", "Only verified pros can ask for reviews.", 403);
  }

  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, workerId: worker.id },
    select: {
      id: true,
      bookingNo: true,
      status: true,
      completedAt: true,
      customerId: true,
      review: { select: { id: true } },
    },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That job does not exist.", 404);
  if (
    !canReviewBooking({
      status: booking.status,
      completedAt: booking.completedAt,
      hasReview: Boolean(booking.review),
    })
  ) {
    throw new AppError("CONFLICT", "Reviews are only open for 14 days after a completed job.", 409);
  }

  const existing = await prisma.notification.findFirst({
    where: { bookingId: booking.id, type: "review_request" },
    select: { id: true },
  });
  if (existing) return { requested: true, already: true };

  await notifyUser({
    userId: booking.customerId,
    type: "review_request",
    title: `${worker.displayName} would love your review`,
    body: `Rate ${booking.bookingNo} while it is fresh — it takes a few seconds.`,
    href: `/bookings/${booking.id}`,
    bookingId: booking.id,
    dedupeKey: `review_request:${booking.id}`,
  });

  return { requested: true, already: false };
}

export { REVIEW_WINDOW_DAYS };
