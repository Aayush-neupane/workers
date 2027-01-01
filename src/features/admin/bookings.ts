import "server-only";
import type { BookingEventType, BookingStatus, Prisma, Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { nepalInstant, nepalDateKey } from "@/lib/time";
import { smsCompleted } from "@/features/booking/notify";
import { cancelReminders, scheduleReminders } from "@/features/booking/reminders";
import { cancelSlaAlarm, scheduleSlaAlarm } from "@/features/booking/sla";
import { BLOCKING_STATUSES, prepareAssignment } from "@/features/booking/dispatch";
import { assignability, type AssignabilityReason } from "@/features/booking/assignability";
import { maybeCreateNextInstance } from "@/features/booking/series";
import {
  awardBookingCompletion,
  rewardReferralOnFirstCompletion,
} from "@/features/rewards/rewards";
import { notifyUser } from "@/features/notifications/notifications";
import { createLogger } from "@/lib/logger";
import { openCommissionPaisa } from "./finance";
import { can } from "./permissions";
import { remainingCommissionPaisa } from "@/features/payments/refund";
import { assertTransition } from "@/features/booking/state";

const logger = createLogger();

export const BOOKING_STATUSES: BookingStatus[] = [
  "AWAITING_WORKER",
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  "AWAITING_CONFIRMATION",
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
  "NO_SHOW",
  "EXPIRED",
];

export type AdminBookingFilters = {
  status?: BookingStatus;
  ward?: number;
  date?: string;
  q?: string;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseBookingFilters(
  searchParams: Record<string, string | string[] | undefined>,
): AdminBookingFilters {
  const filters: AdminBookingFilters = {};

  const status = first(searchParams.status);
  if (status && BOOKING_STATUSES.includes(status as BookingStatus)) {
    filters.status = status as BookingStatus;
  }

  const ward = Number(first(searchParams.ward));
  if (Number.isInteger(ward) && ward >= 1 && ward <= 99) filters.ward = ward;

  const date = first(searchParams.date);
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) filters.date = date;

  const q = first(searchParams.q)?.trim();
  if (q) filters.q = q.slice(0, 40);

  return filters;
}

export type AdminBookingListItem = {
  id: string;
  bookingNo: string;
  status: BookingStatus;
  serviceName: string;
  customerName: string;
  customerPhone: string;
  workerName: string | null;
  ward: number;
  slotStart: string;
  slotEnd: string;
  estimatePaisa: number;
  finalPaisa: number | null;
  discountPaisa: number;
  createdAt: string;
};

export async function listAdminBookings(filters: AdminBookingFilters): Promise<AdminBookingListItem[]> {  const prisma = getPrisma();
  const where: Prisma.BookingWhereInput = {};

  if (filters.status) where.status = filters.status;
  if (filters.ward) where.ward = filters.ward;
  if (filters.date) {
    const start = nepalInstant(filters.date, 0);
    const end = new Date(start.getTime() + 24 * 60 * 60_000);
    where.slotStart = { gte: start, lt: end };
  }
  if (filters.q) {
    where.bookingNo = { contains: filters.q, mode: "insensitive" };
  }

  const rows = await prisma.booking.findMany({
    where,
    orderBy: { slotStart: "desc" },
    take: 100,
    select: {
      id: true,
      bookingNo: true,
      status: true,
      ward: true,
      slotStart: true,
      slotEnd: true,
      estimatePaisa: true,
      finalPaisa: true,
      discountPaisa: true,
      createdAt: true,
      service: { select: { name: true } },
      customer: { select: { name: true, phone: true } },
      worker: { select: { displayName: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    bookingNo: row.bookingNo,
    status: row.status,
    serviceName: row.service.name,
    customerName: row.customer.name,
    customerPhone: row.customer.phone,
    workerName: row.worker?.displayName ?? null,
    ward: row.ward,
    slotStart: row.slotStart.toISOString(),
    slotEnd: row.slotEnd.toISOString(),
    estimatePaisa: row.estimatePaisa,
    finalPaisa: row.finalPaisa,
    discountPaisa: row.discountPaisa,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type AssignableWorker = {
  id: string;
  name: string;
  available: boolean;
  reason: AssignabilityReason | null;
};

/**
 * Verified pros who offer each slot's service, with whether they are free for
 * that exact slot. Free pros sort first. Read-only: the office still picks.
 */
export async function listAssignableWorkersFor(
  slots: { id: string; serviceId: string; slotStart: Date; slotEnd: Date }[],
): Promise<Map<string, AssignableWorker[]>> {
  const result = new Map<string, AssignableWorker[]>();
  if (slots.length === 0) return result;

  const serviceIds = [...new Set(slots.map((slot) => slot.serviceId))];
  const earliest = slots.map((slot) => slot.slotStart).reduce((min, at) => (at < min ? at : min));
  const latest = slots.map((slot) => slot.slotEnd).reduce((max, at) => (at > max ? at : max));
  // Whole Nepal days, so the daily cap counts every job that day.
  const windowStart = nepalInstant(nepalDateKey(earliest), 0);
  const windowEnd = new Date(nepalInstant(nepalDateKey(latest), 0).getTime() + 24 * 60 * 60_000);

  const rows = await getPrisma().workerProfile.findMany({
    where: {
      isActive: true,
      verificationState: "VERIFIED",
      user: { isActive: true },
      services: { some: { serviceId: { in: serviceIds } } },
    },
    orderBy: { displayName: "asc" },
    take: 500,
    select: {
      id: true,
      displayName: true,
      dailyCap: true,
      services: { select: { serviceId: true } },
      availability: { select: { weekday: true, startMinute: true, endMinute: true } },
      bookings: {
        where: {
          status: { in: BLOCKING_STATUSES },
          slotStart: { lt: windowEnd },
          slotEnd: { gt: windowStart },
        },
        select: { id: true, slotStart: true, slotEnd: true },
      },
    },
  });

  for (const slot of slots) {
    const list = rows
      .filter((row) => row.services.some((service) => service.serviceId === slot.serviceId))
      .map((row) => ({
        id: row.id,
        name: row.displayName,
        ...assignability(
          { dailyCap: row.dailyCap, availability: row.availability, bookings: row.bookings },
          slot,
        ),
      }))
      .sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name));
    result.set(slot.id, list);
  }
  return result;
}

export type AdminBookingEvent = {
  id: string;
  type: BookingEventType;
  note: string | null;
  actorName: string | null;
  createdAt: string;
};

export type AdminBookingDetail = {
  id: string;
  bookingNo: string;
  status: BookingStatus;
  serviceName: string;
  serviceSlug: string;
  serviceId: string;
  customerName: string;
  customerPhone: string;
  worker: { id: string; name: string } | null;
  requestedWorker: { id: string; name: string } | null;
  company: { name: string; billingMode: "CASH" | "MONTHLY" } | null;
  addressText: string;
  ward: number;
  slotStart: string;
  slotEnd: string;
  customerNote: string;
  estimatePaisa: number;
  surchargePaisa: number;
  urgency: "STANDARD" | "SAME_DAY";
  finalPaisa: number | null;
  discountPaisa: number;
  commissionBps: number;
  paymentMethod: string;
  paymentStatus: string;
  cancelReason: string | null;
  completionCodeSet: boolean;
  createdAt: string;
  assignedAt: string | null;
  completedAt: string | null;
  events: AdminBookingEvent[];
  offers: { id: string; workerName: string; status: string; expiresAt: string; reason: string | null }[];
  payments: {
    id: string;
    method: string;
    status: string;
    amountPaisa: number;
    providerRef: string;
    createdAt: string;
    refundedPaisa: number;
    refunds: { id: string; amountPaisa: number; reason: string; createdAt: string }[];
  }[];
  reschedule: {
    id: string;
    slotStart: string;
    slotEnd: string;
    reason: string;
    requestedByName: string;
    createdAt: string;
  } | null;
  ledger: {
    commissionPaisa: number;
    adjustmentPaisa: number;
    isSettled: boolean;
    settledAt: string | null;
  } | null;
  parts: {
    id: string;
    name: string;
    amountPaisa: number;
    status: "REQUESTED" | "APPROVED" | "DECLINED";
    createdAt: string;
  }[];
};

export async function getAdminBooking(bookingId: string): Promise<AdminBookingDetail | null> {
  const prisma = getPrisma();
  const row = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      bookingNo: true,
      status: true,
      addressText: true,
      ward: true,
      slotStart: true,
      slotEnd: true,
      customerNote: true,
      estimatePaisa: true,
      surchargePaisa: true,
      urgency: true,
      finalPaisa: true,
      discountPaisa: true,
      commissionBps: true,
      paymentMethod: true,
      paymentStatus: true,
      cancelReason: true,
      completionCodeHash: true,
      createdAt: true,
      assignedAt: true,
      completedAt: true,
      service: { select: { name: true, slug: true, id: true } },
      customer: { select: { name: true, phone: true } },
      worker: { select: { id: true, displayName: true } },
      requestedWorker: { select: { id: true, displayName: true } },
      company: { select: { name: true, billingMode: true } },
      events: { orderBy: { createdAt: "asc" } },
      parts: {
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, amountPaisa: true, status: true, createdAt: true },
      },
      offers: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          expiresAt: true,
          reason: true,
          worker: { select: { displayName: true } },
        },
      },
      ledger: {
        select: {
          commissionPaisa: true,
          isSettled: true,
          settledAt: true,
        },
      },
      adjustments: { select: { amountPaisa: true } },
      payments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          method: true,
          status: true,
          amountPaisa: true,
          providerRef: true,
          createdAt: true,
          refunds: {
            orderBy: { createdAt: "asc" },
            select: { id: true, amountPaisa: true, reason: true, createdAt: true },
          },
        },
      },
      rescheduleRequests: {
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          slotStart: true,
          slotEnd: true,
          reason: true,
          createdAt: true,
          requestedBy: { select: { name: true } },
        },
      },
    },
  });
  if (!row) return null;

  const actorIds = [...new Set(row.events.map((event) => event.actorUserId).filter((id): id is string => Boolean(id)))];
  const actors = await prisma.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, name: true },
  });
  const actorNames = new Map(actors.map((actor) => [actor.id, actor.name]));

  return {
    id: row.id,
    bookingNo: row.bookingNo,
    status: row.status,
    serviceName: row.service.name,
    serviceSlug: row.service.slug,
    serviceId: row.service.id,
    customerName: row.customer.name,
    customerPhone: row.customer.phone,
    worker: row.worker ? { id: row.worker.id, name: row.worker.displayName } : null,
    requestedWorker: row.requestedWorker
      ? { id: row.requestedWorker.id, name: row.requestedWorker.displayName }
      : null,
    company: row.company,
    addressText: row.addressText,
    ward: row.ward,
    slotStart: row.slotStart.toISOString(),
    slotEnd: row.slotEnd.toISOString(),
    customerNote: row.customerNote,
    estimatePaisa: row.estimatePaisa,
    surchargePaisa: row.surchargePaisa,
    urgency: row.urgency,
    finalPaisa: row.finalPaisa,
    discountPaisa: row.discountPaisa,
    commissionBps: row.commissionBps,
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentStatus,
    cancelReason: row.cancelReason,
    completionCodeSet: Boolean(row.completionCodeHash),
    createdAt: row.createdAt.toISOString(),
    assignedAt: row.assignedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    events: row.events.map((event) => ({
      id: event.id,
      type: event.type,
      note: event.note,
      actorName: event.actorUserId ? (actorNames.get(event.actorUserId) ?? null) : null,
      createdAt: event.createdAt.toISOString(),
    })),
    offers: row.offers.map((offer) => ({
      id: offer.id,
      workerName: offer.worker.displayName,
      status: offer.status,
      expiresAt: offer.expiresAt.toISOString(),
      reason: offer.reason,
    })),
    payments: row.payments.map((payment) => ({
      id: payment.id,
      method: payment.method,
      status: payment.status,
      amountPaisa: payment.amountPaisa,
      providerRef: payment.providerRef,
      createdAt: payment.createdAt.toISOString(),
      refundedPaisa: payment.refunds.reduce((sum, refund) => sum + refund.amountPaisa, 0),
      refunds: payment.refunds.map((refund) => ({
        id: refund.id,
        amountPaisa: refund.amountPaisa,
        reason: refund.reason,
        createdAt: refund.createdAt.toISOString(),
      })),
    })),
    reschedule: row.rescheduleRequests[0]
      ? {
          id: row.rescheduleRequests[0].id,
          slotStart: row.rescheduleRequests[0].slotStart.toISOString(),
          slotEnd: row.rescheduleRequests[0].slotEnd.toISOString(),
          reason: row.rescheduleRequests[0].reason,
          requestedByName: row.rescheduleRequests[0].requestedBy.name,
          createdAt: row.rescheduleRequests[0].createdAt.toISOString(),
        }
      : null,
    parts: row.parts.map((part) => ({
      id: part.id,
      name: part.name,
      amountPaisa: part.amountPaisa,
      status: part.status,
      createdAt: part.createdAt.toISOString(),
    })),
    ledger: row.ledger
      ? {
          commissionPaisa: row.ledger.commissionPaisa,
          adjustmentPaisa: row.adjustments.reduce(
            (sum, adjustment) => sum + adjustment.amountPaisa,
            0,
          ),
          isSettled: row.ledger.isSettled,
          settledAt: row.ledger.settledAt?.toISOString() ?? null,
        }
      : null,
  };
}

