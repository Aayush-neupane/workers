import "server-only";
import type { BookingEventType, BookingStatus, Prisma, Role } from "@prisma/client";
import type { CreateBookingInput } from "@/contracts/booking";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { signedReadUrl } from "@/lib/storage";
import { getAdminSettings } from "@/features/admin/settings";
import { canReviewBooking } from "@/features/reviews/reviews";
import { createLogger } from "@/lib/logger";
import { nepalDateKey } from "@/lib/time";
import { generateCompletionCode, hashCompletionCode, openCompletionCode, requestFingerprint, sealCompletionCode, verifyCompletionCode } from "./code";
import { prepareAssignment } from "./dispatch";
import { notifyUser } from "@/features/notifications/notifications";
import {
  smsBookingRequested,
  smsCompleted,
  smsEnRoute,
  smsWorkerAssigned,
} from "./notify";
import { assertTransition, canTransition, customerMayCancel, type WorkerStatusAction, WORKER_STATUS_ACTIONS } from "./state";
import { cancelWindowStart, customerCancelBlocked } from "./cancel-policy.ts";
import { cancelReminders, scheduleReminders } from "./reminders";
import { cancelSlaAlarm, scheduleSlaAlarm } from "./sla";
import { limiter } from "@/lib/rate-limit";
import { redeemableCoupon } from "@/features/admin/coupons";
import { remainingCommissionPaisa } from "@/features/payments/refund";
import { maybeCreateNextInstance } from "./series";
import { milestoneHit } from "@/features/worker/tiers";
import { notifyOffice } from "./notify";
import { MAX_REVIEW_PHOTOS, reviewPhotosVisible } from "@/features/reviews/photo-rules";
import { toPhotoViews, type ReviewPhotoView } from "@/features/reviews/photos";
import { resolveBookableSlot } from "./slots";
import { assertSlotFree } from "./reschedule";
import { isSameDaySlot, sameDaySurchargePaisa } from "./urgency";
import { canReschedule as bookingCanReschedule } from "./reschedule-rules";
import {
  awardBookingCompletion,
  redeemRewardsAtCheckout,
  returnRedeemedPoints,
  reverseEarnBonus,
  rewardReferralOnFirstCompletion,
} from "@/features/rewards/rewards";

const logger = createLogger();

/** A completion code must be used (or re-minted) within a day of minting. */
const CODE_TTL_MS = 24 * 60 * 60_000;
/** Hard cumulative cap on wrong-code attempts per code generation. */
const MAX_CODE_REJECTS_PER_CODE = 10;

type TxClient = Prisma.TransactionClient;

/** Post-commit notification guard: a ping failure must never 500 a committed write. */
async function safePostCommit(label: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    logger.warn("booking.post_commit_failed", { label, error });
  }
}

function codeMintedAt(booking: { codeRequestedAt: Date | null; createdAt: Date }): Date {
  return booking.codeRequestedAt ?? booking.createdAt;
}

/**
 * Append-only commission reversal for voided bookings. Runs whether or not
 * the ledger was already settled (a settled row still gets its reversing
 * adjustment); a zero reversal still closes an unsettled ledger.
 */
async function reverseLedgerIfNeeded(
  tx: TxClient,
  booking: {
    id: string;
    ledger: { id: string; workerId: string; commissionPaisa: number; isSettled: boolean } | null;
    adjustments: { amountPaisa: number }[];
  },
  reason: string,
): Promise<void> {
  if (!booking.ledger) return;
  // A ledger exists only where completion incremented completedJobs, so
  // voiding it (DISPUTED -> CANCELLED) must reverse that tier counter too.
  await tx.workerProfile.updateMany({
    where: { id: booking.ledger.workerId, completedJobs: { gt: 0 } },
    data: { completedJobs: { decrement: 1 } },
  });
  const adjustmentPaisa = booking.adjustments.reduce((sum, a) => sum + a.amountPaisa, 0);
  const reversal = remainingCommissionPaisa(booking.ledger.commissionPaisa, adjustmentPaisa);
  if (reversal > 0) {
    await tx.commissionAdjustment.create({
      data: {
        workerId: booking.ledger.workerId,
        bookingId: booking.id,
        amountPaisa: -reversal,
        reason,
      },
    });
  }
  if (!booking.ledger.isSettled) {
    await tx.commissionLedger.update({
      where: { id: booking.ledger.id },
      data: { isSettled: true, settledAt: new Date() },
    });
  }
}

const bookingInclude = {
  service: { select: { slug: true, name: true, durationMinutes: true } },
  worker: {
    select: {
      id: true,
      displayName: true,
      ratingAvg: true,
      ratingCount: true,
      completedJobs: true,
    },
  },
  company: { select: { id: true, name: true, billingMode: true } },
  events: { orderBy: { createdAt: "asc" as const } },
  address: { select: { label: true, street: true, landmark: true, ward: true } },
  review: { select: { id: true, rating: true, text: true, createdAt: true, status: true, photos: { select: { id: true, storageKey: true } } } },
  rescheduleRequests: {
    where: { status: "PENDING" as const },
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { id: true, slotStart: true, slotEnd: true, reason: true, requestedByUserId: true },
  },
  photos: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, kind: true, storageKey: true },
  },
  parts: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, name: true, amountPaisa: true, status: true, createdAt: true },
  },
} satisfies Prisma.BookingInclude;

