import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notifyUser } from "@/features/notifications/notifications";

/** A part can be quoted while the job is open, before the code is entered. */
const OPEN_STATUSES = ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"];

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
  const worker = await prisma.workerProfile.findUnique({
    where: { userId: input.workerUserId },
    select: { id: true },
  });
  if (!worker) throw new AppError("FORBIDDEN", "Only an assigned pro can quote parts.", 403);

  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, workerId: worker.id },
    select: { id: true, status: true, customerId: true },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That job does not exist.", 404);
  if (!OPEN_STATUSES.includes(booking.status)) {
    throw new AppError("CONFLICT", "Parts can only be quoted while the job is open.", 409);
  }

  const part = await prisma.bookingPart.create({
    data: {
      bookingId: booking.id,
      requestedByUserId: input.workerUserId,
      name: input.name,
      amountPaisa: input.amountPaisa,
    },
    select: { id: true, name: true, amountPaisa: true, status: true, createdAt: true },
  });

  await notifyUser({
    userId: booking.customerId,
    type: "part_requested",
    title: "Part quote needs your approval",
    body: `${part.name} — Rs ${part.amountPaisa / 100}. Approve or decline before the pro buys it.`,
    href: `/bookings/${booking.id}`,
    bookingId: booking.id,
  });

  return { ...part, createdAt: part.createdAt.toISOString() };
}

export async function decidePart(input: {
  customerUserId: string;
  bookingId: string;
  partId: string;
  action: "approve" | "decline";
}): Promise<PartView> {
  const prisma = getPrisma();
  const part = await prisma.bookingPart.findFirst({
    where: {
      id: input.partId,
      bookingId: input.bookingId,
      booking: { customerId: input.customerUserId },
    },
    select: {
      id: true,
      name: true,
      amountPaisa: true,
      status: true,
      createdAt: true,
      booking: {
        select: {
          status: true,
          worker: { select: { userId: true } },
        },
      },
    },
  });
  if (!part) throw new AppError("NOT_FOUND", "That part request does not exist.", 404);
  if (part.status !== "REQUESTED") {
    throw new AppError("CONFLICT", "That part was already decided.", 409);
  }
  if (!OPEN_STATUSES.includes(part.booking.status)) {
    throw new AppError("CONFLICT", "This job is closed.", 409);
  }

  const status = input.action === "approve" ? "APPROVED" : "DECLINED";
  const updated = await prisma.bookingPart.update({
    where: { id: part.id },
    data: { status, decidedAt: new Date() },
    select: { id: true, name: true, amountPaisa: true, status: true, createdAt: true },
  });

  const workerUserId = part.booking.worker?.userId;
  if (workerUserId) {
    await notifyUser({
      userId: workerUserId,
      type: "part_decided",
      title: status === "APPROVED" ? "Part approved" : "Part declined",
      body: `${part.name} — Rs ${part.amountPaisa / 100} was ${status.toLowerCase()} by the customer.`,
      href: "/worker/jobs",
      bookingId: input.bookingId,
    });
  }

  return { ...updated, createdAt: updated.createdAt.toISOString() };
}
