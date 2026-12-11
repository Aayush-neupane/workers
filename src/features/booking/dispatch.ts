import "server-only";
import type { BookingStatus, Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { nepalDateKey, nepalInstant } from "@/lib/time";
import { coversSlot } from "../worker/availability";
import { preferredFirst, rankCandidates, type WorkerCandidate } from "./ranking";
import { SAME_DAY_OFFER_MINUTES } from "./urgency";

export { preferredFirst, rankCandidates, type WorkerCandidate } from "./ranking";

export const OFFER_MINUTES = 15;
/** Three failed offers (decline or timeout) hand the job to the office. */
export const MAX_FAILED_OFFERS = 3;

const BLOCKING_STATUSES: BookingStatus[] = ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS"];

type Tx = Prisma.TransactionClient;

async function eligibleWorkers(
  tx: Tx,
  booking: {
    id: string;
    customerId: string;
    serviceId: string;
    slotStart: Date;
    slotEnd: Date;
    ward: number;
  },
): Promise<WorkerCandidate[]> {
  const dayStart = nepalInstant(nepalDateKey(booking.slotStart), 0);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60_000);

  const workers = await tx.workerProfile.findMany({
    where: {
      isActive: true,
      verificationState: "VERIFIED",
      user: { isActive: true },
      services: { some: { serviceId: booking.serviceId } },
      offers: { none: { bookingId: booking.id } },
    },
    select: {
      id: true,
      userId: true,
      displayName: true,
      ratingAvg: true,
      ratingCount: true,
      completedJobs: true,
      lastAssignedAt: true,
      dailyCap: true,
      availability: { select: { weekday: true, startMinute: true, endMinute: true } },
      bookings: {
        where: {
          OR: [
            {
              status: { in: BLOCKING_STATUSES },
              slotStart: { lt: booking.slotEnd },
              slotEnd: { gt: booking.slotStart },
            },
            {
              status: { in: [...BLOCKING_STATUSES, "AWAITING_CONFIRMATION"] },
              slotStart: { gte: dayStart, lt: dayEnd },
            },
          ],
        },
        select: { id: true, status: true, slotStart: true, slotEnd: true },
      },
    },
  });

  return workers
    .filter((worker) => {
      if (worker.userId === booking.customerId) return false;
      if (!coversSlot(worker.availability, booking.slotStart, booking.slotEnd)) return false;

      const overlapping = worker.bookings.some(
        (row) =>
          BLOCKING_STATUSES.includes(row.status) &&
          row.slotStart < booking.slotEnd &&
          row.slotEnd > booking.slotStart,
      );
      if (overlapping) return false;

      const jobsToday = worker.bookings.filter(
        (row) => row.slotStart >= dayStart && row.slotStart < dayEnd,
      ).length;
      return jobsToday < worker.dailyCap;
    })
    .map((worker) => ({
      id: worker.id,
      displayName: worker.displayName,
      ratingAvg: worker.ratingAvg,
      ratingCount: worker.ratingCount,
      completedJobs: worker.completedJobs,
      lastAssignedAt: worker.lastAssignedAt,
    }));
}

export type DispatchResult =
  | { kind: "skipped"; reason: string }
  | { kind: "waiting"; offerId: string; workerId: string; expiresAt: Date }
  | { kind: "offered"; offerId: string; workerId: string; expiresAt: Date }
  | { kind: "escalated"; reason: string };

/**
 * Advances one booking: expires stale offers, then offers the job to the best
 * eligible worker, or escalates to the office. Safe to call repeatedly.
 */
