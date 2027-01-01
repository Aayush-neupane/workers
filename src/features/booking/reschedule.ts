import "server-only";
import type { BookingStatus, Prisma, Role } from "@prisma/client";
import type { RescheduleDecisionInput, RescheduleRequestInput } from "@/contracts/booking";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { createLogger } from "@/lib/logger";
import { formatSlotRange, nepalDateKey, nepalInstant } from "@/lib/time";
import { notifyUser } from "@/features/notifications/notifications";
import { coversSlot } from "../worker/availability";
import { cancelReminders, scheduleReminders } from "./reminders";
import { cancelSlaAlarm, scheduleSlaAlarm } from "./sla";
import { canReschedule } from "./reschedule-rules";
import { resolveBookableSlot } from "./slots";
import { isSameDaySlot, sameDaySurchargePaisa } from "./urgency";
import { prepareAssignment } from "./dispatch";

const logger = createLogger();

const CONFLICT_STATUSES: BookingStatus[] = [
  "AWAITING_WORKER",
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  "AWAITING_CONFIRMATION",
  "COMPLETED",
  "DISPUTED",
];

type BookingForMove = {
  id: string;
  bookingNo: string;
  customerId: string;
  workerId: string | null;
  slotStart: Date;
  slotEnd: Date;
  status: BookingStatus;
  worker: { userId: string; displayName: string } | null;
};

type BookingDb = Pick<Prisma.TransactionClient, "booking">;

