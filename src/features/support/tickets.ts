import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";

/** A customer opens a support thread, optionally against their own booking. */
export async function createSupportTicket(input: {
  customerId: string;
  subject: string;
  message: string;
  bookingId?: string;
}): Promise<{ id: string }> {
  if (input.bookingId) {
    const booking = await getPrisma().booking.findFirst({
      where: { id: input.bookingId, customerId: input.customerId },
      select: { id: true },
    });
    if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
  }

  const ticket = await getPrisma().supportTicket.create({
    data: {
      customerId: input.customerId,
      bookingId: input.bookingId ?? null,
      subject: input.subject,
      messages: { create: { authorUserId: input.customerId, body: input.message } },
    },
    select: { id: true },
  });

  return { id: ticket.id };
}
