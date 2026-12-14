import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";
import { formatNpr } from "@/lib/money";
import { notifyUser } from "@/features/notifications/notifications";
import type { BookingStatus } from "@prisma/client";

const logger = createLogger();

/** A part can be quoted while the job is open, before the code is entered. */
const OPEN_STATUSES: BookingStatus[] = ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"];

export type PartView = {
  id: string;
  name: string;
  amountPaisa: number;
  status: "REQUESTED" | "APPROVED" | "DECLINED";
  createdAt: string;
};

export async function requestPart(input: {
  workerUserId: string;
  bookingId: string;
  name: string;
  amountPaisa: number;
}): Promise<PartView> {
  const prisma = getPrisma();

  const created = await prisma.$transaction(async (tx) => {
    const worker = await tx.workerProfile.findUnique({
      where: { userId: input.workerUserId },
      select: { id: true, isActive: true },
    });
    if (!worker) throw new AppError("FORBIDDEN", "Only an assigned pro can quote parts.", 403);
    if (!worker.isActive) {
      throw new AppError("FORBIDDEN", "Your pro account is suspended. Contact the office.", 403);
    }

    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That job does not exist.", 404);

    const booking = await tx.booking.findFirst({
      where: { id: input.bookingId, workerId: worker.id },
      select: { id: true, status: true, customerId: true },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That job does not exist.", 404);
    if (!OPEN_STATUSES.includes(booking.status)) {
      throw new AppError("CONFLICT", "Parts can only be quoted while the job is open.", 409);
    }

    const part = await tx.bookingPart.create({
      data: {
        bookingId: booking.id,
        requestedByUserId: input.workerUserId,
        name: input.name,
        amountPaisa: input.amountPaisa,
      },
      select: { id: true, name: true, amountPaisa: true, status: true, createdAt: true },
    });
    return { part, customerId: booking.customerId };
  });

  try {
    await notifyUser({
      userId: created.customerId,
      type: "part_requested",
      title: "Part quote needs your approval",
      body: `${created.part.name} — ${formatNpr(created.part.amountPaisa)}. Approve or decline before the pro buys it.`,
      href: `/bookings/${input.bookingId}`,
      bookingId: input.bookingId,
    });
  } catch (error) {
    logger.warn("part.notify_failed", { bookingId: input.bookingId, error });
  }

  return { ...created.part, createdAt: created.part.createdAt.toISOString() };
}

export async function decidePart(input: {
  customerUserId: string;
  bookingId: string;
  partId: string;
  action: "approve" | "decline";
}): Promise<PartView> {
  const prisma = getPrisma();
  const status = input.action === "approve" ? "APPROVED" : "DECLINED";

  const decided = await prisma.$transaction(async (tx) => {
    const part = await tx.bookingPart.findFirst({
      where: {
        id: input.partId,
        bookingId: input.bookingId,
        booking: { customerId: input.customerUserId },
      },
      select: {
        id: true,
        name: true,
        amountPaisa: true,
        booking: { select: { worker: { select: { userId: true } } } },
      },
    });
    if (!part) throw new AppError("NOT_FOUND", "That part request does not exist.", 404);

    const claimed = await tx.bookingPart.updateMany({
      where: {
        id: part.id,
        status: "REQUESTED",
        booking: { status: { in: OPEN_STATUSES } },
      },
      data: { status, decidedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new AppError("CONFLICT", "That part was already decided, or this job is closed.", 409);
    }

    const updated = await tx.bookingPart.findUniqueOrThrow({
      where: { id: part.id },
      select: { id: true, name: true, amountPaisa: true, status: true, createdAt: true },
    });
    return { updated, workerUserId: part.booking.worker?.userId ?? null, name: part.name, amountPaisa: part.amountPaisa };
  });

  const workerUserId = decided.workerUserId;
  if (workerUserId) {
    try {
      await notifyUser({
        userId: workerUserId,
        type: "part_decided",
        title: status === "APPROVED" ? "Part approved" : "Part declined",
        body: `${decided.name} — ${formatNpr(decided.amountPaisa)} was ${status.toLowerCase()} by the customer.`,
        href: "/worker/jobs",
        bookingId: input.bookingId,
      });
    } catch (error) {
      logger.warn("part.notify_failed", { bookingId: input.bookingId, error });
    }
  }

  return { ...decided.updated, createdAt: decided.updated.createdAt.toISOString() };
}