/** Statuses where the office may close a job without the customer code. */
export function canOverrideComplete(status: BookingStatus): boolean {
  return status === "AWAITING_CONFIRMATION" || status === "DISPUTED";
}

/** Office override completion. Requires a reason, writes the commission row if
 * it does not exist yet, and records an audit entry.
 */
export async function overrideCompleteBooking(input: {
  bookingId: string;
  actorUserId: string;
  reason: string;
}): Promise<{ bookingNo: string; customerPhone: string }> {
  const prisma = getPrisma();

  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: BookingStatus }[]>`
      SELECT id, status FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    const bookingRow = locked[0];
    if (!bookingRow) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    if (!canOverrideComplete(bookingRow.status)) {
      throw new AppError("CONFLICT", "This booking cannot be completed by override.", 409);
    }
    assertTransition(bookingRow.status, "COMPLETED");

    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingRow.id },
      select: {
        id: true,
        bookingNo: true,
        workerId: true,
        estimatePaisa: true,
        discountPaisa: true,
        commissionBps: true,
        paymentMethod: true,
        paymentStatus: true,
        company: { select: { billingMode: true } },
        customer: { select: { id: true, phone: true } },
        ledger: { select: { id: true } },
      },
    });

    // Mirror the pro completion path: an online-paid job cannot close (and
    // earn commission) until the payment is actually PAID. Cash jobs and
    // monthly company credit are exempt.
    const companyCredit = booking.company?.billingMode === "MONTHLY";
    if (!companyCredit && booking.paymentMethod !== "CASH" && booking.paymentStatus !== "PAID") {
      throw new AppError("CONFLICT", "The online payment is not confirmed yet.", 409);
    }

    const netPaisa = Math.max(0, booking.estimatePaisa - booking.discountPaisa);
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        finalPaisa: netPaisa,
        completionCodeHash: null,
        completionCodeEnc: null,
      },
    });
    await tx.bookingPart.updateMany({
      where: { bookingId: booking.id, status: "REQUESTED" },
      data: { status: "DECLINED", decidedAt: new Date() },
    });
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "COMPLETED",
        actorUserId: input.actorUserId,
        note: `Office override: ${input.reason}`,
      },
    });

    if (!booking.ledger && booking.workerId) {
      await tx.workerProfile.update({
        where: { id: booking.workerId },
        data: { completedJobs: { increment: 1 } },
      });
      await tx.commissionLedger.create({
        data: {
          bookingId: booking.id,
          workerId: booking.workerId,
          grossPaisa: netPaisa,
          commissionPaisa: Math.round((netPaisa * booking.commissionBps) / 10_000),
        },
      });
    }

    // Same loyalty/referral/series side effects as a pro-entered completion,
    // via the booking feature's exported transaction helpers.
    await awardBookingCompletion(tx, {
      userId: booking.customer.id,
      bookingId: booking.id,
      totalPaisa: netPaisa,
    });
    await rewardReferralOnFirstCompletion(tx, {
      userId: booking.customer.id,
      bookingId: booking.id,
    });
    const seriesOutcome = await maybeCreateNextInstance(tx, { bookingId: booking.id });

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "BOOKING_OVERRIDE_COMPLETE",
      entityType: "booking",
      entityId: booking.id,
      reason: input.reason,
      metadata: {
        previousStatus: bookingRow.status,
        paymentStatus: booking.paymentStatus,
      },
    });

    return {
      bookingNo: booking.bookingNo,
      bookingId: booking.id,
      customerId: booking.customer.id,
      customerPhone: booking.customer.phone,
      paymentMethod: booking.paymentMethod,
      paymentStatus: booking.paymentStatus,
      seriesOutcome,
    };
  });

  await smsCompleted({
    userId: result.customerId,
    phone: result.customerPhone,
    bookingId: result.bookingId,
    bookingNo: result.bookingNo,
    paymentMethod: result.paymentMethod,
    paymentStatus: result.paymentStatus,
  });
  await cancelReminders(result.bookingId);
  await cancelSlaAlarm(result.bookingId);

  const seriesOutcome = result.seriesOutcome;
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
        phone: nextRow.customer.phone,
        slotStart: nextRow.slotStart,
        slotEnd: nextRow.slotEnd,
      });
    }
  } else if (seriesOutcome && "ended" in seriesOutcome) {
    await notifyUser({
      userId: seriesOutcome.customerId,
      type: "series_ended",
      title: "Weekly repeat ended",
      body: `The next ${seriesOutcome.serviceName} slot no longer fits the schedule. Start a new repeat from any booking.`,
      href: "/account",
      bookingId: result.bookingId,
    });
  }

  return result;
}

/**
 * A customer or pro did not turn up. No refund moves (the office decides
 * refunds), but any commission is reversed like a cancel. Reminders are
 * dropped so nobody is told to expect a visit that will not happen.
 */
export async function markBookingNoShow(input: {
  bookingId: string;
  actorUserId: string;
  reason: string;
}): Promise<void> {
  const prisma = getPrisma();
  const notified = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: BookingStatus }[]>`
      SELECT id, status FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    const row = locked[0];
    if (!row) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    if (!["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"].includes(row.status)) {
      throw new AppError("CONFLICT", "Only a confirmed or started job can be marked no show.", 409);
    }
    assertTransition(row.status, "NO_SHOW");

    const ledgerRow = await tx.booking.findUniqueOrThrow({
      where: { id: row.id },
      select: {
        ledger: { select: { id: true, workerId: true, commissionPaisa: true, isSettled: true } },
        adjustments: { select: { amountPaisa: true } },
      },
    });

    await tx.booking.update({
      where: { id: row.id },
      data: {
        status: "NO_SHOW",
        cancelReason: input.reason,
        completionCodeHash: null,
        completionCodeEnc: null,
      },
    });

    // Mirror cancelBooking's reversal: zero any remaining commission with an
    // append-only adjustment and close an unsettled ledger.
    if (ledgerRow.ledger) {
      const reversal = remainingCommissionPaisa(
        ledgerRow.ledger.commissionPaisa,
        ledgerRow.adjustments.reduce((sum, adjustment) => sum + adjustment.amountPaisa, 0),
      );
      if (reversal > 0) {
        await tx.commissionAdjustment.create({
          data: {
            workerId: ledgerRow.ledger.workerId,
            bookingId: row.id,
            amountPaisa: -reversal,
            reason: `Booking no show: ${input.reason}`,
          },
        });
      }
      if (!ledgerRow.ledger.isSettled) {
        await tx.commissionLedger.update({
          where: { id: ledgerRow.ledger.id },
          data: { isSettled: true, settledAt: new Date() },
        });
      }
    }
    await tx.bookingEvent.create({
      data: {
        bookingId: row.id,
        type: "NO_SHOW",
        actorUserId: input.actorUserId,
        note: input.reason,
      },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "BOOKING_NO_SHOW",
      entityType: "booking",
      entityId: row.id,
      reason: input.reason,
      metadata: { previousStatus: row.status },
    });

    return tx.booking.findUniqueOrThrow({
      where: { id: row.id },
      select: {
        bookingNo: true,
        customer: { select: { id: true, phone: true } },
        worker: {
          select: { userId: true, user: { select: { phone: true } } },
        },
      },
    });
  });

  await notifyUser({
    userId: notified.customer.id,
    type: "no_show",
    title: "Booking marked as no show",
    body: `We marked ${notified.bookingNo} as a no show. Contact support if this is wrong.`,
    href: `/bookings/${input.bookingId}`,
    bookingId: input.bookingId,
    sms: {
      phone: notified.customer.phone,
      body: `Sajilo DMK: ${notified.bookingNo} was marked as a no show. Reply to support if this is a mistake.`,
    },
  });
  if (notified.worker) {
    await notifyUser({
      userId: notified.worker.userId,
      type: "no_show",
      title: "Job marked as no show",
      body: `${notified.bookingNo} was marked as a no show by the office.`,
      href: "/worker/jobs",
      bookingId: input.bookingId,
      sms: {
        phone: notified.worker.user.phone,
        body: `Sajilo DMK: ${notified.bookingNo} was marked as a no show by our office.`,
      },
    });
  }

  await cancelReminders(input.bookingId);
  await cancelSlaAlarm(input.bookingId);
}

