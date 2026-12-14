import "server-only";
import type { BookingStatus, Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { createLogger } from "@/lib/logger";
import { nepalDateKey, nepalInstant } from "@/lib/time";
import { coversSlot } from "../worker/availability";
import { notifyUser } from "@/features/notifications/notifications";
import { preferredFirst, rankCandidates, type WorkerCandidate } from "./ranking";
import { SAME_DAY_OFFER_MINUTES } from "./urgency";
import { notifyOffice, smsEscalated } from "./notify";
import { cancelSlaAlarm } from "./sla";

const logger = createLogger();

export { preferredFirst, rankCandidates, type WorkerCandidate } from "./ranking";

export const OFFER_MINUTES = 15;
/** Three failed offers (decline or timeout) hand the job to the office. */
export const MAX_FAILED_OFFERS = 3;

const BLOCKING_STATUSES: BookingStatus[] = [
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  // A job finished but not yet code-confirmed still occupies its slot.
  "AWAITING_CONFIRMATION",
];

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

type PendingDispatchNotify =
  | {
      kind: "offered";
      workerUserId: string;
      workerPhone: string;
      workerName: string;
      bookingId: string;
      bookingNo: string;
      reoffer: boolean;
    }
  | {
      kind: "escalated";
      reason: string;
      bookingId: string;
      bookingNo: string;
      customerId: string;
      customerPhone: string;
      ward: number;
    };

/**
 * Advances one booking: expires stale offers, then offers the job to the best
 * eligible worker, or escalates to the office. Safe to call repeatedly.
 *
 * Notifications are collected inside the transaction and sent after it
 * commits, so a failed ping can never roll back dispatch. Every path that
 * reaches an outcome notifies someone: the newly offered worker on an offer
 * (including a re-offer after a timeout), and the office plus the customer on
 * an escalation — no matter which caller (decline, read, sweep) got here.
 */
export async function offerNext(bookingId: string): Promise<DispatchResult> {
  const prisma = getPrisma();

  const outcome = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: BookingStatus }[]>`
      SELECT id, status FROM bookings WHERE id = ${bookingId} FOR UPDATE
    `;
    const bookingRow = locked[0];

    if (!bookingRow) return null;
    if (bookingRow.status !== "AWAITING_WORKER") {
      return { result: { kind: "skipped", reason: "not-awaiting-worker" } as const, notify: null };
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
        urgency: true,
        customer: { select: { id: true, phone: true } },
        events: { where: { type: "ESCALATED" }, select: { id: true, createdAt: true } },
        offers: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!booking) return null;

    const now = new Date();
    const stale = booking.offers.filter(
      (offer) => offer.status === "OFFERED" && offer.expiresAt.getTime() <= now.getTime(),
    );

    for (const offer of stale) {
      await tx.bookingOffer.updateMany({
        where: { id: offer.id, status: "OFFERED" },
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
        result: {
          kind: "waiting",
          offerId: live.id,
          workerId: live.workerId,
          expiresAt: live.expiresAt,
        } as const,
        notify: null,
      };
    }

    const failures = booking.offers.filter(
      (offer) => offer.status === "DECLINED" || offer.status === "EXPIRED",
    ).length;

    const escalate = async (
      reason: string,
    ): Promise<{ result: DispatchResult; notify: PendingDispatchNotify | null }> => {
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
    const contact = await tx.workerProfile.findUnique({
      where: { id: best.id },
      select: { userId: true, user: { select: { phone: true } } },
    });

    return {
      result: {
        kind: "offered",
        offerId: offer.id,
        workerId: best.id,
        expiresAt,
      } as const,
      notify: contact
        ? ({
            kind: "offered",
            workerUserId: contact.userId,
            workerPhone: contact.user.phone,
            workerName: best.displayName,
            bookingId,
            bookingNo: booking.bookingNo,
            reoffer: stale.length > 0,
          } satisfies PendingDispatchNotify)
        : null,
    };
  });

  if (!outcome) return { kind: "skipped", reason: "missing" };

  const notify = outcome.notify as PendingDispatchNotify | null;
  if (notify) {
    try {
      if (notify.kind === "offered") {
        await notifyUser({
          userId: notify.workerUserId,
          type: "job_offered",
          title: notify.reoffer ? "A job needs you" : "New job offer",
          body: `${notify.bookingNo} is waiting for your answer. Open your jobs to accept.`,
          href: "/worker/jobs",
          bookingId: notify.bookingId,
          sms: {
            phone: notify.workerPhone,
            body: `Sajilo DMK: new job ${notify.bookingNo}. Open your jobs to accept before the offer expires.`,
          },
        });
      } else {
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
          body: `No pro picked up the job (Ward ${notify.ward}): ${notify.reason}.`,
        });
      }
    } catch (error) {
      logger.warn("dispatch.notify_failed", { bookingId, error });
    }
  }

  return outcome.result;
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