type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export type BookingView = {
  id: string;
  bookingNo: string;
  status: BookingStatus;
  slotStart: string;
  slotEnd: string;
  ward: number;
  addressText: string;
  addressLabel: string | null;
  customerNote: string;
  estimatePaisa: number;
  surchargePaisa: number;
  urgency: "STANDARD" | "SAME_DAY";
  discountPaisa: number;
  finalPaisa: number | null;
  paymentMethod: string;
  paymentStatus: string;
  canRevealCode: boolean;
  canCancel: boolean;
  seriesId: string | null;
  worker: {
    id: string;
    name: string;
    ratingAvg: number | null;
    ratingCount: number;
    completedJobs: number;
  } | null;
  company: { id: string; name: string; billingMode: "CASH" | "MONTHLY" } | null;
  service: { slug: string; name: string; durationMinutes: number };
  events: { type: BookingEventType; note: string | null; createdAt: string }[];
  review: {
    id: string;
    rating: number;
    text: string;
    createdAt: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    photos: ReviewPhotoView[];
    canAddPhoto: boolean;
  } | null;
  canReview: boolean;
  reschedule: {
    requestId: string;
    slotStart: string;
    slotEnd: string;
    reason: string;
    requestedByUserId: string;
  } | null;
  canReschedule: boolean;
  photos: { id: string; kind: "BEFORE" | "AFTER"; url: string }[];
  parts: {
    id: string;
    name: string;
    amountPaisa: number;
    status: "REQUESTED" | "APPROVED" | "DECLINED";
    createdAt: string;
  }[];
  createdAt: string;
};

/**
 * Internal office notes never reach customers or pros: offered-to names,
 * decline reasons, code-rejection details, escalation reasons and office
 * refund instructions are redacted to a null note. The office sees all.
 */
function safeNoteForViewer(
  event: { type: BookingEventType; note: string | null },
  role: "customer" | "worker" | "admin",
): string | null {
  if (role === "admin") return event.note;
  if (!event.note) return null;
  switch (event.type) {
    case "OFFERED":
    case "DECLINED":
    case "CODE_REJECTED":
    case "ESCALATED":
      return null;
    case "CANCELLED":
      return event.note.startsWith("OFFICE REFUND REQUIRED") ? "Cancelled" : event.note;
    case "NOTE":
      return event.note.startsWith("Reschedule requested:") ||
        event.note.startsWith("Weekly repeat ended") ||
        event.note.startsWith("Weekly repeat cancelled")
        ? event.note
        : null;
    default:
      return event.note;
  }
}

function toView(row: BookingRow, viewer: { role: "customer" | "worker" | "admin" }): BookingView {
  return {
    id: row.id,
    bookingNo: row.bookingNo,
    status: row.status,
    slotStart: row.slotStart.toISOString(),
    slotEnd: row.slotEnd.toISOString(),
    ward: row.ward,
    addressText: row.addressText,
    addressLabel: viewer.role === "customer" ? (row.address?.label ?? null) : null,
    customerNote: row.customerNote,
    estimatePaisa: row.estimatePaisa,
    surchargePaisa: row.surchargePaisa,
    urgency: row.urgency,
    discountPaisa: row.discountPaisa,
    finalPaisa: row.finalPaisa,
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentStatus,
    canRevealCode:
      viewer.role === "customer" &&
      row.status === "AWAITING_CONFIRMATION" &&
      Boolean(row.completionCodeEnc),
    canCancel: viewer.role === "customer" && customerMayCancel(row.status),
    seriesId: row.seriesId,
    worker: row.worker
      ? {
          id: row.worker.id,
          name: row.worker.displayName,
          ratingAvg: row.worker.ratingAvg,
          ratingCount: row.worker.ratingCount,
          completedJobs: row.worker.completedJobs,
        }
      : null,
    company: row.company
      ? {
          id: row.company.id,
          name: row.company.name,
          billingMode: row.company.billingMode,
        }
      : null,
    service: row.service,
    events: row.events.map((event) => ({
      type: event.type,
      note: safeNoteForViewer(event, viewer.role),
      createdAt: event.createdAt.toISOString(),
    })),
    review: row.review
      ? {
          id: row.review.id,
          rating: row.review.rating,
          text: row.review.text,
          createdAt: row.review.createdAt.toISOString(),
          status: row.review.status,
          photos:
            viewer.role === "customer" || reviewPhotosVisible(row.review.status)
              ? toPhotoViews(row.review.photos)
              : [],
          canAddPhoto:
            viewer.role === "customer" && row.review.photos.length < MAX_REVIEW_PHOTOS,
        }
      : null,
    canReview:
      viewer.role === "customer" &&
      canReviewBooking({
        status: row.status,
        completedAt: row.completedAt,
        hasReview: Boolean(row.review),
      }),
    reschedule: row.rescheduleRequests[0]
      ? {
          requestId: row.rescheduleRequests[0].id,
          slotStart: row.rescheduleRequests[0].slotStart.toISOString(),
          slotEnd: row.rescheduleRequests[0].slotEnd.toISOString(),
          reason: row.rescheduleRequests[0].reason,
          requestedByUserId: row.rescheduleRequests[0].requestedByUserId,
        }
      : null,
    canReschedule: bookingCanReschedule(row.status),
    photos: row.photos
      // Defensive: once BookingPhoto.confirmedAt exists, hidden ticks stay
      // out of every view; before that column lands this shows all photos.
      .filter((photo) => (photo as { confirmedAt?: Date | null }).confirmedAt !== null)
      .map((photo) => ({
        id: photo.id,
        kind: photo.kind,
        url: signedReadUrl(photo.storageKey),
      })),
    parts: row.parts.map((part) => ({
      id: part.id,
      name: part.name,
      amountPaisa: part.amountPaisa,
      status: part.status,
      createdAt: part.createdAt.toISOString(),
    })),
    createdAt: row.createdAt.toISOString(),
  };
}

function addressLine(address: {
  label: string;
  street: string;
  landmark: string | null;
  ward: number;
}): string {
  return [address.street, address.landmark, `Ward ${address.ward}`].filter(Boolean).join(", ");
}

