import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertTransition } from "./state";

/** A completed job can be disputed within 30 days of completion. */
export const DISPUTE_WINDOW_MS = 30 * 24 * 60 * 60_000;

/**
 * A customer reports a problem with a completed job. Opens a support ticket
 * against the booking and flips it to DISPUTED in the same transaction, so
 * the office resolves it from either side: DISPUTED -> COMPLETED (upheld) or
 * DISPUTED -> CANCELLED (voided) with the existing booking actions.
 */
export async function reportProblem(input: {
  bookingId: string;
  userId: string;
  subject: string;
  message: string;
}): Promise<{ ticketId: string }> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: { id: true, customerId: true, status: true, completedAt: true },
    });
    if (!booking || booking.customerId !== input.userId) {
      throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    }
    if (booking.status !== "COMPLETED") {
      throw new AppError("CONFLICT", "Only completed jobs can be reported.", 409);
    }
    if (!booking.completedAt || Date.now() - booking.completedAt.getTime() > DISPUTE_WINDOW_MS) {
      throw new AppError("CONFLICT", "This job is outside the 30-day window to report a problem.", 409);
    }
    assertTransition(booking.status, "DISPUTED");

    const openTicket = await tx.supportTicket.findFirst({
      where: { bookingId: booking.id, status: "OPEN" },
      select: { id: true },
    });
    if (openTicket) {
      throw new AppError("CONFLICT", "A problem is already open for this booking.", 409);
    }

    const ticket = await tx.supportTicket.create({
      data: {
        customerId: input.userId,
        bookingId: booking.id,
        subject: input.subject,
        messages: { create: { authorUserId: input.userId, body: input.message } },
      },
      select: { id: true },
    });
    const flipped = await tx.booking.updateMany({
      where: { id: booking.id, status: "COMPLETED" },
      data: { status: "DISPUTED" },
    });
    if (flipped.count === 0) {
      throw new AppError("CONFLICT", "This job was already changed.", 409);
    }
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "DISPUTED",
        actorUserId: input.userId,
        note: input.subject,
      },
    });

    return { ticketId: ticket.id };
  });
}