export async function offerNext(bookingId: string): Promise<DispatchResult> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: BookingStatus }[]>`
      SELECT id, status FROM bookings WHERE id = ${bookingId} FOR UPDATE
    `;
    const bookingRow = locked[0];

    if (!bookingRow) return { kind: "skipped", reason: "missing" } as const;
    if (bookingRow.status !== "AWAITING_WORKER") {
      return { kind: "skipped", reason: "not-awaiting-worker" } as const;
    }

    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        customerId: true,
        serviceId: true,
        slotStart: true,
        slotEnd: true,
        ward: true,
        requestedWorkerId: true,
        urgency: true,
        customer: { select: { phone: true } },
        events: { where: { type: "ESCALATED" }, select: { id: true } },
        offers: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!booking) return { kind: "skipped", reason: "missing" } as const;

    const now = new Date();
    const stale = booking.offers.filter(
      (offer) => offer.status === "OFFERED" && offer.expiresAt.getTime() <= now.getTime(),
    );

    for (const offer of stale) {
      await tx.bookingOffer.update({
        where: { id: offer.id },
        data: { status: "EXPIRED", respondedAt: now },
      });
      await tx.bookingEvent.create({
        data: { bookingId, type: "OFFER_EXPIRED", note: "Offer timed out" },
      });
    }

    const live = booking.offers.find(
      (offer) => offer.status === "OFFERED" && offer.expiresAt.getTime() > now.getTime(),
    );
    if (live) {
      return {
        kind: "waiting",
        offerId: live.id,
        workerId: live.workerId,
        expiresAt: live.expiresAt,
      } as const;
    }

    const failures = booking.offers.filter(
      (offer) => offer.status === "DECLINED" || offer.status === "EXPIRED",
    ).length;

    const escalate = async (reason: string) => {
      if (booking.events.length === 0) {
        await tx.bookingEvent.create({
          data: { bookingId, type: "ESCALATED", note: reason },
        });
      }
      return { kind: "escalated", reason } as const;
    };

    if (failures >= MAX_FAILED_OFFERS) {
      return await escalate("Three offers declined or expired");
    }

    const candidates = await eligibleWorkers(tx, booking);
    if (candidates.length === 0) {
      return await escalate("No eligible worker available");
    }

    const [best] = preferredFirst(
      rankCandidates(candidates, now, bookingId),
      booking.requestedWorkerId,
    );
    if (!best) return await escalate("No eligible worker available");

    const expiresAt = new Date(
      now.getTime() +
        (booking.urgency === "SAME_DAY" ? SAME_DAY_OFFER_MINUTES : OFFER_MINUTES) * 60_000,
    );
    const offer = await tx.bookingOffer.create({
      data: { bookingId, workerId: best.id, expiresAt },
    });
    await tx.bookingEvent.create({
      data: { bookingId, type: "OFFERED", note: `Offered to ${best.displayName}` },
    });

    return {
      kind: "offered",
      offerId: offer.id,
      workerId: best.id,
      expiresAt,
    } as const;
  });
}

export type AcceptedJob = {
  bookingId: string;
  bookingNo: string;
  workerPhone: string;
  customerId: string;
  customerPhone: string;
  workerName: string;
  slotStart: Date;
  slotEnd: Date;
  serviceName: string;
};