export async function nextBookingNumber(tx: Prisma.TransactionClient): Promise<string> {
  await tx.setting.upsert({
    where: { key: "booking_counter" },
    update: {},
    create: { key: "booking_counter", value: { n: 0 } },
  });

  const year = nepalDateKey(new Date()).slice(0, 4);
  const prefix = `SD-${year}-`;

  // A restore, a seed or a booking written outside this function can leave the
  // counter behind the rows already in the table. Take the higher of the two
  // so a reset counter can never collide with an existing booking number.
  const existing = await tx.$queryRaw<{ max: number }[]>`
    SELECT COALESCE(MAX(CAST(SUBSTRING("bookingNo" FROM '([0-9]+)$') AS integer)), 0) AS max
    FROM bookings
    WHERE "bookingNo" LIKE ${`${prefix}%`}
  `;
  const floor = Number(existing[0]?.max ?? 0);

  const rows = await tx.$queryRaw<{ n: number }[]>`
    UPDATE settings
    SET value = jsonb_set(
          value,
          '{n}',
          to_jsonb(GREATEST(COALESCE((value->>'n')::int, 0), ${floor}) + 1)
        ),
        "updatedAt" = now()
    WHERE key = 'booking_counter'
    RETURNING COALESCE((value->>'n')::int, 0) AS n
  `;

  const sequence = rows[0]?.n ?? floor + 1;
  return `${prefix}${String(sequence).padStart(4, "0")}`;
}

export type CreatedBooking = {
  bookingId: string;
  bookingNo: string;
  status: BookingStatus;
  discountPaisa: number;
};

/**
 * Creates a booking with an Idempotency-Key. The key, booking and events are
 * written in one transaction, so a double tap produces exactly one booking.
 */
