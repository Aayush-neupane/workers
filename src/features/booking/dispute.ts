import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertTransition } from "./state";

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
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: { id: true, customerId: true, status: true },
    });
    if (!booking || booking.customerId !== input.userId) {
      throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
    }
    if (booking.status !== "COMPLETED") {
      throw new AppError("CONFLICT", "Only completed jobs can be reported.", 409);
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
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "DISPUTED" },
    });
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