/** Today's operational numbers plus a seven-day trend and recent office activity. */
export async function getDashboard(actorRoles?: readonly Role[]) {  const prisma = getPrisma();
  // When roles are supplied, ungated slices are not fetched and come back
  // null. Omitting roles keeps the legacy full fetch for existing callers.
  const canFinance = actorRoles === undefined || can(actorRoles, "finance.view");
  const canVerify = actorRoles === undefined || can(actorRoles, "workers.verify");
  const canReview = actorRoles === undefined || can(actorRoles, "reviews.moderate");
  const canAudit = actorRoles === undefined || can(actorRoles, "audit.view");
  const today = nepalDateKey(new Date());
  const todayStart = nepalInstant(today, 0);
  const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60_000);
  const trendStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60_000);

  const [
    todayCount,
    unassigned,
    inProgress,
    disputes,
    commissionDue,
    todayBookings,
    queue,
    openTickets,
    pendingVerifications,
    pendingReviews,
    awaitingCode,
    trendRows,
    activityRows,
  ] = await Promise.all([
    prisma.booking.count({ where: { slotStart: { gte: todayStart, lt: todayEnd } } }),
    prisma.booking.count({ where: { status: "AWAITING_WORKER" } }),
    prisma.booking.count({ where: { status: { in: ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS"] } } }),
    prisma.booking.count({ where: { status: "DISPUTED" } }),
    canFinance ? openCommissionPaisa() : Promise.resolve(null),
    prisma.booking.findMany({
      where: { slotStart: { gte: todayStart, lt: todayEnd } },
      orderBy: { slotStart: "asc" },
      take: 6,
      select: {
        id: true,
        bookingNo: true,
        status: true,
        slotStart: true,
        slotEnd: true,
        service: { select: { name: true } },
        worker: { select: { displayName: true } },
      },
    }),
    prisma.booking.findMany({
      where: { status: "AWAITING_WORKER" },
      orderBy: { createdAt: "asc" },
      take: 5,
      select: {
        id: true,
        bookingNo: true,
        status: true,
        slotStart: true,
        slotEnd: true,
        ward: true,
        service: { select: { name: true } },
      },
    }),
    prisma.supportTicket.count({ where: { status: "OPEN" } }),
    canVerify
      ? prisma.workerProfile.count({ where: { verificationState: "UNDER_REVIEW" } })
      : Promise.resolve(null),
    canReview ? prisma.review.count({ where: { status: "PENDING" } }) : Promise.resolve(null),
    prisma.booking.count({ where: { status: "AWAITING_CONFIRMATION" } }),
    prisma.booking.findMany({
      where: { createdAt: { gte: trendStart } },
      select: { createdAt: true },
    }),
    canAudit
      ? prisma.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            action: true,
            entityType: true,
            createdAt: true,
            actorUserId: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const actorIds = [
    ...new Set(activityRows.map((row) => row.actorUserId).filter((id): id is string => Boolean(id))),
  ];
  const actors =
    actorIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, name: true },
        })
      : [];
  const actorNames = new Map(actors.map((row) => [row.id, row.name]));

  const counts = new Map<string, number>();
  for (const row of trendRows) {
    const key = nepalDateKey(row.createdAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const trend = Array.from({ length: 7 }, (_, index) => {
    const day = nepalDateKey(new Date(trendStart.getTime() + index * 24 * 60 * 60_000));
    return { day, count: counts.get(day) ?? 0 };
  });

  return {
    today: todayCount,
    unassigned,
    inProgress,
    disputes,
    commissionDuePaisa: canFinance ? commissionDue : null,
    openTickets,
    pendingVerifications: canVerify ? pendingVerifications : null,
    pendingReviews: canReview ? pendingReviews : null,
    awaitingCode,
    trend,
    activity: canAudit
      ? activityRows.map((row) => ({
          id: row.id,
          action: row.action,
          entityType: row.entityType,
          actorName: row.actorUserId ? actorNames.get(row.actorUserId) ?? null : null,
          createdAt: row.createdAt.toISOString(),
        }))
      : null,
    todayBookings: todayBookings.map((row) => ({
      ...row,
      slotStart: row.slotStart.toISOString(),
      slotEnd: row.slotEnd.toISOString(),
      workerName: row.worker?.displayName ?? null,
    })),
    queue: queue.map((row) => ({
      ...row,
      slotStart: row.slotStart.toISOString(),
      slotEnd: row.slotEnd.toISOString(),
    })),
  };
}