export async function createBooking(input: {
  actor: { userId: string; roles: Role[] };
  payload: CreateBookingInput;
  idempotencyKey: string;
}): Promise<CreatedBooking> {
  const settings = await getAdminSettings();
  if (input.payload.paymentMethod !== "CASH" && !settings.featureFlags.online_payments) {
    throw new AppError("CONFLICT", "Online payments are not available yet.", 503);
  }
  if (input.payload.useRewards && !settings.featureFlags.rewards) {
    throw new AppError("CONFLICT", "Rewards are not available yet.", 503);
  }

  const prisma = getPrisma();
  const fingerprint = requestFingerprint({
    serviceSlug: input.payload.serviceSlug,
    addressId: input.payload.addressId,
    slotStart: input.payload.slotStart,
    urgency: input.payload.urgency,
    companyId: input.payload.companyId ?? "",
    customerNote: input.payload.customerNote ?? "",
    paymentMethod: input.payload.paymentMethod,
    useRewards: input.payload.useRewards ? "1" : "0",
    requestedWorkerId: input.payload.requestedWorkerId ?? "",
    couponCode: input.payload.couponCode ?? "",
  });

  const existingKey = await prisma.idempotencyKey.findFirst({
    where: { key: input.idempotencyKey, expiresAt: { gt: new Date() } },
    select: { userId: true, requestHash: true, response: true },
  });
  if (existingKey) {
    if (existingKey.userId !== input.actor.userId || existingKey.requestHash !== fingerprint) {
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    const replay = existingKey.response as CreatedBooking | null;
    if (!replay) throw new AppError("CONFLICT", "That request is still processing.", 409);
    return replay;
  }

  const [address, service] = await Promise.all([
    prisma.address.findFirst({
      where: { id: input.payload.addressId, userId: input.actor.userId },
    }),
    prisma.service.findFirst({
      where: { slug: input.payload.serviceSlug, isActive: true },
      select: {
        id: true,
        name: true,
        basePricePaisa: true,
        pricingModel: true,
        category: { select: { commissionBps: true } },
      },
    }),
  ]);

  if (!address) {
    throw new AppError("VALIDATION", "Choose one of your saved addresses.", 422, {
      addressId: ["That address is not yours."],
    });
  }
  if (!service) throw new AppError("NOT_FOUND", "That service does not exist.", 404);
  if (service.pricingModel === "INSPECTION_QUOTE" || service.pricingModel === "CUSTOM_QUOTE") {
    throw new AppError("VALIDATION", "This service is quoted. Request a quote instead.", 422, {
      serviceSlug: ["This service needs a quote."],
    });
  }

  let requestedWorkerId: string | null = null;
  if (input.payload.requestedWorkerId) {
    const requested = await prisma.workerProfile.findFirst({
      where: {
        id: input.payload.requestedWorkerId,
        isActive: true,
        verificationState: "VERIFIED",
        services: { some: { serviceId: service.id } },
      },
      select: { id: true, userId: true },
    });
    if (!requested || requested.userId === input.actor.userId) {
      throw new AppError("VALIDATION", "That pro cannot take this job. Choose another or no preference.", 422, {
        requestedWorkerId: ["That pro is not available for this service."],
      });
    }
    requestedWorkerId = requested.id;
  }

  const slotStart = new Date(input.payload.slotStart);
  const slot = resolveBookableSlot(slotStart, new Date());
  if (!slot.ok) {
    throw new AppError("VALIDATION", slot.message, 422, { slotStart: [slot.message] });
  }

  let companyId: string | null = null;
  if (input.payload.companyId) {
    const membership = await prisma.companyMember.findUnique({
      where: {
        companyId_userId: {
          companyId: input.payload.companyId,
          userId: input.actor.userId,
        },
      },
      select: { company: { select: { id: true, isActive: true } } },
    });
    if (!membership || !membership.company.isActive) {
      throw new AppError("VALIDATION", "You are not a member of that company.", 422, {
        companyId: ["Ask the office to add you to the company first."],
      });
    }
    companyId = membership.company.id;
  }

  const slotEnd = slot.end;
  if (input.payload.urgency === "SAME_DAY" && !isSameDaySlot(slotStart, new Date())) {
    throw new AppError("VALIDATION", "Same-day dispatch is only for today's slots.", 422, {
      urgency: ["Pick a slot later today."],
    });
  }
  // Same-day surcharge applies to ANY booking for today, whatever urgency
  // toggle was picked: the cost is the short-notice dispatch, not the label.
  const surchargePaisa = isSameDaySlot(slotStart, new Date())
    ? sameDaySurchargePaisa(service.basePricePaisa)
    : 0;
  const estimatePaisa = service.basePricePaisa + surchargePaisa;
  const completionCode = generateCompletionCode();
  const commissionBps = service.category.commissionBps ?? settings.commissionBps;

  let created: { id: string; bookingNo: string; status: BookingStatus; discountPaisa: number; isDupe?: boolean };

  try {
    created = await prisma.$transaction(async (tx) => {
      // Re-resolve inside the transaction: the slot may have filled or the
      // lead window may have closed between the checks above and this write.
      const freshSlot = resolveBookableSlot(slotStart, new Date());
      if (!freshSlot.ok) {
        throw new AppError("VALIDATION", freshSlot.message, 422, { slotStart: [freshSlot.message] });
      }
      // Reload/double-tap guard beyond the Idempotency-Key: same customer,
      // service, slot AND payload fingerprint within ten minutes returns the
      // existing booking (and records the idempotency response for replays).
      const recentDupe = await tx.booking.findFirst({
        where: {
          customerId: input.actor.userId,
          serviceId: service.id,
          slotStart,
          addressId: address.id,
          paymentMethod: input.payload.paymentMethod,
          companyId,
          createdAt: { gte: new Date(Date.now() - 10 * 60_000) },
          status: { notIn: ["CANCELLED", "EXPIRED"] },
        },
        select: { id: true, bookingNo: true, status: true, discountPaisa: true },
      });
      if (recentDupe) {
        const dupeResponse: CreatedBooking = {
          bookingId: recentDupe.id,
          bookingNo: recentDupe.bookingNo,
          status: recentDupe.status,
          discountPaisa: recentDupe.discountPaisa,
        };
        await tx.idempotencyKey.create({
          data: {
            key: input.idempotencyKey,
            userId: input.actor.userId,
            endpoint: "POST /api/v1/bookings",
            requestHash: fingerprint,
            response: dupeResponse,
            expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          },
        });
        return {
          id: dupeResponse.bookingId,
          bookingNo: dupeResponse.bookingNo,
          status: dupeResponse.status,
          discountPaisa: dupeResponse.discountPaisa,
          isDupe: true as const,
        };
      }

      await assertSlotFree(
        {
          bookingId: "",
          customerId: input.actor.userId,
          workerId: null,
          slotStart,
          slotEnd: freshSlot.end,
        },
        tx,
      );

      const bookingNo = await nextBookingNumber(tx);
      const booking = await tx.booking.create({
        data: {
          bookingNo,
          customerId: input.actor.userId,
          serviceId: service.id,
          addressId: address.id,
          addressText: addressLine(address),
          ward: address.ward,
          slotStart,
          slotEnd: freshSlot.end,
          status: "AWAITING_WORKER",
          estimatePaisa,
          urgency: input.payload.urgency,
          surchargePaisa,
          commissionBps,
          paymentMethod: input.payload.paymentMethod,
          completionCodeHash: hashCompletionCode(completionCode),
          completionCodeEnc: sealCompletionCode(completionCode),
          requestedWorkerId,
          companyId,
          customerNote: input.payload.customerNote ?? "",
          events: {
            create: [
              { type: "CREATED", actorUserId: input.actor.userId },
              { type: "DISPATCH_STARTED", note: "Looking for a pro" },
            ],
          },
        },
        select: { id: true, bookingNo: true, status: true },
      });

      const response: CreatedBooking = {
        bookingId: booking.id,
        bookingNo: booking.bookingNo,
        status: booking.status,
        discountPaisa: 0,
      };

      // Coupon first, then rewards on what is left, so the two never add past
      // the price. Both checks and writes stay in this transaction.
      if (input.payload.couponCode) {
        const coupon = await redeemableCoupon({
          tx,
          code: input.payload.couponCode,
          userId: input.actor.userId,
          pricePaisa: estimatePaisa,
        });
        response.discountPaisa = coupon.amountPaisa;
        await tx.couponRedemption.create({
          data: {
            couponId: coupon.couponId,
            bookingId: booking.id,
            userId: input.actor.userId,
            amountPaisa: coupon.amountPaisa,
          },
        });
      }

      if (input.payload.useRewards) {
        response.discountPaisa += await redeemRewardsAtCheckout(tx, {
          userId: input.actor.userId,
          bookingId: booking.id,
          pricePaisa: estimatePaisa - response.discountPaisa,
        });
      }

      if (response.discountPaisa > 0) {
        await tx.booking.update({
          where: { id: booking.id },
          data: { discountPaisa: response.discountPaisa },
        });
      }

      await tx.idempotencyKey.create({
        data: {
          key: input.idempotencyKey,
          userId: input.actor.userId,
          endpoint: "POST /api/v1/bookings",
          requestHash: fingerprint,
          response,
          expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
        },
      });

      return { ...booking, discountPaisa: response.discountPaisa };
    });
  } catch (error) {
    if (isUniqueViolation(error, "key")) {
      const replay = await prisma.idempotencyKey.findFirst({
        where: { key: input.idempotencyKey, expiresAt: { gt: new Date() } },
        select: { userId: true, requestHash: true, response: true },
      });
      if (replay && replay.userId === input.actor.userId && replay.requestHash === fingerprint) {
        const response = replay.response as CreatedBooking | null;
        if (response) return response;
      }
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    throw error;
  }

  if (created.isDupe) {
    return {
      bookingId: created.id,
      bookingNo: created.bookingNo,
      status: created.status,
      discountPaisa: created.discountPaisa,
    };
  }

  try {
    await prepareAssignment(created.id);
  } catch (error) {
    logger.error("dispatch.failed", { bookingId: created.id, error });
  }

  await scheduleSlaAlarm({ bookingId: created.id, bookingNo: created.bookingNo, ward: address.ward });

  await safePostCommit("booking_requested_sms", () =>
    smsBookingRequested({
    userId: input.actor.userId,
    phone: address.contactPhone,
    bookingId: created.id,
    bookingNo: created.bookingNo,
    serviceName: service.name,
    slotStart,
    slotEnd,
  }),
  );

  return {
    bookingId: created.id,
    bookingNo: created.bookingNo,
    status: created.status,
    discountPaisa: created.discountPaisa,
  };
}

function isUniqueViolation(error: unknown, field: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  const prismaError = error as { code?: string; meta?: { target?: string[] | string } };
  if (prismaError.code !== "P2002") return false;
  const target = prismaError.meta?.target;
  return Array.isArray(target) ? target.includes(field) : target === field;
}

export type ViewerRole = "customer" | "worker" | "admin";

export async function getBookingForViewer(input: {
  bookingId: string;
  userId: string;
  roles: Role[];
}): Promise<{ booking: BookingView; role: ViewerRole } | null> {
  const prisma = getPrisma();
  const row = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    include: bookingInclude,
  });
  if (!row) return null;

  const isAdmin = input.roles.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT"].includes(role));
  if (row.customerId === input.userId) {
    return { booking: toView(row, { role: "customer" }), role: "customer" };
  }
  if (isAdmin) return { booking: toView(row, { role: "admin" }), role: "admin" };

  const worker = await prisma.workerProfile.findUnique({
    where: { userId: input.userId },
    select: { id: true },
  });
  if (worker && row.workerId === worker.id) {
    return { booking: toView(row, { role: "worker" }), role: "worker" };
  }

  return null;
}

