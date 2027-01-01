import "server-only";
import type { BookingStatus, Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { createLogger } from "@/lib/logger";
import { nepalDateKey, nepalInstant } from "@/lib/time";
import { coversSlot } from "../worker/availability";
import { preferredFirst, rankCandidates, type WorkerCandidate } from "./ranking";
import { notifyOffice, notifyProAssigned, notifyProUnassigned, smsEscalated } from "./notify";
import { cancelSlaAlarm } from "./sla";

const logger = createLogger();

export { preferredFirst, rankCandidates, type WorkerCandidate } from "./ranking";

export const BLOCKING_STATUSES: BookingStatus[] = [
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  // A job finished but not yet code-confirmed still occupies its slot.
  "AWAITING_CONFIRMATION",
];

/** Jobs the pro has already started: the office cannot move them to another pro. */
const STARTED_STATUSES: BookingStatus[] = ["EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"];

type Tx = Prisma.TransactionClient;

async function eligibleWorkers(
  tx: Tx,
  booking: {
    id: string;
    customerId: string;
    serviceId: string;
    slotStart: Date;
    slotEnd: Date;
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
              status: { in: BLOCKING_STATUSES },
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

export type PrepareResult =
  | { kind: "skipped"; reason: string }
  | { kind: "suggested"; workerId: string; workerName: string }
  | { kind: "escalated"; reason: string };

type PendingEscalation = {
  kind: "escalated";
  reason: string;
  bookingId: string;
  bookingNo: string;
  customerId: string;
  customerPhone: string;
  ward: number;
};

/**
 * Prepares one unassigned booking for the office. Pros never pick jobs, so
 * this never creates an offer or pings a pro. It suggests the best eligible
 * verified pro (the office still assigns them) or escalates when nobody
 * covers the slot. Safe to call repeatedly.
 *
 * Notifications are collected inside the transaction and sent after it
 * commits, so a failed ping can never roll back the suggestion.
 */
export async function prepareAssignment(bookingId: string): Promise<PrepareResult> {
  const prisma = getPrisma();

  const outcome = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: BookingStatus }[]>`
      SELECT id, status FROM bookings WHERE id = ${bookingId} FOR UPDATE
    `;
    const bookingRow = locked[0];

    if (!bookingRow) return null;
    if (bookingRow.status !== "AWAITING_WORKER") {
      return {
        result: { kind: "skipped", reason: "not-awaiting-worker" } as PrepareResult,
        notify: null as PendingEscalation | null,
      };
    }

    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        bookingNo: true,
        customerId: true,
        serviceId: true,
        slotStart: true,
        slotEnd: true,
        ward: true,
        requestedWorkerId: true,
        customer: { select: { id: true, phone: true } },
        events: { where: { type: "ESCALATED" }, select: { id: true, createdAt: true } },
      },
    });
    if (!booking) return null;

    const now = new Date();

    const escalate = async (
      reason: string,
    ): Promise<{ result: PrepareResult; notify: PendingEscalation | null }> => {
      const last = booking.events.reduce<number>(
        (max, event) => Math.max(max, event.createdAt.getTime()),
        Number.NEGATIVE_INFINITY,
      );
      // First escalation pages; repeats stay silent for 24h, then re-page.
      const first = now.getTime() - last > 24 * 60 * 60_000;
      if (first) {
        await tx.bookingEvent.create({
          data: { bookingId, type: "ESCALATED", note: reason },
        });
      }
      return {
        result: { kind: "escalated", reason },
        notify: first
          ? {
              kind: "escalated",
              reason,
              bookingId,
              bookingNo: booking.bookingNo,
              customerId: booking.customer.id,
              customerPhone: booking.customer.phone,
              ward: booking.ward,
            }
          : null,
      };
    };

    if (booking.slotStart.getTime() <= now.getTime()) {
      return await escalate("Slot start has passed");
    }

    const candidates = await eligibleWorkers(tx, booking);
    const [best] = preferredFirst(
      rankCandidates(candidates, now, bookingId),
      booking.requestedWorkerId,
    );
    if (!best) return await escalate("No verified pro covers this slot");

    return {
      result: { kind: "suggested", workerId: best.id, workerName: best.displayName } as PrepareResult,
      notify: null,
    };
  });

  if (!outcome) return { kind: "skipped", reason: "missing" };

  const notify = outcome.notify;
  if (notify) {
    try {
      await smsEscalated({
        userId: notify.customerId,
        phone: notify.customerPhone,
        bookingId: notify.bookingId,
        bookingNo: notify.bookingNo,
      });
      await notifyOffice({
        bookingId: notify.bookingId,
        bookingNo: notify.bookingNo,
        title: "Dispatch needs the office",
        body: `No pro covers this slot (Ward ${notify.ward}): ${notify.reason}.`,
      });
    } catch (error) {
      logger.warn("dispatch.notify_failed", { bookingId, error });
    }
  }

  return outcome.result;
}