async function loadBookingForActor(
  input: {
    bookingId: string;
    userId: string;
    roles: Role[];
  },
  db: BookingDb = getPrisma(),
): Promise<BookingForMove> {
  const booking = await db.booking.findUnique({
    where: { id: input.bookingId },
    select: {
      id: true,
      bookingNo: true,
      customerId: true,
      workerId: true,
      slotStart: true,
      slotEnd: true,
      status: true,
      worker: { select: { userId: true, displayName: true } },
    },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

  const isCustomer = booking.customerId === input.userId;
  const isWorker = booking.worker?.userId === input.userId;
  if (!isCustomer && !isWorker) {
    throw new AppError("FORBIDDEN", "That booking is not yours.", 403);
  }
  if (!canReschedule(booking.status)) {
    throw new AppError("CONFLICT", "This booking can no longer be moved online.", 409);
  }
  return booking;
}

export async function assertSlotFree(
  input: {
    bookingId: string;
    customerId: string;
    workerId: string | null;
    slotStart: Date;
    slotEnd: Date;
  },
  db: BookingDb = getPrisma(),
): Promise<void> {
  const clash = await db.booking.findFirst({
    where: {
      id: { not: input.bookingId },
      status: { in: CONFLICT_STATUSES },
      slotStart: { lt: input.slotEnd },
      slotEnd: { gt: input.slotStart },
      OR: [
        { customerId: input.customerId },
        ...(input.workerId ? [{ workerId: input.workerId }] : []),
      ],
    },
    select: { slotStart: true, slotEnd: true },
  });
  if (clash) {
    throw new AppError("CONFLICT", "That time clashes with another booking. Pick another slot.", 422, {
      slotStart: ["That time clashes with another booking."],
    });
  }
}

/** Auto-expires PENDING requests whose requested slot has already passed. */
export async function expireStaleRescheduleRequests(
  tx: Pick<Prisma.TransactionClient, "rescheduleRequest">,
  bookingId: string,
  now = new Date(),
): Promise<number> {
  const expired = await tx.rescheduleRequest.updateMany({
    where: { bookingId, status: "PENDING", slotStart: { lte: now } },
    data: { status: "CANCELLED", resolvedAt: now },
  });
  return expired.count;
}

async function notifyOffice(input: { bookingId: string; bookingNo: string; when: string }): Promise<void> {
  const admins = await getPrisma().user.findMany({
    where: { isActive: true, roles: { some: { role: { in: ["ADMIN", "SUPERADMIN"] } } } },
    select: { id: true },
  });
  const results = await Promise.allSettled(
    admins.map((admin) =>
      notifyUser({
        userId: admin.id,
        type: "reschedule_requested",
        title: "Reschedule request",
        body: `${input.bookingNo} asked to move to ${input.when}.`,
        href: `/admin/bookings/${input.bookingId}`,
        bookingId: input.bookingId,
      }),
    ),
  );
  for (const result of results) {
    if (result.status === "rejected") {
      logger.warn("reschedule.office_notify_failed", { bookingId: input.bookingId, error: result.reason });
    }
  }
}

async function safeNotify(label: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    logger.warn("reschedule.notify_failed", { label, error });
  }
}

export async function requestReschedule(input: {
  bookingId: string;
  userId: string;
  roles: Role[];
  payload: RescheduleRequestInput;
}): Promise<{ requestId: string }> {
  const prisma = getPrisma();
  const slotStart = new Date(input.payload.slotStart);

  const created = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const booking = await loadBookingForActor(input, tx);

    const slot = resolveBookableSlot(slotStart, new Date());
    if (!slot.ok) {
      throw new AppError("VALIDATION", slot.message, 422, { slotStart: [slot.message] });
    }
    if (slotStart.getTime() === booking.slotStart.getTime()) {
      throw new AppError("VALIDATION", "That is the current time.", 422, {
        slotStart: ["Pick a different time."],
      });
    }

    // A stale PENDING whose slot has passed no longer blocks a fresh request.
    await expireStaleRescheduleRequests(tx, booking.id);

    const existing = await tx.rescheduleRequest.findFirst({
      where: { bookingId: booking.id, status: "PENDING" },
      select: { id: true },
    });
    if (existing) {
      throw new AppError("CONFLICT", "A reschedule request is already waiting for the office.", 409);
    }

    await assertSlotFree(
      {
        bookingId: booking.id,
        customerId: booking.customerId,
        workerId: booking.workerId,
        slotStart,
        slotEnd: slot.end,
      },
      tx,
    );

    const request = await tx.rescheduleRequest.create({
      data: {
        bookingId: booking.id,
        requestedByUserId: input.userId,
        slotStart,
        slotEnd: slot.end,
        reason: input.payload.reason,
      },
      select: { id: true },
    });
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "NOTE",
        actorUserId: input.userId,
        note: `Reschedule requested: ${formatSlotRange(slotStart, slot.end)}`,
      },
    });
    return { request, booking, slotEnd: slot.end };
  });

  const { booking } = created;
  const when = formatSlotRange(slotStart, created.slotEnd);
  const workerUserId = booking.worker?.userId;
  if (workerUserId && workerUserId !== input.userId) {
    await safeNotify("worker", () =>
      notifyUser({
        userId: workerUserId,
        type: "reschedule_requested",
        title: "Reschedule request",
        body: `${booking.bookingNo} asked to move to ${when}. The office will confirm.`,
        href: "/worker/jobs",
        bookingId: booking.id,
      }),
    );
  }
  if (booking.customerId !== input.userId) {
    await safeNotify("customer", () =>
      notifyUser({
        userId: booking.customerId,
        type: "reschedule_requested",
        title: "Reschedule request",
        body: `Your pro asked to move ${booking.bookingNo} to ${when}. The office will confirm.`,
        href: `/bookings/${booking.id}`,
        bookingId: booking.id,
      }),
    );
  }
  await safeNotify("office", () => notifyOffice({ bookingId: booking.id, bookingNo: booking.bookingNo, when }));

  return { requestId: created.request.id };
}

