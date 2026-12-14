import "server-only";
import type { Prisma } from "@prisma/client";
import type { CreateReviewInput } from "@/contracts/reviews";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { notifyUser } from "@/features/notifications/notifications";
import { canReviewBooking } from "./rules";
import { toPhotoViews, type ReviewPhotoView } from "./photos";

export { REVIEW_WINDOW_DAYS, canReviewBooking } from "./rules";

type Tx = Prisma.TransactionClient;

/** Worker aggregates count approved reviews only, so hidden reviews never move pay or rank. */
async function recomputeWorkerRating(tx: Tx, workerId: string): Promise<void> {
  const aggregate = await tx.review.aggregate({
    where: { workerId, status: "APPROVED" },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await tx.workerProfile.update({
    where: { id: workerId },
    data: {
      ratingAvg: aggregate._avg.rating,
      ratingCount: aggregate._count._all,
    },
  });
}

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
        status: true,
        completedAt: true,
        workerId: true,
        worker: { select: { userId: true } },
        review: { select: { id: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    if (booking.worker?.userId === input.customerId) {
      throw new AppError("FORBIDDEN", "You cannot review your own job.", 403);
    }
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
    if (!booking.workerId) {
      throw new AppError("CONFLICT", "This booking has no pro to review.", 409);
    }

    let review: { id: string };
    try {
      review = await tx.review.create({
        data: {
          bookingId: booking.id,
          workerId: booking.workerId,
          customerId: input.customerId,
          rating: input.payload.rating,
          text: input.payload.text ?? "",
        },
        select: { id: true },
      });
    } catch (error) {
      // Unique bookingId: a racing double-submit is a conflict, not a 500.
      if ((error as { code?: string }).code === "P2002") {
        throw new AppError("CONFLICT", "You already reviewed this booking.", 409);
      }
      throw error;
    }

    return { reviewId: review.id };
  });

  return { reviewId: result.reviewId };
}

export type WorkerReviewItem = {
  id: string;
  rating: number;
  text: string;
  createdAt: string;
  bookingNo: string;
  serviceName: string;
  customerName: string;
  photos: ReviewPhotoView[];
};

/** Approved reviews for a pro's own tab. Rejected and pending stay hidden. */
export async function listWorkerReviews(userId: string): Promise<{
  profile: { displayName: string; ratingAvg: number | null; ratingCount: number } | null;
  reviews: WorkerReviewItem[];
}> {
  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true, displayName: true, ratingAvg: true, ratingCount: true },
  });
  if (!profile) return { profile: null, reviews: [] };

  const rows = await prisma.review.findMany({
    where: { workerId: profile.id, status: "APPROVED" },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      rating: true,
      text: true,
      createdAt: true,
      photos: { select: { id: true, storageKey: true } },
      booking: { select: { bookingNo: true, service: { select: { name: true } } } },
      customer: { select: { name: true } },
    },
  });
  return {
    profile: {
      displayName: profile.displayName,
      ratingAvg: profile.ratingAvg,
      ratingCount: profile.ratingCount,
    },
    reviews: rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
      bookingNo: row.booking.bookingNo,
      serviceName: row.booking.service.name,
      customerName: row.customer.name,
      photos: toPhotoViews(row.photos),
    })),
  };
}

export type ReviewQueueItem = {
  id: string;
  rating: number;
  text: string;
  createdAt: string;
  bookingNo: string;
  serviceName: string;
  workerName: string;
  customerName: string;
  photos: ReviewPhotoView[];
};

/** Pending reviews for the office queue, newest first. */
export async function listReviewQueue(limit = 30): Promise<ReviewQueueItem[]> {
  const rows = await getPrisma().review.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      rating: true,
      text: true,
      createdAt: true,
      photos: { select: { id: true, storageKey: true } },
      booking: { select: { bookingNo: true, service: { select: { name: true } } } },
      worker: { select: { displayName: true, userId: true } },
      customer: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    rating: row.rating,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    bookingNo: row.booking.bookingNo,
    serviceName: row.booking.service.name,
    workerName: row.worker.displayName,
    customerName: row.customer.name,
    photos: toPhotoViews(row.photos),
  }));
}

/** Approve publishes the review (aggregate + pro notification); reject hides it for good. */
export async function decideReview(input: {
  reviewId: string;
  actorUserId: string;
  decision: "approve" | "reject";
}): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const review = await tx.review.findUnique({
      where: { id: input.reviewId },
      select: {
        id: true,
        status: true,
        rating: true,
        bookingId: true,
        workerId: true,
        booking: { select: { bookingNo: true } },
        worker: { select: { userId: true } },
      },
    });
    if (!review) throw new AppError("NOT_FOUND", "That review does not exist.", 404);
    if (review.status !== "PENDING") {
      throw new AppError("CONFLICT", "That review is already decided.", 409);
    }

    const claimed = await tx.review.updateMany({
      where: { id: review.id, status: "PENDING" },
      data: { status: input.decision === "approve" ? "APPROVED" : "REJECTED", reviewedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new AppError("CONFLICT", "That review is already decided.", 409);
    }

    // Recompute on both decisions: aggregates derive from APPROVED rows only.
    await recomputeWorkerRating(tx, review.workerId);

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: input.decision === "approve" ? "REVIEW_APPROVE" : "REVIEW_REJECT",
      entityType: "review",
      entityId: review.id,
    });

    if (input.decision === "approve") {
      await notifyUser({
        userId: review.worker.userId,
        type: "review_received",
        title: "New review",
        body: `You received a ${review.rating}-star review for ${review.booking.bookingNo}.`,
        href: "/worker/jobs",
        bookingId: review.bookingId,
      });
    }
  });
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
  const approved = { status: "APPROVED" } as const;
  const [aggregate, rows] = await Promise.all([
    prisma.review.aggregate({
      where: approved,
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.review.findMany({
      where: { ...approved, text: { not: "" } },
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
      where: { booking: { serviceId }, status: "APPROVED" },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.review.findMany({
      where: { booking: { serviceId }, status: "APPROVED", text: { not: "" } },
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