export type AssignedBooking = {
  bookingId: string;
  bookingNo: string;
  customerId: string;
  customerPhone: string;
  workerName: string;
  workerUserId: string;
  workerPhone: string;
  previousWorkerUserId: string | null;
  previousWorkerName: string | null;
  mode: "assigned" | "reassigned";
  slotStart: Date;
  slotEnd: Date;
  serviceName: string;
};

/**
 * Office assignment, the only way a pro gets a job. An unassigned job gets a
 * pro; a confirmed job that has not started can move to another pro when the
 * first one cannot make it. Bypasses ranking, never eligibility.
 */
export async function assignWorker(input: {
  bookingId: string;
  workerId: string;
  adminUserId: string;
  note?: string;
}): Promise<AssignedBooking> {
  const prisma = getPrisma();

  const assigned = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: BookingStatus; workerId: string | null }[]>`
      SELECT id, status, "workerId" FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    const current = locked[0];
    if (!current) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const reassign = current.status === "CONFIRMED";
    if (!reassign && current.status !== "AWAITING_WORKER") {
      if (STARTED_STATUSES.includes(current.status)) {
        throw new AppError("CONFLICT", "The pro has already started this job, so it cannot move.", 409);
      }
      throw new AppError("CONFLICT", "Only unassigned or confirmed bookings can be assigned.", 409);
    }
    if (reassign && current.workerId === input.workerId) {
      throw new AppError("CONFLICT", "That pro already has this job.", 409);
    }

    const full = await tx.booking.findUniqueOrThrow({
      where: { id: input.bookingId },
      select: {
        id: true,
        bookingNo: true,
        serviceId: true,
        slotStart: true,
        slotEnd: true,
        service: { select: { name: true } },
        customer: { select: { id: true, phone: true } },
      },
    });

    if (full.slotStart.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "That slot has already started.", 409);
    }

    // Lock the pro row so clash/cap checks serialize against other assigns.
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM worker_profiles WHERE id = ${input.workerId} FOR UPDATE
    `;

    const worker = await tx.workerProfile.findFirst({
      where: {
        id: input.workerId,
        isActive: true,
        verificationState: "VERIFIED",
        user: { isActive: true },
        services: { some: { serviceId: full.serviceId } },
      },
      select: {
        id: true,
        userId: true,
        displayName: true,
        dailyCap: true,
        user: { select: { phone: true } },
        availability: { select: { weekday: true, startMinute: true, endMinute: true } },
      },
    });
    if (!worker || worker.userId === full.customer.id) {
      throw new AppError("VALIDATION", "That pro cannot take this service.", 422, {
        workerId: ["That pro does not offer this service or is not verified."],
      });
    }
    if (!coversSlot(worker.availability, full.slotStart, full.slotEnd)) {
      throw new AppError("CONFLICT", "That slot is outside the pro's working hours.", 409);
    }

    const clash = await tx.booking.findFirst({
      where: {
        id: { not: full.id },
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

    const dayStart = nepalInstant(nepalDateKey(full.slotStart), 0);
    const jobsToday = await tx.booking.count({
      where: {
        workerId: worker.id,
        id: { not: full.id },
        status: { in: BLOCKING_STATUSES },
        slotStart: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * 60 * 60_000) },
      },
    });
    if (jobsToday >= worker.dailyCap) {
      throw new AppError("CONFLICT", "That pro is fully booked that day.", 409);
    }

    const previous = reassign && current.workerId
      ? await tx.workerProfile.findUnique({
          where: { id: current.workerId },
          select: { displayName: true, userId: true },
        })
      : null;

    const now = new Date();
    const moved = await tx.booking.updateMany({
      where: { id: full.id, status: current.status, workerId: current.workerId },
      data: { status: "CONFIRMED", workerId: worker.id, assignedAt: now },
    });
    if (moved.count === 0) {
      throw new AppError("CONFLICT", "The booking changed. Refresh and try again.", 409);
    }
    // Clears any legacy pro offer still open on this job.
    await tx.bookingOffer.updateMany({
      where: { bookingId: full.id, status: "OFFERED" },
      data: { status: "EXPIRED", respondedAt: now },
    });
    await tx.workerProfile.update({
      where: { id: worker.id },
      data: { lastAssignedAt: now },
    });

    const note = previous
      ? `Office moved the job from ${previous.displayName} to ${worker.displayName}`
      : `Office assigned ${worker.displayName}`;
    await tx.bookingEvent.create({
      data: {
        bookingId: full.id,
        type: "ASSIGNED",
        actorUserId: input.adminUserId,
        note: input.note ? `${note}: ${input.note}` : note,
      },
    });
    await writeAudit(tx, {
      actorUserId: input.adminUserId,
      action: reassign ? "BOOKING_REASSIGN" : "BOOKING_ASSIGN",
      entityType: "booking",
      entityId: full.id,
      reason: input.note ?? null,
      metadata: {
        workerName: worker.displayName,
        ...(previous ? { previousWorkerName: previous.displayName } : {}),
      },
    });

    return {
      bookingId: full.id,
      bookingNo: full.bookingNo,
      customerId: full.customer.id,
      customerPhone: full.customer.phone,
      workerName: worker.displayName,
      workerUserId: worker.userId,
      workerPhone: worker.user.phone,
      previousWorkerUserId: previous?.userId ?? null,
      previousWorkerName: previous?.displayName ?? null,
      mode: reassign ? "reassigned" : "assigned",
      slotStart: full.slotStart,
      slotEnd: full.slotEnd,
      serviceName: full.service.name,
    } satisfies AssignedBooking;
  });

  try {
    await cancelSlaAlarm(assigned.bookingId);
  } catch (error) {
    logger.warn("dispatch.sla_cancel_failed", { bookingId: assigned.bookingId, error });
  }
  return assigned;
}

/** Notifies the pro who got the job, and the pro it was taken from. Best-effort. */
export async function notifyAssignedPros(assigned: AssignedBooking): Promise<void> {
  try {
    await notifyProAssigned({
      workerUserId: assigned.workerUserId,
      workerPhone: assigned.workerPhone,
      bookingId: assigned.bookingId,
      bookingNo: assigned.bookingNo,
      serviceName: assigned.serviceName,
      slotStart: assigned.slotStart,
      slotEnd: assigned.slotEnd,
    });
    if (assigned.previousWorkerUserId) {
      await notifyProUnassigned({
        workerUserId: assigned.previousWorkerUserId,
        bookingId: assigned.bookingId,
        bookingNo: assigned.bookingNo,
      });
    }
  } catch (error) {
    logger.warn("dispatch.pro_notify_failed", { bookingId: assigned.bookingId, error });
  }
}

/** Pure read of the office queue. Suggestions are computed by the dispatch page. */
export async function listUnassignedBookings() {
  return getPrisma().booking.findMany({
    where: { status: "AWAITING_WORKER" },
    orderBy: [{ slotStart: "asc" }, { createdAt: "asc" }],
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
      requestedWorker: { select: { id: true, displayName: true } },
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