export async function decideReschedule(input: {
  bookingId: string;
  actorUserId: string;
  /** When supplied, office authorization is asserted here; the admin route's
   * permission check remains the fallback until the route passes roles. */
  roles?: Role[];
  payload: RescheduleDecisionInput;
}): Promise<{ status: "approved" | "rejected" }> {
  if (input.roles) {
    const allowed = input.roles.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT"].includes(role));
    if (!allowed) throw new AppError("FORBIDDEN", "Only the office can decide a reschedule.", 403);
  }
  const prisma = getPrisma();
  const approve = input.payload.action === "approve";

  const outcome = await prisma.$transaction(async (tx) => {
    const lockedRequest = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM reschedule_requests WHERE id = ${input.payload.requestId} FOR UPDATE
    `;
    if (!lockedRequest[0]) throw new AppError("NOT_FOUND", "That request does not exist.", 404);

    const request = await tx.rescheduleRequest.findFirst({
      where: { id: input.payload.requestId, bookingId: input.bookingId },
      select: {
        id: true,
        status: true,
        slotStart: true,
        slotEnd: true,
        requestedByUserId: true,
      },
    });
    if (!request) throw new AppError("NOT_FOUND", "That request does not exist.", 404);

    const lockedBooking = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!lockedBooking[0]) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: {
        id: true,
        bookingNo: true,
        ward: true,
        customerId: true,
        workerId: true,
        serviceId: true,
        status: true,
        estimatePaisa: true,
        worker: { select: { userId: true } },
        customer: { select: { phone: true } },
        service: { select: { name: true, basePricePaisa: true } },
        address: { select: { contactPhone: true } },
      },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    // Conditional claim: exactly one decider wins.
    const claimed = await tx.rescheduleRequest.updateMany({
      where: { id: request.id, status: "PENDING" },
      data: {
        status: approve ? "APPROVED" : "REJECTED",
        reviewedByUserId: input.actorUserId,
        reviewNote: input.payload.note ?? null,
        resolvedAt: new Date(),
      },
    });
    if (claimed.count === 0) {
      throw new AppError("CONFLICT", "That request was already decided.", 409);
    }

    const when = formatSlotRange(request.slotStart, request.slotEnd);

    if (approve) {
      if (!canReschedule(booking.status)) {
        throw new AppError("CONFLICT", "This booking can no longer be moved.", 409);
      }
      const slot = resolveBookableSlot(request.slotStart, new Date());
      if (!slot.ok) throw new AppError("CONFLICT", slot.message, 422);
      await assertSlotFree(
        {
          bookingId: booking.id,
          customerId: booking.customerId,
          workerId: booking.workerId,
          slotStart: request.slotStart,
          slotEnd: request.slotEnd,
        },
        tx,
      );
      // The office move must not strand the job on a pro who can no longer take
      // it: re-check eligibility (service, hours, daily cap), not just clashes.
      if (booking.workerId) {
        const worker = await tx.workerProfile.findFirst({
          where: {
            id: booking.workerId,
            isActive: true,
            verificationState: "VERIFIED",
            user: { isActive: true },
            services: { some: { serviceId: booking.serviceId } },
          },
          select: { id: true, dailyCap: true, availability: true },
        });
        if (!worker) {
          throw new AppError(
            "CONFLICT",
            "The assigned pro no longer takes this service. Reassign first, then approve.",
            422,
          );
        }
        if (!coversSlot(worker.availability, request.slotStart, request.slotEnd)) {
          throw new AppError("CONFLICT", "The new time is outside the pro's working hours.", 422);
        }
        const dayStart = nepalInstant(nepalDateKey(request.slotStart), 0);
        const jobsToday = await tx.booking.count({
          where: {
            workerId: worker.id,
            id: { not: booking.id },
            status: { in: ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"] },
            slotStart: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * 60 * 60_000) },
          },
        });
        if (jobsToday >= worker.dailyCap) {
          throw new AppError("CONFLICT", "The pro is fully booked that day. Pick another time.", 422);
        }
      }

      // Recompute urgency/surcharge/estimate for the new slot (same-day rule:
      // any slot-day == today carries the surcharge).
      const surchargePaisa = isSameDaySlot(request.slotStart, new Date())
        ? sameDaySurchargePaisa(booking.service.basePricePaisa)
        : 0;
      const estimatePaisa = booking.service.basePricePaisa + surchargePaisa;

      const moved = await tx.booking.updateMany({
        where: { id: booking.id, status: booking.status },
        data: {
          slotStart: request.slotStart,
          slotEnd: request.slotEnd,
          surchargePaisa,
          estimatePaisa,
          urgency: surchargePaisa > 0 ? "SAME_DAY" : "STANDARD",
        },
      });
      if (moved.count === 0) {
        throw new AppError("CONFLICT", "This booking changed. Review it again.", 409);
      }
      await tx.rescheduleRequest.updateMany({
        where: { bookingId: booking.id, status: "PENDING", id: { not: request.id } },
        data: { status: "CANCELLED", resolvedAt: new Date() },
      });
      // An unassigned booking's live offers were made for the old slot.
      if (booking.status === "AWAITING_WORKER") {
        await tx.bookingOffer.updateMany({
          where: { bookingId: booking.id, status: "OFFERED" },
          data: { status: "EXPIRED", respondedAt: new Date() },
        });
      }
      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          type: "RESCHEDULED",
          actorUserId: input.actorUserId,
          note: `New time: ${when}`,
        },
      });
    } else {
      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          type: "NOTE",
          actorUserId: input.actorUserId,
          note: `Reschedule declined: ${input.payload.note ?? when}`,
        },
      });
    }

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: approve ? "RESCHEDULE_APPROVE" : "RESCHEDULE_REJECT",
      entityType: "booking",
      entityId: booking.id,
      reason: input.payload.note ?? when,
      metadata: { requestId: request.id },
    });

    return { booking, request, when };
  });

  const { booking, request, when } = outcome;

  if (approve) {
    await cancelReminders(booking.id);
    await cancelSlaAlarm(booking.id);
    // SLA alarm only while still waiting for a pro.
    if (booking.status === "AWAITING_WORKER") {
      await scheduleSlaAlarm({
        bookingId: booking.id,
        bookingNo: booking.bookingNo,
        ward: booking.ward,
      });
      try {
        await prepareAssignment(booking.id);
      } catch (error) {
        logger.warn("reschedule.prepare_failed", { bookingId: booking.id, error });
      }
    }
    if (booking.workerId) {
      await scheduleReminders({
        bookingId: booking.id,
        bookingNo: booking.bookingNo,
        serviceName: booking.service.name,
        phone: booking.address?.contactPhone ?? booking.customer.phone,
        slotStart: request.slotStart,
        slotEnd: request.slotEnd,
      });
    }
  }

  const recipients = new Map<string, { title: string; body: string; href: string }>();
  const notify = (userId: string, title: string, body: string, href: string) => {
    if (!recipients.has(userId)) recipients.set(userId, { title, body, href });
  };
  notify(
    booking.customerId,
    approve ? "Booking moved" : "Reschedule declined",
    approve
      ? `${booking.bookingNo} now starts at ${when}.`
      : `The office could not move ${booking.bookingNo}. Keep the current time or request another slot.`,
    `/bookings/${booking.id}`,
  );
  if (booking.worker?.userId) {
    notify(
      booking.worker.userId,
      approve ? "Job moved" : "Reschedule declined",
      approve
        ? `${booking.bookingNo} now starts at ${when}.`
        : `${booking.bookingNo} keeps its current time.`,
      "/worker/jobs",
    );
  }
  notify(
    request.requestedByUserId,
    approve ? "Reschedule approved" : "Reschedule declined",
    approve
      ? `Your new time for ${booking.bookingNo} is confirmed: ${when}.`
      : `Your reschedule for ${booking.bookingNo} was declined.`,
    `/bookings/${booking.id}`,
  );
  const results = await Promise.allSettled(
    [...recipients].map(([userId, message]) =>
      notifyUser({
        userId,
        type: approve ? "reschedule_approved" : "reschedule_rejected",
        ...message,
        bookingId: booking.id,
      }),
    ),
  );
  for (const result of results) {
    if (result.status === "rejected") {
      logger.warn("reschedule.decision_notify_failed", { bookingId: booking.id, error: result.reason });
    }
  }

  return { status: approve ? "approved" : "rejected" };
}
