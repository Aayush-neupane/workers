import "server-only";
import type { CreateReviewInput } from "@/contracts/reviews";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notifyUser } from "@/features/notifications/notifications";
import { canReviewBooking } from "./rules";

export { REVIEW_WINDOW_DAYS, canReviewBooking } from "./rules";

export async function createReview(input: {
  bookingId: string;
  customerId: string;
  payload: CreateReviewInput;
}): Promise<{ reviewId: string }> {
  const prisma = getPrisma();

  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({
      where: { id: input.bookingId, customerId: input.customerId },
      select: {
        id: true,
        bookingNo: true,
        status: true,
        completedAt: true,
        workerId: true,
        review: { select: { id: true } },
        worker: { select: { userId: true, displayName: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    if (
      !canReviewBooking({
        status: booking.status,
        completedAt: booking.completedAt,
        hasReview: Boolean(booking.review),
      })
    ) {
      throw new AppError(
        "CONFLICT",
        booking.review
          ? "You already reviewed this booking."
          : "Reviews open for 14 days after a completed booking.",
        409,
      );
    }
    if (!booking.workerId || !booking.worker) {
      throw new AppError("CONFLICT", "This booking has no pro to review.", 409);
    }

    const review = await tx.review.create({
      data: {
        bookingId: booking.id,
        workerId: booking.workerId,
        customerId: input.customerId,
        rating: input.payload.rating,
        text: input.payload.text ?? "",
      },
      select: { id: true },
    });

    const aggregate = await tx.review.aggregate({
      where: { workerId: booking.workerId },
      _avg: { rating: true },
      _count: { _all: true },
    });
    await tx.workerProfile.update({
      where: { id: booking.workerId },
      data: {
        ratingAvg: aggregate._avg.rating,
        ratingCount: aggregate._count._all,
      },
    });

    return {
      reviewId: review.id,
      bookingNo: booking.bookingNo,
      workerUserId: booking.worker.userId,
    };
  });

  await notifyUser({
    userId: result.workerUserId,
    type: "review_received",
    title: "New review",
    body: `You received a ${input.payload.rating}-star review for ${result.bookingNo}.`,
    href: "/worker/jobs",
    bookingId: input.bookingId,
  });

  return { reviewId: result.reviewId };
}

export type ServiceReviewSummary = {
  average: number | null;
  count: number;
  reviews: { rating: number; text: string; createdAt: string }[];
};

export type PublicReview = {
  serviceName: string;
  serviceSlug: string;
  rating: number;
  text: string;
  createdAt: string;
};

export type PublicReviewSummary = {
  average: number | null;
  count: number;
  reviews: PublicReview[];
};

/** Real reviews across the catalog for the public home page. Never invented. */
export async function getPublicReviewSummary(limit = 3): Promise<PublicReviewSummary> {
  const prisma = getPrisma();
  const [aggregate, rows] = await Promise.all([
    prisma.review.aggregate({ _avg: { rating: true }, _count: { _all: true } }),
    prisma.review.findMany({
      where: { text: { not: "" } },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        rating: true,
        text: true,
        createdAt: true,
        booking: { select: { service: { select: { name: true, slug: true } } } },
      },
    }),
  ]);

  return {
    average: aggregate._avg.rating,
    count: aggregate._count._all,
    reviews: rows.map((row) => ({
      serviceName: row.booking.service.name,
      serviceSlug: row.booking.service.slug,
      rating: row.rating,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function getServiceReviewSummary(
  serviceId: string,
  limit = 5,
): Promise<ServiceReviewSummary> {
  const prisma = getPrisma();
  const [aggregate, rows] = await Promise.all([
    prisma.review.aggregate({
      where: { booking: { serviceId } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.review.findMany({
      where: { booking: { serviceId }, text: { not: "" } },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { rating: true, text: true, createdAt: true },
    }),
  ]);

  return {
    average: aggregate._avg.rating,
    count: aggregate._count._all,
    reviews: rows.map((row) => ({
      rating: row.rating,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}