export async function listCustomerBookings(
  userId: string,
  opts?: { cursor?: string; limit?: number },
): Promise<BookingView[]> {
  const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
  const prisma = getPrisma();
  let cursorRow: { slotStart: Date; id: string } | null = null;
  if (opts?.cursor) {
    cursorRow = await prisma.booking.findFirst({
      where: { id: opts.cursor, customerId: userId },
      select: { slotStart: true, id: true },
    });
  }
  const rows = await prisma.booking.findMany({
    where: {
      customerId: userId,
      ...(cursorRow
        ? {
            OR: [
              { slotStart: { lt: cursorRow.slotStart } },
              { slotStart: cursorRow.slotStart, id: { lt: cursorRow.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ slotStart: "desc" }, { id: "desc" }],
    take: limit,
    include: bookingInclude,
  });
  return rows.map((row) => toView(row, { role: "customer" }));
}

export async function cancelBooking(input: {
  bookingId: string;
  userId: string;
  roles: Role[];
  reason: string;
}): Promise<void> {
  const prisma = getPrisma();

  // A single cancel touches only this instance. Ending a whole weekly repeat
  // is an explicit separate intent through cancelSeries.
  const cancelled = await prisma.$transaction(async (tx) => {
    // Lock first, so a webhook cannot change payment state under this read.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: {
        id: true,
        customerId: true,
        status: true,
        bookingNo: true,
        paymentMethod: true,
        paymentStatus: true,
        ledger: {
          select: { id: true, workerId: true, commissionPaisa: true, isSettled: true },
        },
        adjustments: { select: { amountPaisa: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const isOwner = booking.customerId === input.userId;
    const isAdmin = input.roles.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT"].includes(role));
    if (!isOwner && !isAdmin) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    if (isOwner && !isAdmin && !customerMayCancel(booking.status)) {
      throw new AppError("CONFLICT", "This booking can no longer be cancelled here. Contact support.", 409);
    }
    if (isOwner && !isAdmin) {
      // Serialize the per-day cancel count on the customer row so parallel
      // cancels cannot each read the same below-limit count.
      await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE id = ${booking.customerId} FOR UPDATE
      `;
      const recentCancels = await tx.bookingEvent.count({
        where: {
          actorUserId: input.userId,
          type: "CANCELLED",
          createdAt: { gte: cancelWindowStart() },
        },
      });
      if (customerCancelBlocked(recentCancels)) {
        throw new AppError(
          "RATE_LIMITED",
          "Too many cancellations in one day. Contact support to change this booking.",
          429,
        );
      }
    }
    assertTransition(booking.status, "CANCELLED");

    const now = new Date();
    const cancelledRow = await tx.booking.updateMany({
      where: { id: booking.id, status: booking.status },
      data: {
        status: "CANCELLED",
        cancelReason: input.reason,
        completionCodeHash: null,
        completionCodeEnc: null,
      },
    });
    if (cancelledRow.count === 0) {
      throw new AppError("CONFLICT", "This booking changed. Review it again.", 409);
    }
    await tx.rescheduleRequest.updateMany({
      where: { bookingId: booking.id, status: "PENDING" },
      data: { status: "CANCELLED", resolvedAt: now },
    });
    await tx.bookingOffer.updateMany({
      where: { bookingId: booking.id, status: "OFFERED" },
      data: { status: "EXPIRED", respondedAt: now },
    });
    const onlinePaid =
      booking.paymentMethod !== "CASH" &&
      ["PAID", "PARTIALLY_REFUNDED"].includes(booking.paymentStatus);
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "CANCELLED",
        actorUserId: input.userId,
        note: onlinePaid
          ? `OFFICE REFUND REQUIRED — online payment on ${booking.bookingNo} must be refunded. Customer reason: ${input.reason}`
          : input.reason,
      },
    });
    await returnRedeemedPoints(tx, {
      userId: booking.customerId,
      bookingId: booking.id,
    });
    // EARN/BONUS only posts on completion, so this is a defensive no-op
    // unless a completed booking is later voided.
    await reverseEarnBonus(tx, {
      userId: booking.customerId,
      bookingId: booking.id,
    });
    // A cancelled booking must not consume a one-per-customer coupon.
    await tx.couponRedemption.deleteMany({ where: { bookingId: booking.id } });

    // Cancel does not move money. It does close any open commission so the
    // office cannot settle revenue for a job that was cancelled. A settled
    // ledger still gets its reversing adjustment (append-only).
    await reverseLedgerIfNeeded(tx, booking, `Booking cancelled: ${input.reason}`);
    if (isAdmin) {
      await writeAudit(tx, {
        actorUserId: input.userId,
        action: "BOOKING_CANCEL",
        entityType: "booking",
        entityId: booking.id,
        reason: input.reason,
        // An owner who is also office bypasses the customer window/limit;
        // record that explicitly instead of hiding it.
        metadata: { customerLimitsBypassed: isOwner },
      });
    }

    return {
      bookingNo: booking.bookingNo,
      onlinePaid:
        booking.paymentMethod !== "CASH" &&
        ["PAID", "PARTIALLY_REFUNDED"].includes(booking.paymentStatus),
    };
  });

  await cancelReminders(input.bookingId);
  await cancelSlaAlarm(input.bookingId);

  // Money never moves on cancel: the office must refund an online payment by
  // hand, so page them instead of leaving it in the event log.
  if (cancelled.onlinePaid) {
    await safePostCommit("cancel_refund_page", () =>
      notifyOffice({
      bookingId: input.bookingId,
      bookingNo: cancelled.bookingNo,
      title: "Office refund required",
      body: `Online payment needs a manual refund. Customer reason: ${input.reason}.`,
    }),
    );
  }
}

/** Worker moves the job along: en route → started → finished. */
export async function advanceWorkerStatus(input: {
  bookingId: string;
  workerUserId: string;
  action: WorkerStatusAction;
}): Promise<{
  bookingId: string;
  customerId: string;
  customerPhone: string;
  bookingNo: string;
  workerName: string;
}> {
  const prisma = getPrisma();
  const action = WORKER_STATUS_ACTIONS[input.action];

  return prisma.$transaction(async (tx) => {
    // Lock the booking first (mirrors cancelBooking) so status, code and
    // dispatch writes serialize; status is re-read under the lock below.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That job does not exist.", 404);

    const worker = await tx.workerProfile.findUnique({
      where: { userId: input.workerUserId },
      select: { id: true, displayName: true, isActive: true },
    });
    if (!worker) throw new AppError("FORBIDDEN", "Only pros can update a job.", 403);
    if (!worker.isActive) {
      throw new AppError("FORBIDDEN", "Your pro account is suspended. Contact the office.", 403);
    }

    const booking = await tx.booking.findFirst({
      where: { id: input.bookingId, workerId: worker.id },
      select: {
        id: true,
        bookingNo: true,
        status: true,
        slotStart: true,
        customer: { select: { id: true, phone: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That job does not exist.", 404);

    if (!canTransition(booking.status, action.to) || booking.status !== action.from) {
      throw new AppError("CONFLICT", `This job is ${booking.status.toLowerCase().replaceAll("_", " ")}.`, 409);
    }

    if (input.action === "en_route" && nepalDateKey(booking.slotStart) !== nepalDateKey(new Date())) {
      throw new AppError("CONFLICT", "You can only go en route on the day of the job.", 409);
    }

    const eventType: BookingEventType =
      input.action === "en_route" ? "EN_ROUTE" : input.action === "start" ? "STARTED" : "FINISHED";

    const moved = await tx.booking.updateMany({
      where: { id: booking.id, status: action.from },
      data: { status: action.to },
    });
    if (moved.count === 0) {
      throw new AppError("CONFLICT", `This job is ${booking.status.toLowerCase().replaceAll("_", " ")}.`, 409);
    }
    await tx.bookingEvent.create({
      data: { bookingId: booking.id, type: eventType, actorUserId: input.workerUserId },
    });

    return {
      bookingId: booking.id,
      customerId: booking.customer.id,
      customerPhone: booking.customer.phone,
      bookingNo: booking.bookingNo,
      workerName: worker.displayName,
    };
  });
}

/** The pro asks for a fresh code; only the customer can reveal it in the app. */
export async function requestCompletionCode(input: {
  bookingId: string;
  workerUserId: string;
}): Promise<void> {
  const prisma = getPrisma();

  const result = await prisma.$transaction(async (tx) => {
    const worker = await tx.workerProfile.findUnique({
      where: { userId: input.workerUserId },
      select: { id: true, isActive: true },
    });
    if (!worker) throw new AppError("FORBIDDEN", "Only pros can request a code.", 403);
    if (!worker.isActive) {
      throw new AppError("FORBIDDEN", "Your pro account is suspended. Contact the office.", 403);
    }

    const limited = limiter.check(
      `completion-request:${worker.id}:${input.bookingId}`,
      5,
      60 * 60_000,
    );
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many code requests. Try again later.", 429);
    }

    // Serialize mint/reveal against completion attempts on the same booking.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That job does not exist.", 404);

    // DB-counted request attempts (survive restarts, unlike the limiter).
    const recentRequests = await tx.bookingEvent.count({
      where: {
        bookingId: input.bookingId,
        type: "CODE_REQUESTED",
        createdAt: { gte: new Date(Date.now() - 60 * 60_000) },
      },
    });
    if (recentRequests >= 5) {
      throw new AppError("RATE_LIMITED", "Too many code requests. Try again later.", 429);
    }

    const booking = await tx.booking.findFirst({
      where: { id: input.bookingId, workerId: worker.id },
      select: {
        id: true,
        bookingNo: true,
        status: true,
        completionCodeEnc: true,
        codeRequestedAt: true,
        createdAt: true,
        customer: { select: { id: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That job does not exist.", 404);
    if (booking.status !== "AWAITING_CONFIRMATION") {
      throw new AppError("CONFLICT", "Finish the job before asking for a completion code.", 409);
    }

    // Only mint a new code when the customer has already revealed the old one
    // (or the stored copy is past its TTL). Otherwise a request would
    // silently invalidate the code on their screen.
    const expired = Date.now() - codeMintedAt(booking).getTime() > CODE_TTL_MS;
    const code = booking.completionCodeEnc && !expired ? null : generateCompletionCode();
    if (code) {
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          completionCodeHash: hashCompletionCode(code),
          completionCodeEnc: sealCompletionCode(code),
          // codeRequestedAt marks the mint: TTL and the cumulative reject
          // cap both count from it, so non-mint requests must not move it.
          codeRequestedAt: new Date(),
          codeRevealedAt: null,
        },
      });
    }
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "CODE_REQUESTED",
        actorUserId: input.workerUserId,
      },
    });

    return { bookingId: booking.id, bookingNo: booking.bookingNo, customerId: booking.customer.id };
  });

  await safePostCommit("completion_code_notify", () =>
    notifyUser({
    userId: result.customerId,
    type: "completion_code",
    title: "Your completion code is ready",
    body: `Open ${result.bookingNo} to show the code and finish the job.`,
    href: `/bookings/${result.bookingId}`,
    bookingId: result.bookingId,
  }),
  );
}

/** Reveals the current code once. After this the stored copy is destroyed. */
export async function revealCompletionCode(input: {
  bookingId: string;
  customerId: string;
}): Promise<{ code: string }> {
  return getPrisma().$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const booking = await tx.booking.findFirst({
      where: { id: input.bookingId, customerId: input.customerId },
      select: {
        id: true,
        status: true,
        completionCodeEnc: true,
        codeRequestedAt: true,
        createdAt: true,
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    if (booking.status !== "AWAITING_CONFIRMATION") {
      throw new AppError("CONFLICT", "There is no code to show for this job yet.", 409);
    }
    if (!booking.completionCodeEnc) {
      throw new AppError(
        "CONFLICT",
        "This code was already shown. Ask the pro to send a new one.",
        409,
      );
    }

    if (Date.now() - codeMintedAt(booking).getTime() > CODE_TTL_MS) {
      throw new AppError(
        "CONFLICT",
        "This code has expired. Ask the pro to send a new one.",
        409,
      );
    }
    let code: string;
    try {
      code = openCompletionCode(booking.completionCodeEnc);
    } catch {
      throw new AppError(
        "CONFLICT",
        "This code cannot be shown. Ask the pro to send a new one.",
        409,
      );
    }
    await tx.booking.update({
      where: { id: booking.id },
      data: { codeRevealedAt: new Date(), completionCodeEnc: null },
    });
    return { code };
  });
}

/** Correct code completes the job; a wrong one stays open and is recorded. */
export async function completeBooking(input: {
  bookingId: string;
  workerUserId: string;
  code: string;
}): Promise<void> {
  const prisma = getPrisma();
  const attempts = limiter.check(
    `completion:${input.workerUserId}:${input.bookingId}`,
    10,
    10 * 60_000,
  );
  if (!attempts.allowed) {
    throw new AppError("RATE_LIMITED", "Too many code attempts. Wait a few minutes.", 429);
  }

  const result = await prisma.$transaction(async (tx) => {
    // Lock first (mirrors cancelBooking): status is re-read under the lock.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That job does not exist.", 404);

    const worker = await tx.workerProfile.findUnique({
      where: { userId: input.workerUserId },
      select: { id: true, userId: true, isActive: true },
    });
    if (!worker) throw new AppError("FORBIDDEN", "Only pros can complete a job.", 403);
    if (!worker.isActive) {
      throw new AppError("FORBIDDEN", "Your pro account is suspended. Contact the office.", 403);
    }

    const booking = await tx.booking.findFirst({
      where: { id: input.bookingId, workerId: worker.id },
      select: {
        id: true,
        bookingNo: true,
        status: true,
        completionCodeHash: true,
        codeRequestedAt: true,
        createdAt: true,
        estimatePaisa: true,
        discountPaisa: true,
        commissionBps: true,
        paymentMethod: true,
        paymentStatus: true,
        company: { select: { billingMode: true } },
        customer: { select: { id: true, phone: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That job does not exist.", 404);
    if (booking.status !== "AWAITING_CONFIRMATION") {
      throw new AppError("CONFLICT", "This job is not waiting for a code.", 409);
    }
    // A monthly company is billed later; the pro is paid from the platform.
    const companyCredit = booking.company?.billingMode === "MONTHLY";
    if (
      !companyCredit &&
      booking.paymentMethod !== "CASH" &&
      !["PAID", "PARTIALLY_REFUNDED"].includes(booking.paymentStatus)
    ) {
      throw new AppError("CONFLICT", "The online payment is not confirmed yet.", 409);
    }

    // DB-backed abuse guard: CODE_REJECTED rows survive a restart, so the
    // in-process limiter above is only the fast path. Cumulative per code
    // generation: rejects since this code was minted cap out hard, and only
    // a legitimate re-mint (new codeRequestedAt) resets the counter.
    const mintedAt = codeMintedAt(booking);
    const rejectsForCode = await tx.bookingEvent.count({
      where: {
        bookingId: booking.id,
        type: "CODE_REJECTED",
        createdAt: { gte: mintedAt },
      },
    });
    if (rejectsForCode >= MAX_CODE_REJECTS_PER_CODE) {
      throw new AppError("RATE_LIMITED", "Too many code attempts. Ask the customer to request a new code.", 429);
    }
    if (Date.now() - mintedAt.getTime() > CODE_TTL_MS) {
      throw new AppError("CONFLICT", "This code has expired. Ask the pro to request a new one.", 409);
    }

    if (!verifyCompletionCode(input.code, booking.completionCodeHash)) {
      // Return an error marker instead of throwing: a throw would roll back the
      // event and leave no record of the failed attempt.
      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          type: "CODE_REJECTED",
          actorUserId: input.workerUserId,
          note: "Wrong completion code",
        },
      });
      return { rejected: true } as const;
    }

    assertTransition(booking.status, "COMPLETED");
    // Approved parts are billed with the job: they join the net price before
    // finalPaisa, the commission ledger and rewards are computed.
    const approvedParts = await tx.bookingPart.aggregate({
      where: { bookingId: booking.id, status: "APPROVED" },
      _sum: { amountPaisa: true },
    });
    const partsPaisa = approvedParts._sum.amountPaisa ?? 0;
    // Loyalty discounts are platform-funded, so the final charge and
    // commission both follow the net price.
    const netPaisa = Math.max(0, booking.estimatePaisa - booking.discountPaisa + partsPaisa);
    const completedRow = await tx.booking.updateMany({
      where: { id: booking.id, status: "AWAITING_CONFIRMATION" },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        finalPaisa: netPaisa,
        completionCodeHash: null,
        completionCodeEnc: null,
      },
    });
    if (completedRow.count === 0) {
      throw new AppError("CONFLICT", "This job changed. Review it again.", 409);
    }
    await tx.rescheduleRequest.updateMany({
      where: { bookingId: booking.id, status: "PENDING" },
      data: { status: "CANCELLED", resolvedAt: new Date() },
    });
    // A part nobody approved before completion is not chargeable.
    await tx.bookingPart.updateMany({
      where: { bookingId: booking.id, status: "REQUESTED" },
      data: { status: "DECLINED", decidedAt: new Date() },
    });
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "COMPLETED",
        actorUserId: input.workerUserId,
        note:
          booking.paymentStatus === "PARTIALLY_REFUNDED"
            ? "Completed with a balance still due on the online payment"
            : null,
      },
    });
    const finished = await tx.workerProfile.update({
      where: { id: worker.id },
      data: { completedJobs: { increment: 1 } },
      select: { completedJobs: true },
    });

    // The commission row is written in the same transaction as COMPLETED.
    await tx.commissionLedger.create({
      data: {
        bookingId: booking.id,
        workerId: worker.id,
        grossPaisa: netPaisa,
        commissionPaisa: Math.round((netPaisa * booking.commissionBps) / 10_000),
      },
    });

    await awardBookingCompletion(tx, {
      userId: booking.customer.id,
      bookingId: booking.id,
      totalPaisa: netPaisa,
    });
    await rewardReferralOnFirstCompletion(tx, {
      userId: booking.customer.id,
      bookingId: booking.id,
    });

    return {
      bookingNo: booking.bookingNo,
      bookingId: booking.id,
      customerId: booking.customer.id,
      customerPhone: booking.customer.phone,
      paymentMethod: booking.paymentMethod,
      paymentStatus: booking.paymentStatus,
      workerUserId: worker.userId,
      completedJobs: finished.completedJobs,
    };
  });

  if ("rejected" in result) {
    throw new AppError("VALIDATION", "That code is not correct. Ask the customer to read it again.", 422, {
      code: ["That code is not correct."],
    });
  }

  // Series minting runs post-commit in its own transaction: a mint failure
  // must never roll back a completed job, its ledger or its rewards.
  let seriesOutcome: Awaited<ReturnType<typeof maybeCreateNextInstance>> = null;
  try {
    const settings = await getAdminSettings();
    seriesOutcome = await prisma.$transaction((tx) =>
      maybeCreateNextInstance(tx, {
        bookingId: result.bookingId,
        commissionBpsFallback: settings.commissionBps,
      }),
    );
  } catch (error) {
    logger.error("series.mint_failed", { bookingId: result.bookingId, error });
    await safePostCommit("series_mint_failure_note", async () => {
      await prisma.bookingEvent.create({
        data: {
          bookingId: result.bookingId,
          type: "NOTE",
          note: "Weekly repeat: the next instance could not be created. The office will follow up.",
        },
      });
    });
  }

  await safePostCommit("completed_sms", () =>
    smsCompleted({
    userId: result.customerId,
    phone: result.customerPhone,
    bookingId: result.bookingId,
    bookingNo: result.bookingNo,
    paymentMethod: result.paymentMethod,
    paymentStatus: result.paymentStatus,
  }),
  );

  await cancelReminders(result.bookingId);
  await cancelSlaAlarm(result.bookingId);

  if (seriesOutcome && "nextBookingId" in seriesOutcome) {
    try {
      await prepareAssignment(seriesOutcome.nextBookingId);
    } catch (error) {
      logger.error("dispatch.failed", { bookingId: seriesOutcome.nextBookingId, error });
    }
    const nextRow = await prisma.booking.findUnique({
      where: { id: seriesOutcome.nextBookingId },
      select: {
        bookingNo: true,
        ward: true,
        slotStart: true,
        slotEnd: true,
        customer: { select: { phone: true } },
        address: { select: { contactPhone: true } },
        service: { select: { name: true } },
      },
    });
    if (nextRow) {
      await scheduleSlaAlarm({
        bookingId: seriesOutcome.nextBookingId,
        bookingNo: nextRow.bookingNo,
        ward: nextRow.ward,
      });
      await scheduleReminders({
        bookingId: seriesOutcome.nextBookingId,
        bookingNo: nextRow.bookingNo,
        serviceName: nextRow.service.name,
        phone: nextRow.address?.contactPhone ?? nextRow.customer.phone,
        slotStart: nextRow.slotStart,
        slotEnd: nextRow.slotEnd,
      });
    }
  } else if (seriesOutcome && "ended" in seriesOutcome) {
    await safePostCommit("series_ended_notify", () =>
      notifyUser({
      userId: seriesOutcome.customerId,
      type: "series_ended",
      title: "Weekly repeat ended",
      body: `The next ${seriesOutcome.serviceName} slot no longer fits the schedule. Start a new repeat from any booking.`,
      href: "/account",
      bookingId: result.bookingId,
    }),
    );
  }

  if (milestoneHit(result.completedJobs)) {
    await safePostCommit("milestone_notify", () =>
      notifyUser({
      userId: result.workerUserId,
      type: "milestone",
      title: `${result.completedJobs} jobs done — thank you`,
      body: `You finished ${result.completedJobs} verified jobs in Damak. Customers see your record on every booking.`,
      href: "/worker/earnings",
    }),
    );
  }
}

export async function notifyAssigned(input: {
  customerId: string;
  customerPhone: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await safePostCommit("worker_assigned_sms", () =>
    smsWorkerAssigned({ userId: input.customerId, phone: input.customerPhone, ...input }),
  );
}

export async function notifyEnRoute(input: {
  customerId: string;
  customerPhone: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await safePostCommit("en_route_sms", () =>
    smsEnRoute({ userId: input.customerId, phone: input.customerPhone, ...input }),
  );
}

