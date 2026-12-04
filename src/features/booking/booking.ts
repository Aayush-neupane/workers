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
import { generateCompletionCode, hashCompletionCode, requestFingerprint, verifyCompletionCode } from "./code";
import { offerNext } from "./dispatch";
import {
  smsBookingRequested,
  smsCompleted,
  smsEnRoute,
  smsWorkerAssigned,
} from "./notify";
import { assertTransition, canTransition, customerMayCancel, type WorkerStatusAction, WORKER_STATUS_ACTIONS } from "./state";
import { cancelWindowStart, customerCancelBlocked } from "./cancel-policy.ts";
import { cancelReminders } from "./reminders";
import { resolveBookableSlot } from "./slots";
import { canReschedule as bookingCanReschedule } from "./reschedule-rules";
import {
  awardBookingCompletion,
  redeemRewardsAtCheckout,
  returnRedeemedPoints,
  rewardReferralOnFirstCompletion,
} from "@/features/rewards/rewards";

const logger = createLogger();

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
  events: { orderBy: { createdAt: "asc" as const } },
  address: { select: { label: true, street: true, landmark: true, ward: true } },
  review: { select: { rating: true, text: true, createdAt: true, status: true } },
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
  discountPaisa: number;
  finalPaisa: number | null;
  paymentMethod: string;
  paymentStatus: string;
  canCancel: boolean;
  worker: {
    id: string;
    name: string;
    ratingAvg: number | null;
    ratingCount: number;
    completedJobs: number;
  } | null;
  service: { slug: string; name: string; durationMinutes: number };
  events: { type: BookingEventType; note: string | null; createdAt: string }[];
  review: { rating: number; text: string; createdAt: string; status: "PENDING" | "APPROVED" | "REJECTED" } | null;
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
  createdAt: string;
};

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
    discountPaisa: row.discountPaisa,
    finalPaisa: row.finalPaisa,
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentStatus,
    canCancel: viewer.role === "customer" && customerMayCancel(row.status),
    worker: row.worker
      ? {
          id: row.worker.id,
          name: row.worker.displayName,
          ratingAvg: row.worker.ratingAvg,
          ratingCount: row.worker.ratingCount,
          completedJobs: row.worker.completedJobs,
        }
      : null,
    service: row.service,
    events: row.events.map((event) => ({
      type: event.type,
      note: event.note,
      createdAt: event.createdAt.toISOString(),
    })),
    review: row.review
      ? {
          rating: row.review.rating,
          text: row.review.text,
          createdAt: row.review.createdAt.toISOString(),
          status: row.review.status,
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
    photos: row.photos.map((photo) => ({
      id: photo.id,
      kind: photo.kind,
      url: signedReadUrl(photo.storageKey),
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

  const year = new Date().getUTCFullYear();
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
  /** Shown once, then only ever stored as a hash. */
  completionCode: string;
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
    customerNote: input.payload.customerNote ?? "",
    paymentMethod: input.payload.paymentMethod,
    useRewards: input.payload.useRewards ? "1" : "0",
  });

  const existingKey = await prisma.idempotencyKey.findUnique({
    where: { key: input.idempotencyKey },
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
      select: { id: true, name: true, basePricePaisa: true, category: { select: { commissionBps: true } } },
    }),
  ]);

  if (!address) {
    throw new AppError("VALIDATION", "Choose one of your saved addresses.", 422, {
      addressId: ["That address is not yours."],
    });
  }
  if (!service) throw new AppError("NOT_FOUND", "That service does not exist.", 404);

  const slotStart = new Date(input.payload.slotStart);
  const slot = resolveBookableSlot(slotStart, new Date());
  if (!slot.ok) {
    throw new AppError("VALIDATION", slot.message, 422, { slotStart: [slot.message] });
  }
  const slotEnd = slot.end;
  const completionCode = generateCompletionCode();
  const commissionBps = service.category.commissionBps ?? 1500;

  let created: { id: string; bookingNo: string; status: BookingStatus; discountPaisa: number };

  try {
    created = await prisma.$transaction(async (tx) => {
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
          slotEnd,
          status: "AWAITING_WORKER",
          estimatePaisa: service.basePricePaisa,
          commissionBps,
          paymentMethod: input.payload.paymentMethod,
          completionCodeHash: hashCompletionCode(completionCode),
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
        completionCode,
        discountPaisa: 0,
      };

      if (input.payload.useRewards) {
        response.discountPaisa = await redeemRewardsAtCheckout(tx, {
          userId: input.actor.userId,
          bookingId: booking.id,
          pricePaisa: service.basePricePaisa,
        });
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
      const replay = await prisma.idempotencyKey.findUnique({
        where: { key: input.idempotencyKey },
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

  try {
    await offerNext(created.id);
  } catch (error) {
    logger.error("dispatch.failed", { bookingId: created.id, error });
  }

  await smsBookingRequested({
    userId: input.actor.userId,
    phone: address.contactPhone,
    bookingId: created.id,
    bookingNo: created.bookingNo,
    serviceName: service.name,
    slotStart,
    slotEnd,
    code: completionCode,
  });

  return {
    bookingId: created.id,
    bookingNo: created.bookingNo,
    status: created.status,
    completionCode,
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

export async function listCustomerBookings(userId: string): Promise<BookingView[]> {
  const rows = await getPrisma().booking.findMany({
    where: { customerId: userId },
    orderBy: [{ slotStart: "desc" }],
    take: 50,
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

  await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: { id: true, customerId: true, status: true, bookingNo: true },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const isOwner = booking.customerId === input.userId;
    const isAdmin = input.roles.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT"].includes(role));
    if (!isOwner && !isAdmin) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    if (isOwner && !isAdmin && !customerMayCancel(booking.status)) {
      throw new AppError("CONFLICT", "This booking can no longer be cancelled here. Contact support.", 409);
    }
    if (isOwner && !isAdmin) {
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
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "CANCELLED", cancelReason: input.reason },
    });
    await tx.bookingOffer.updateMany({
      where: { bookingId: booking.id, status: "OFFERED" },
      data: { status: "EXPIRED", respondedAt: now },
    });
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "CANCELLED",
        actorUserId: input.userId,
        note: input.reason,
      },
    });
    await returnRedeemedPoints(tx, {
      userId: booking.customerId,
      bookingId: booking.id,
    });
    if (isAdmin) {
      await writeAudit(tx, {
        actorUserId: input.userId,
        action: "BOOKING_CANCEL",
        entityType: "booking",
        entityId: booking.id,
        reason: input.reason,
      });
    }
  });

  await cancelReminders(input.bookingId);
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
    const worker = await tx.workerProfile.findUnique({
      where: { userId: input.workerUserId },
      select: { id: true, displayName: true },
    });
    if (!worker) throw new AppError("FORBIDDEN", "Only pros can update a job.", 403);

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

    await tx.booking.update({
      where: { id: booking.id },
      data: { status: action.to },
    });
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

/** Correct code completes the job; a wrong one stays open and is recorded. */
export async function completeBooking(input: {
  bookingId: string;
  workerUserId: string;
  code: string;
}): Promise<void> {
  const prisma = getPrisma();

  const result = await prisma.$transaction(async (tx) => {
    const worker = await tx.workerProfile.findUnique({
      where: { userId: input.workerUserId },
      select: { id: true },
    });
    if (!worker) throw new AppError("FORBIDDEN", "Only pros can complete a job.", 403);

    const booking = await tx.booking.findFirst({
      where: { id: input.bookingId, workerId: worker.id },
      select: {
        id: true,
        bookingNo: true,
        status: true,
        completionCodeHash: true,
        estimatePaisa: true,
        discountPaisa: true,
        commissionBps: true,
        paymentMethod: true,
        paymentStatus: true,
        customer: { select: { id: true, phone: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That job does not exist.", 404);
    if (booking.status !== "AWAITING_CONFIRMATION") {
      throw new AppError("CONFLICT", "This job is not waiting for a code.", 409);
    }
    if (booking.paymentMethod !== "CASH" && booking.paymentStatus !== "PAID") {
      throw new AppError("CONFLICT", "The online payment is not confirmed yet.", 409);
    }

    if (!verifyCompletionCode(input.code, booking.completionCodeHash)) {
      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          type: "CODE_REJECTED",
          actorUserId: input.workerUserId,
          note: "Wrong completion code",
        },
      });
      throw new AppError("VALIDATION", "That code is not correct. Ask the customer to read it again.", 422, {
        code: ["That code is not correct."],
      });
    }

    assertTransition(booking.status, "COMPLETED");
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    await tx.bookingEvent.create({
      data: { bookingId: booking.id, type: "COMPLETED", actorUserId: input.workerUserId },
    });
    await tx.workerProfile.update({
      where: { id: worker.id },
      data: { completedJobs: { increment: 1 } },
    });

    // The commission row is written in the same transaction as COMPLETED.
    // Loyalty discounts are platform-funded, so commission is on the net price.
    const netPaisa = Math.max(0, booking.estimatePaisa - booking.discountPaisa);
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
    };
  });

  await smsCompleted({
    userId: result.customerId,
    phone: result.customerPhone,
    bookingId: result.bookingId,
    bookingNo: result.bookingNo,
    paymentMethod: result.paymentMethod,
  });

  await cancelReminders(result.bookingId);
}

export async function notifyAssigned(input: {
  customerId: string;
  customerPhone: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await smsWorkerAssigned({ userId: input.customerId, phone: input.customerPhone, ...input });
}

export async function notifyEnRoute(input: {
  customerId: string;
  customerPhone: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await smsEnRoute({ userId: input.customerId, phone: input.customerPhone, ...input });
}

