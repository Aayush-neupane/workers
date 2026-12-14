import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { signedReadUrl } from "@/lib/storage";
import { notifyUser } from "@/features/notifications/notifications";
import { isSupportAttachmentKeyFor } from "./rules";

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

export type CustomerTicketSummary = {
  id: string;
  subject: string;
  status: "OPEN" | "RESOLVED";
  messageCount: number;
  bookingNo: string | null;
  updatedAt: string;
};

export async function listCustomerTickets(userId: string): Promise<CustomerTicketSummary[]> {
  const rows = await getPrisma().supportTicket.findMany({
    where: { customerId: userId },
    orderBy: { updatedAt: "desc" },
    take: 30,
    select: {
      id: true,
      subject: true,
      status: true,
      updatedAt: true,
      booking: { select: { bookingNo: true } },
      _count: { select: { messages: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    subject: row.subject,
    status: row.status,
    messageCount: row._count.messages,
    bookingNo: row.booking?.bookingNo ?? null,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export type CustomerTicket = {
  id: string;
  subject: string;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  bookingNo: string | null;
  messages: {
    id: string;
    body: string;
    authorName: string;
    fromOffice: boolean;
    createdAt: string;
    attachmentUrl: string | null;
  }[];
};

export async function getCustomerTicket(id: string, userId: string): Promise<CustomerTicket | null> {
  const row = await getPrisma().supportTicket.findFirst({
    where: { id, customerId: userId },
    select: {
      id: true,
      subject: true,
      status: true,
      createdAt: true,
      customerId: true,
      booking: { select: { bookingNo: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          body: true,
          createdAt: true,
          authorUserId: true,
          attachmentKey: true,
          author: { select: { name: true } },
        },
      },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    subject: row.subject,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    bookingNo: row.booking?.bookingNo ?? null,
    messages: row.messages.map((message) => ({
      id: message.id,
      body: message.body,
      authorName:
        message.authorUserId === row.customerId
          ? "You"
          : message.author.name || "Sajilo support",
      fromOffice: message.authorUserId !== row.customerId,
      createdAt: message.createdAt.toISOString(),
      attachmentUrl: message.attachmentKey ? signedReadUrl(message.attachmentKey) : null,
    })),
  };
}

/** A customer reply reopens a resolved ticket so the office sees it again. */
export async function replyAsCustomer(input: {
  ticketId: string;
  userId: string;
  body: string;
  attachmentKey?: string;
}): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    const ticket = await tx.supportTicket.findFirst({
      where: { id: input.ticketId, customerId: input.userId },
      select: { id: true, status: true },
    });
    if (!ticket) throw new AppError("NOT_FOUND", "That ticket does not exist.", 404);
    if (
      input.attachmentKey &&
      !isSupportAttachmentKeyFor(input.attachmentKey, input.userId, ticket.id)
    ) {
      throw new AppError("VALIDATION", "That attachment is not yours.", 422);
    }

    await tx.supportMessage.create({
      data: {
        ticketId: ticket.id,
        authorUserId: input.userId,
        body: input.body,
        attachmentKey: input.attachmentKey ?? null,
      },
    });
    await tx.supportTicket.update({
      where: { id: ticket.id },
      data:
        ticket.status === "RESOLVED"
          ? { status: "OPEN", resolvedAt: null }
          : { updatedAt: new Date() },
    });
  });

  await notifyOfficeOfCustomerReply({ ticketId: input.ticketId });
}

/**
 * Pings on-duty office accounts when the customer writes back. Exported so the
 * WhatsApp inbound path (unowned here) can reuse it after filing a message.
 */
export async function notifyOfficeOfCustomerReply(input: { ticketId: string }): Promise<void> {
  const prisma = getPrisma();
  const ticket = await prisma.supportTicket.findUnique({
    where: { id: input.ticketId },
    select: {
      id: true,
      subject: true,
      customer: { select: { name: true } },
    },
  });
  if (!ticket) return;
  const staff = await prisma.user.findMany({
    where: {
      isActive: true,
      roles: { some: { role: { in: ["SUPPORT", "ADMIN", "SUPERADMIN"] } } },
    },
    select: { id: true },
  });
  // Durable coalescing: one note per staff member per latest message —
  // the dedupe key is globally unique, so it carries the userId too.
  const latest = await prisma.supportMessage.findFirst({
    where: { ticketId: ticket.id },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!latest) return;
  await Promise.all(
    staff.map((member) =>
      notifyUser({
        userId: member.id,
        type: "support_reply",
        title: "Customer replied",
        body: `${ticket.customer.name || "A customer"} replied on “${ticket.subject}”.`,
        href: `/admin/support/${ticket.id}`,
        dedupeKey: `support_reply_staff:${member.id}:${ticket.id}:${latest.id}`,
      }),
    ),
  );
}