/** Locks offer, then booking, then the worker profile row so two simultaneous accepts cannot both win. */
export async function acceptOffer(offerId: string, workerUserId: string): Promise<AcceptedJob> {
  const prisma = getPrisma();

  const accepted = await prisma.$transaction(async (tx) => {
    const lockedOffer = await tx.$queryRaw<
      { id: string; bookingId: string; workerId: string }[]
    >`
      SELECT id, "bookingId", "workerId" FROM booking_offers WHERE id = ${offerId} FOR UPDATE
    `;
    const offerRow = lockedOffer[0];
    if (!offerRow) throw new AppError("NOT_FOUND", "That offer does not exist.", 404);

    const offer = await tx.bookingOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        workerId: true,
        bookingId: true,
        worker: {
          select: {
            userId: true,
            displayName: true,
            isActive: true,
            verificationState: true,
            dailyCap: true,
            availability: { select: { weekday: true, startMinute: true, endMinute: true } },
            user: { select: { isActive: true, phone: true } },
            services: { select: { serviceId: true } },
          },
        },
      },
    });

    if (!offer) throw new AppError("NOT_FOUND", "That offer does not exist.", 404);
    if (offer.worker.userId !== workerUserId) {
      throw new AppError("FORBIDDEN", "That offer belongs to another pro.", 403);
    }
    if (!offer.worker.isActive || !offer.worker.user.isActive) {
      throw new AppError("FORBIDDEN", "Your pro account is suspended. Contact the office.", 403);
    }
    if (offer.worker.verificationState !== "VERIFIED") {
      throw new AppError("FORBIDDEN", "Your pro account is not verified yet.", 403);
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
        serviceId: true,
        slotStart: true,
        slotEnd: true,
        service: { select: { name: true } },
        customer: { select: { id: true, phone: true } },
      },
    });

    // Eligibility is re-run at accept time, not trusted from offer time.
    if (full.slotStart.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "That slot has already started.", 409);
    }
    if (!offer.worker.services.some((row) => row.serviceId === full.serviceId)) {
      throw new AppError("CONFLICT", "That pro no longer offers this service.", 409);
    }
    if (!coversSlot(offer.worker.availability, full.slotStart, full.slotEnd)) {
      throw new AppError("CONFLICT", "That slot is outside the pro's working hours.", 409);
    }

    // Serialize against other accepts/assigns for this pro before cap checks.
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM worker_profiles WHERE id = ${offer.workerId} FOR UPDATE
    `;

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

    const dayStart = nepalInstant(nepalDateKey(full.slotStart), 0);
    const jobsToday = await tx.booking.count({
      where: {
        workerId: offer.workerId,
        id: { not: full.id },
        status: { in: [...BLOCKING_STATUSES, "AWAITING_CONFIRMATION"] },
        slotStart: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * 60 * 60_000) },
      },
    });
    if (jobsToday >= offer.worker.dailyCap) {
      throw new AppError("CONFLICT", "That pro is fully booked that day.", 409);
    }

    const now = new Date();
    const claimed = await tx.bookingOffer.updateMany({
      where: { id: offer.id, status: "OFFERED" },
      data: { status: "ACCEPTED", respondedAt: now },
    });
    if (claimed.count === 0) {
      throw new AppError("CONFLICT", "This job was already taken.", 409);
    }
    await tx.bookingOffer.updateMany({
      where: { bookingId: booking.id, status: "OFFERED", id: { not: offer.id } },
      data: { status: "EXPIRED", respondedAt: now },
    });
    const confirmed = await tx.booking.updateMany({
      where: { id: booking.id, status: "AWAITING_WORKER" },
      data: { status: "CONFIRMED", workerId: offer.workerId, assignedAt: now },
    });
    if (confirmed.count === 0) {
      throw new AppError("CONFLICT", "This job is no longer open.", 409);
    }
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
      workerPhone: offer.worker.user.phone,
      customerId: full.customer.id,
      customerPhone: full.customer.phone,
      workerName: offer.worker.displayName,
      slotStart: full.slotStart,
      slotEnd: full.slotEnd,
      serviceName: full.service.name,
    };
  });

  // The SLA alarm is cancelled inside dispatch too (routes also do this);
  // best-effort post-commit, never fail the accept over it.
  try {
    await cancelSlaAlarm(accepted.bookingId);
  } catch (error) {
    logger.warn("dispatch.sla_cancel_failed", { bookingId: accepted.bookingId, error });
  }
  return accepted;
}

export async function declineOffer(offerId: string, workerUserId: string, reason: string): Promise<string> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const lockedOffer = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM booking_offers WHERE id = ${offerId} FOR UPDATE
    `;
    if (!lockedOffer[0]) throw new AppError("NOT_FOUND", "That offer does not exist.", 404);

    const offer = await tx.bookingOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        status: true,
        expiresAt: true,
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
    if (offer.expiresAt.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "That offer has expired.", 409);
    }

    const lockedBooking = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${offer.bookingId} FOR UPDATE
    `;
    if (!lockedBooking[0]) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const claimed = await tx.bookingOffer.updateMany({
      where: { id: offer.id, status: "OFFERED" },
      data: { status: "DECLINED", respondedAt: new Date(), reason },
    });
    if (claimed.count === 0) {
      throw new AppError("CONFLICT", "That offer is already closed.", 409);
    }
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

  const assigned = await prisma.$transaction(async (tx) => {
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

    if (full.slotStart.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "That slot has already started.", 409);
    }

    // Lock the pro row so clash/cap checks serialize against accepts.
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
        status: { in: [...BLOCKING_STATUSES, "AWAITING_CONFIRMATION"] },
        slotStart: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * 60 * 60_000) },
      },
    });
    if (jobsToday >= worker.dailyCap) {
      throw new AppError("CONFLICT", "That pro is fully booked that day.", 409);
    }

    const now = new Date();
    await tx.bookingOffer.updateMany({
      where: { bookingId: full.id, status: "OFFERED" },
      data: { status: "EXPIRED", respondedAt: now },
    });
    // Resurrecting a previously declined/expired offer row resets its
    // expiry and reason so no stale decline text survives on an ACCEPTED row.
    await tx.bookingOffer.upsert({
      where: { bookingId_workerId: { bookingId: full.id, workerId: worker.id } },
      create: {
        bookingId: full.id,
        workerId: worker.id,
        status: "ACCEPTED",
        expiresAt: now,
        respondedAt: now,
      },
      update: { status: "ACCEPTED", respondedAt: now, expiresAt: now, reason: null },
    });
    const confirmed = await tx.booking.updateMany({
      where: { id: full.id, status: "AWAITING_WORKER" },
      data: { status: "CONFIRMED", workerId: worker.id, assignedAt: now },
    });
    if (confirmed.count === 0) {
      throw new AppError("CONFLICT", "Only unassigned bookings can be assigned.", 409);
    }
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

  try {
    await cancelSlaAlarm(assigned.bookingId);
  } catch (error) {
    logger.warn("dispatch.sla_cancel_failed", { bookingId: assigned.bookingId, error });
  }
  return assigned;
}

/** Pure read of the office queue; never advances offers. */
export async function listUnassignedBookings() {
  return getPrisma().booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      offers: { none: { status: "OFFERED" } },
    },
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

/**
 * Legacy advancing wrapper: an offer nobody answered is advanced first so
 * legacy read-path callers (admin dispatch page) show the real state. The
 * cron `sweepDispatchOffers` is the primary driver. New GET routes must use
 * the pure `listUnassignedBookings` instead — GET must not mutate.
 */
export async function listUnassigned() {
  const prisma = getPrisma();

  const stale = await prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      offers: { some: { status: "OFFERED", expiresAt: { lte: new Date() } } },
    },
    select: { id: true },
    orderBy: [{ slotStart: "asc" }, { createdAt: "asc" }],
    take: 20,
  });
  for (const row of stale) {
    try {
      await offerNext(row.id);
    } catch (error) {
      logger.warn("dispatch.queue_advance_failed", { bookingId: row.id, error });
    }
  }

  return listUnassignedBookings();
}