/** Locks the booking row so two simultaneous accepts cannot both win. */
export async function acceptOffer(offerId: string, workerUserId: string): Promise<AcceptedJob> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const offer = await tx.bookingOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        workerId: true,
        bookingId: true,
        worker: { select: { userId: true, displayName: true, isActive: true } },
      },
    });

    if (!offer) throw new AppError("NOT_FOUND", "That offer does not exist.", 404);
    if (offer.worker.userId !== workerUserId) {
      throw new AppError("FORBIDDEN", "That offer belongs to another pro.", 403);
    }
    if (!offer.worker.isActive) {
      throw new AppError("FORBIDDEN", "Your pro account is suspended. Contact the office.", 403);
    }

    const locked = await tx.$queryRaw<
      { id: string; customerId: string; status: BookingStatus }[]
    >`
      SELECT id, "customerId", status FROM bookings WHERE id = ${offer.bookingId} FOR UPDATE
    `;
    const booking = locked[0];
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    if (offer.status !== "OFFERED") {
      throw new AppError("CONFLICT", "This job was already taken.", 409);
    }
    if (offer.expiresAt.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "That offer has expired.", 409);
    }
    if (booking.status !== "AWAITING_WORKER") {
      throw new AppError("CONFLICT", "This job is no longer open.", 409);
    }
    if (booking.customerId === offer.worker.userId) {
      throw new AppError("FORBIDDEN", "You cannot take your own booking.", 403);
    }

    const full = await tx.booking.findUniqueOrThrow({
      where: { id: booking.id },
      select: {
        id: true,
        bookingNo: true,
        slotStart: true,
        slotEnd: true,
        service: { select: { name: true } },
        customer: { select: { id: true, phone: true } },
      },
    });

    const clash = await tx.booking.findFirst({
      where: {
        id: { not: full.id },
        workerId: offer.workerId,
        status: { in: BLOCKING_STATUSES },
        slotStart: { lt: full.slotEnd },
        slotEnd: { gt: full.slotStart },
      },
      select: { id: true },
    });
    if (clash) {
      throw new AppError("CONFLICT", "That pro already has a job in this slot.", 409);
    }

    const now = new Date();
    await tx.bookingOffer.update({
      where: { id: offer.id },
      data: { status: "ACCEPTED", respondedAt: now },
    });
    await tx.bookingOffer.updateMany({
      where: { bookingId: booking.id, status: "OFFERED", id: { not: offer.id } },
      data: { status: "EXPIRED", respondedAt: now },
    });
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "CONFIRMED", workerId: offer.workerId, assignedAt: now },
    });
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "ASSIGNED",
        actorUserId: workerUserId,
        note: `${offer.worker.displayName} accepted`,
      },
    });
    await tx.workerProfile.update({
      where: { id: offer.workerId },
      data: { lastAssignedAt: now },
    });

    return {
      bookingId: full.id,
      bookingNo: full.bookingNo,
      workerPhone: "",
      customerId: full.customer.id,
      customerPhone: full.customer.phone,
      workerName: offer.worker.displayName,
      slotStart: full.slotStart,
      slotEnd: full.slotEnd,
      serviceName: full.service.name,
    };
  });
}

export async function declineOffer(offerId: string, workerUserId: string, reason: string): Promise<string> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const offer = await tx.bookingOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        status: true,
        bookingId: true,
        workerId: true,
        worker: { select: { userId: true, isActive: true } },
      },
    });
    if (!offer) throw new AppError("NOT_FOUND", "That offer does not exist.", 404);
    if (offer.worker.userId !== workerUserId) {
      throw new AppError("FORBIDDEN", "That offer belongs to another pro.", 403);
    }
    if (!offer.worker.isActive) {
      throw new AppError("FORBIDDEN", "Your pro account is suspended. Contact the office.", 403);
    }
    if (offer.status !== "OFFERED") {
      throw new AppError("CONFLICT", "That offer is already closed.", 409);
    }

    await tx.bookingOffer.update({
      where: { id: offer.id },
      data: { status: "DECLINED", respondedAt: new Date(), reason },
    });
    await tx.bookingEvent.create({
      data: { bookingId: offer.bookingId, type: "DECLINED", actorUserId: workerUserId, note: reason },
    });

    return offer.bookingId;
  });
}

