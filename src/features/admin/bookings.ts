import "server-only";
import type { BookingEventType, BookingStatus, Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { nepalInstant, nepalDateKey } from "@/lib/time";
import { smsCompleted } from "@/features/booking/notify";
import { assertTransition } from "@/features/booking/state";

export const BOOKING_STATUSES: BookingStatus[] = [
  "REQUESTED",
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
  if (Number.isInteger(ward) && ward >= 1 && ward <= 10) filters.ward = ward;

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
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Verified pros who offer the booking's service, for the manual assign form. */
export async function listAssignableWorkers(serviceId: string): Promise<{ id: string; name: string }[]> {
  const rows = await getPrisma().workerProfile.findMany({
    where: {
      isActive: true,
      verificationState: "VERIFIED",
      user: { isActive: true },
      services: { some: { serviceId } },
    },
    orderBy: { displayName: "asc" },
    select: { id: true, displayName: true },
  });
  return rows.map((row) => ({ id: row.id, name: row.displayName }));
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
  addressText: string;
  ward: number;
  slotStart: string;
  slotEnd: string;
  customerNote: string;
  estimatePaisa: number;
  finalPaisa: number | null;
  commissionBps: number;
  paymentMethod: string;
  cancelReason: string | null;
  completionCodeSet: boolean;
  createdAt: string;
  assignedAt: string | null;
  completedAt: string | null;
  events: AdminBookingEvent[];
  offers: { id: string; workerName: string; status: string; expiresAt: string; reason: string | null }[];
  ledger: { commissionPaisa: number; isSettled: boolean; settledAt: string | null } | null;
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
      finalPaisa: true,
      commissionBps: true,
      paymentMethod: true,
      cancelReason: true,
      completionCodeHash: true,
      createdAt: true,
      assignedAt: true,
      completedAt: true,
      service: { select: { name: true, slug: true, id: true } },
      customer: { select: { name: true, phone: true } },
      worker: { select: { id: true, displayName: true } },
      events: { orderBy: { createdAt: "asc" } },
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
      ledger: { select: { commissionPaisa: true, isSettled: true, settledAt: true } },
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
    addressText: row.addressText,
    ward: row.ward,
    slotStart: row.slotStart.toISOString(),
    slotEnd: row.slotEnd.toISOString(),
    customerNote: row.customerNote,
    estimatePaisa: row.estimatePaisa,
    finalPaisa: row.finalPaisa,
    commissionBps: row.commissionBps,
    paymentMethod: row.paymentMethod,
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
    ledger: row.ledger
      ? {
          commissionPaisa: row.ledger.commissionPaisa,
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

/**
 * Office override completion. Requires a reason, writes the commission row if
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
        commissionBps: true,
        customer: { select: { phone: true } },
        ledger: { select: { id: true } },
      },
    });

    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "COMPLETED", completedAt: new Date() },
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
          grossPaisa: booking.estimatePaisa,
          commissionPaisa: Math.round((booking.estimatePaisa * booking.commissionBps) / 10_000),
        },
      });
    }

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "BOOKING_OVERRIDE_COMPLETE",
      entityType: "booking",
      entityId: booking.id,
      reason: input.reason,
      metadata: { previousStatus: bookingRow.status },
    });

    return { bookingNo: booking.bookingNo, customerPhone: booking.customer.phone };
  });

  await smsCompleted({ phone: result.customerPhone, bookingNo: result.bookingNo });
  return result;
}

/** Today's operational numbers for the dashboard. */
export async function getDashboard() {
  const prisma = getPrisma();
  const today = nepalDateKey(new Date());
  const todayStart = nepalInstant(today, 0);
  const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60_000);

  const [todayCount, unassigned, inProgress, disputes, commissionDue, todayBookings, queue, openTickets] =
    await Promise.all([
      prisma.booking.count({ where: { slotStart: { gte: todayStart, lt: todayEnd } } }),
      prisma.booking.count({ where: { status: "AWAITING_WORKER" } }),
      prisma.booking.count({ where: { status: { in: ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS"] } } }),
      prisma.booking.count({ where: { status: "DISPUTED" } }),
      prisma.commissionLedger.aggregate({ where: { isSettled: false }, _sum: { commissionPaisa: true } }),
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
    ]);

  return {
    today: todayCount,
    unassigned,
    inProgress,
    disputes,
    commissionDuePaisa: commissionDue._sum.commissionPaisa ?? 0,
    openTickets,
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
