import "server-only";
import type { BookingStatus, Role } from "@prisma/client";
import type { RescheduleDecisionInput, RescheduleRequestInput } from "@/contracts/booking";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { formatSlotRange, nepalDateKey, nepalInstant } from "@/lib/time";
import { notifyUser } from "@/features/notifications/notifications";
import { coversSlot } from "../worker/availability";
import { cancelReminders, scheduleReminders } from "./reminders";
import { cancelSlaAlarm, scheduleSlaAlarm } from "./sla";
import { canReschedule } from "./reschedule-rules";
import { resolveBookableSlot } from "./slots";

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

async function loadBookingForActor(input: {
  bookingId: string;
  userId: string;
  roles: Role[];
}): Promise<BookingForMove> {
  const booking = await getPrisma().booking.findUnique({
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

async function assertSlotFree(input: {
  bookingId: string;
  customerId: string;
  workerId: string | null;
  slotStart: Date;
  slotEnd: Date;
}): Promise<void> {
  const clash = await getPrisma().booking.findFirst({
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

async function notifyOffice(input: { bookingId: string; bookingNo: string; when: string }): Promise<void> {
  const admins = await getPrisma().user.findMany({
    where: { isActive: true, roles: { some: { role: { in: ["ADMIN", "SUPERADMIN"] } } } },
    select: { id: true },
  });
  await Promise.all(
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
}

export async function requestReschedule(input: {
  bookingId: string;
  userId: string;
  roles: Role[];
  payload: RescheduleRequestInput;
}): Promise<{ requestId: string }> {
  const booking = await loadBookingForActor(input);
  const slotStart = new Date(input.payload.slotStart);
  const slot = resolveBookableSlot(slotStart, new Date());
  if (!slot.ok) {
    throw new AppError("VALIDATION", slot.message, 422, { slotStart: [slot.message] });
  }
  if (slotStart.getTime() === booking.slotStart.getTime()) {
    throw new AppError("VALIDATION", "That is the current time.", 422, {
      slotStart: ["Pick a different time."],
    });
  }

  const existing = await getPrisma().rescheduleRequest.findFirst({
    where: { bookingId: booking.id, status: "PENDING" },
    select: { id: true },
  });
  if (existing) {
    throw new AppError("CONFLICT", "A reschedule request is already waiting for the office.", 409);
  }
  await assertSlotFree({
    bookingId: booking.id,
    customerId: booking.customerId,
    workerId: booking.workerId,
    slotStart,
    slotEnd: slot.end,
  });

  const when = formatSlotRange(slotStart, slot.end);
  const request = await getPrisma().$transaction(async (tx) => {
    const created = await tx.rescheduleRequest.create({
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
        note: `Reschedule requested: ${when}`,
      },
    });
    return created;
  });

  if (booking.worker?.userId && booking.worker.userId !== input.userId) {
    await notifyUser({
      userId: booking.worker.userId,
      type: "reschedule_requested",
      title: "Reschedule request",
      body: `${booking.bookingNo} asked to move to ${when}. The office will confirm.`,
      href: "/worker/jobs",
      bookingId: booking.id,
    });
  }
  if (booking.customerId !== input.userId) {
    await notifyUser({
      userId: booking.customerId,
      type: "reschedule_requested",
      title: "Reschedule request",
      body: `Your pro asked to move ${booking.bookingNo} to ${when}. The office will confirm.`,
      href: `/bookings/${booking.id}`,
      bookingId: booking.id,
    });
  }
  await notifyOffice({ bookingId: booking.id, bookingNo: booking.bookingNo, when });

  return { requestId: request.id };
}

export async function decideReschedule(input: {
  bookingId: string;
  actorUserId: string;
  payload: RescheduleDecisionInput;
}): Promise<{ status: "approved" | "rejected" }> {
  const prisma = getPrisma();
  const request = await prisma.rescheduleRequest.findFirst({
    where: { id: input.payload.requestId, bookingId: input.bookingId },
    select: {
      id: true,
      status: true,
      slotStart: true,
      slotEnd: true,
      requestedByUserId: true,
      booking: {
        select: {
          id: true,
          bookingNo: true,
          ward: true,
          customerId: true,
          workerId: true,
          serviceId: true,
          worker: { select: { userId: true } },
          customer: { select: { phone: true } },
          service: { select: { name: true } },
        },
      },
    },
  });
  if (!request) throw new AppError("NOT_FOUND", "That request does not exist.", 404);
  if (request.status !== "PENDING") {
    throw new AppError("CONFLICT", "That request was already decided.", 409);
  }

  const approve = input.payload.action === "approve";
  const when = formatSlotRange(request.slotStart, request.slotEnd);

  if (approve) {
    const slot = resolveBookableSlot(request.slotStart, new Date());
    if (!slot.ok) throw new AppError("CONFLICT", slot.message, 422);
    await assertSlotFree({
      bookingId: request.booking.id,
      customerId: request.booking.customerId,
      workerId: request.booking.workerId,
      slotStart: request.slotStart,
      slotEnd: request.slotEnd,
    });
    // The office move must not strand the job on a pro who can no longer take
    // it: re-check eligibility (service, hours, daily cap), not just clashes.
    if (request.booking.workerId) {
      const worker = await prisma.workerProfile.findFirst({
        where: {
          id: request.booking.workerId,
          isActive: true,
          verificationState: "VERIFIED",
          services: { some: { serviceId: request.booking.serviceId } },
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
      const jobsToday = await prisma.booking.count({
        where: {
          workerId: worker.id,
          id: { not: request.booking.id },
          status: { in: ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"] },
          slotStart: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * 60 * 60_000) },
        },
      });
      if (jobsToday >= worker.dailyCap) {
        throw new AppError("CONFLICT", "The pro is fully booked that day. Pick another time.", 422);
      }
    }

    await prisma.$transaction([
      prisma.booking.update({
        where: { id: request.booking.id },
        data: { slotStart: request.slotStart, slotEnd: request.slotEnd },
      }),
      prisma.rescheduleRequest.update({
        where: { id: request.id },
        data: {
          status: "APPROVED",
          reviewedByUserId: input.actorUserId,
          reviewNote: input.payload.note ?? null,
          resolvedAt: new Date(),
        },
      }),
      prisma.rescheduleRequest.updateMany({
        where: { bookingId: request.booking.id, status: "PENDING", id: { not: request.id } },
        data: { status: "CANCELLED", resolvedAt: new Date() },
      }),
      prisma.bookingEvent.create({
        data: {
          bookingId: request.booking.id,
          type: "RESCHEDULED",
          actorUserId: input.actorUserId,
          note: `New time: ${when}`,
        },
      }),
    ]);

    await cancelReminders(request.booking.id);
    await cancelSlaAlarm(request.booking.id);
    await scheduleSlaAlarm({
      bookingId: request.booking.id,
      bookingNo: request.booking.bookingNo,
      ward: request.booking.ward,
    });
    await scheduleReminders({
      bookingId: request.booking.id,
      bookingNo: request.booking.bookingNo,
      serviceName: request.booking.service.name,
      phone: request.booking.customer.phone,
      slotStart: request.slotStart,
      slotEnd: request.slotEnd,
    });
  } else {
    await prisma.$transaction([
      prisma.rescheduleRequest.update({
        where: { id: request.id },
        data: {
          status: "REJECTED",
          reviewedByUserId: input.actorUserId,
          reviewNote: input.payload.note ?? null,
          resolvedAt: new Date(),
        },
      }),
      prisma.bookingEvent.create({
        data: {
          bookingId: request.booking.id,
          type: "NOTE",
          actorUserId: input.actorUserId,
          note: `Reschedule declined: ${input.payload.note ?? when}`,
        },
      }),
    ]);
  }

  await writeAudit(prisma, {
    actorUserId: input.actorUserId,
    action: approve ? "RESCHEDULE_APPROVE" : "RESCHEDULE_REJECT",
    entityType: "booking",
    entityId: request.booking.id,
    reason: input.payload.note ?? when,
    metadata: { requestId: request.id },
  });

  const recipients = new Map<string, { title: string; body: string; href: string }>();
  const notify = (userId: string, title: string, body: string, href: string) => {
    if (!recipients.has(userId)) recipients.set(userId, { title, body, href });
  };
  notify(
    request.booking.customerId,
    approve ? "Booking moved" : "Reschedule declined",
    approve
      ? `${request.booking.bookingNo} now starts at ${when}.`
      : `The office could not move ${request.booking.bookingNo}. Keep the current time or request another slot.`,
    `/bookings/${request.booking.id}`,
  );
  if (request.booking.worker?.userId) {
    notify(
      request.booking.worker.userId,
      approve ? "Job moved" : "Reschedule declined",
      approve
        ? `${request.booking.bookingNo} now starts at ${when}.`
        : `${request.booking.bookingNo} keeps its current time.`,
      "/worker/jobs",
    );
  }
  notify(
    request.requestedByUserId,
    approve ? "Reschedule approved" : "Reschedule declined",
    approve
      ? `Your new time for ${request.booking.bookingNo} is confirmed: ${when}.`
      : `Your reschedule for ${request.booking.bookingNo} was declined.`,
    `/bookings/${request.booking.id}`,
  );
  await Promise.all(
    [...recipients].map(([userId, message]) =>
      notifyUser({
        userId,
        type: approve ? "reschedule_approved" : "reschedule_rejected",
        ...message,
        bookingId: request.booking.id,
      }),
    ),
  );

  return { status: approve ? "approved" : "rejected" };
}