/** Manual assignment from the office. Bypasses ranking, never eligibility. */
export async function assignWorker(input: {
  bookingId: string;
  workerId: string;
  adminUserId: string;
  note?: string;
}): Promise<{
  bookingId: string;
  bookingNo: string;
  customerId: string;
  customerPhone: string;
  workerName: string;
  slotStart: Date;
  slotEnd: Date;
  serviceName: string;
}> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: BookingStatus }[]>`
      SELECT id, status FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    const booking = locked[0];
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    if (booking.status !== "AWAITING_WORKER") {
      throw new AppError("CONFLICT", "Only unassigned bookings can be assigned.", 409);
    }

    const full = await tx.booking.findUniqueOrThrow({
      where: { id: input.bookingId },
      select: {
        id: true,
        bookingNo: true,
        serviceId: true,
        slotStart: true,
        slotEnd: true,
        ward: true,
        service: { select: { name: true } },
        customer: { select: { id: true, phone: true } },
      },
    });

    const worker = await tx.workerProfile.findFirst({
      where: {
        id: input.workerId,
        isActive: true,
        verificationState: "VERIFIED",
        services: { some: { serviceId: full.serviceId } },
      },
      select: { id: true, userId: true, displayName: true, dailyCap: true },
    });
    if (!worker || worker.userId === full.customer.id) {
      throw new AppError("VALIDATION", "That pro cannot take this service.", 422, {
        workerId: ["That pro does not offer this service or is not verified."],
      });
    }

    const clash = await tx.booking.findFirst({
      where: {
        workerId: worker.id,
        status: { in: BLOCKING_STATUSES },
        slotStart: { lt: full.slotEnd },
        slotEnd: { gt: full.slotStart },
      },
      select: { id: true },
    });
    if (clash) {
      throw new AppError("CONFLICT", "That pro already has a job in this slot.", 409);
    }

    const now = new Date();
    await tx.bookingOffer.updateMany({
      where: { bookingId: full.id, status: "OFFERED" },
      data: { status: "EXPIRED", respondedAt: now },
    });
    await tx.bookingOffer.upsert({
      where: { bookingId_workerId: { bookingId: full.id, workerId: worker.id } },
      create: {
        bookingId: full.id,
        workerId: worker.id,
        status: "ACCEPTED",
        expiresAt: now,
        respondedAt: now,
      },
      update: { status: "ACCEPTED", respondedAt: now },
    });
    await tx.booking.update({
      where: { id: full.id },
      data: { status: "CONFIRMED", workerId: worker.id, assignedAt: now },
    });
    await tx.bookingEvent.create({
      data: {
        bookingId: full.id,
        type: "ASSIGNED",
        actorUserId: input.adminUserId,
        note: input.note ? `Office assigned ${worker.displayName}: ${input.note}` : `Office assigned ${worker.displayName}`,
      },
    });
    await writeAudit(tx, {
      actorUserId: input.adminUserId,
      action: "BOOKING_ASSIGN",
      entityType: "booking",
      entityId: full.id,
      reason: input.note ?? null,
      metadata: { workerName: worker.displayName },
    });

    return {
      bookingId: full.id,
      bookingNo: full.bookingNo,
      customerId: full.customer.id,
      customerPhone: full.customer.phone,
      workerName: worker.displayName,
      slotStart: full.slotStart,
      slotEnd: full.slotEnd,
      serviceName: full.service.name,
    };
  });
}

/** The office queue: waiting bookings nobody is currently being asked about. */
export async function listUnassigned() {
  const prisma = getPrisma();

  // An offer nobody answered must not strand the booking: advance it first so
  // the queue shows the real state and the next pro gets a chance.
  const stale = await prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      offers: { some: { status: "OFFERED", expiresAt: { lte: new Date() } } },
    },
    select: { id: true },
    take: 20,
  });
  for (const row of stale) {
    try {
      await offerNext(row.id);
    } catch {
      // A single bad row must not hide the queue.
    }
  }

  return prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      offers: { none: { status: "OFFERED" } },
    },
    orderBy: { slotStart: "asc" },
    select: {
      id: true,
      bookingNo: true,
      ward: true,
      slotStart: true,
      slotEnd: true,
      urgency: true,
      createdAt: true,
      service: { select: { id: true, name: true } },
      customer: { select: { name: true, phone: true } },
      events: { where: { type: "ESCALATED" }, select: { createdAt: true }, take: 1 },
    },
  }).then((rows) =>
    // Same-day jobs jump the queue; within each group the earliest slot wins.
    rows.sort(
      (a, b) =>
        Number(b.urgency === "SAME_DAY") - Number(a.urgency === "SAME_DAY") ||
        a.slotStart.getTime() - b.slotStart.getTime(),
    ),
  );
}
