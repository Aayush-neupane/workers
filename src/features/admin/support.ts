import "server-only";
import type { BookingStatus, SupportStatus } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { signedReadUrl } from "@/lib/storage";
import { notifyUser } from "@/features/notifications/notifications";
import { isSupportAttachmentKeyFor } from "@/features/support/rules";

export type SupportTicketListItem = {
  id: string;
  subject: string;
  status: SupportStatus;
  customerName: string;
  customerPhone: string;
  bookingNo: string | null;
  messages: number;
  updatedAt: string;
};

export async function listSupportTickets(status?: SupportStatus): Promise<SupportTicketListItem[]> {
  const rows = await getPrisma().supportTicket.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: 100,
    include: {
      customer: { select: { name: true, phone: true } },
      booking: { select: { bookingNo: true } },
      _count: { select: { messages: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    subject: row.subject,
    status: row.status,
    customerName: row.customer.name,
    customerPhone: row.customer.phone,
    bookingNo: row.booking?.bookingNo ?? null,
    messages: row._count.messages,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export type SupportTicketDetail = {
  id: string;
  subject: string;
  status: SupportStatus;
  createdAt: string;
  customer: { id: string; name: string; phone: string };
  booking: {
    id: string;
    bookingNo: string;
    status: BookingStatus;
    serviceName: string;
    workerName: string | null;
    slotStart: string;
    slotEnd: string;
    ward: number;
    addressText: string;
    estimatePaisa: number;
  } | null;
  messages: {
    id: string;
    body: string;
    authorName: string;
    authorId: string;
    createdAt: string;
    attachmentUrl: string | null;
  }[];
};

export async function getSupportTicket(ticketId: string): Promise<SupportTicketDetail | null> {
  const row = await getPrisma().supportTicket.findUnique({
    where: { id: ticketId },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
      booking: {
        select: {
          id: true,
          bookingNo: true,
          status: true,
          slotStart: true,
          slotEnd: true,
          ward: true,
          addressText: true,
          estimatePaisa: true,
          service: { select: { name: true } },
          worker: { select: { displayName: true } },
        },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { id: true, name: true } } },
      },
    },
  });
  if (!row) return null;

  return {
    id: row.id,
    subject: row.subject,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    customer: row.customer,
    booking: row.booking
      ? {
          id: row.booking.id,
          bookingNo: row.booking.bookingNo,
          status: row.booking.status,
          serviceName: row.booking.service.name,
          workerName: row.booking.worker?.displayName ?? null,
          slotStart: row.booking.slotStart.toISOString(),
          slotEnd: row.booking.slotEnd.toISOString(),
          ward: row.booking.ward,
          addressText: row.booking.addressText,
          estimatePaisa: row.booking.estimatePaisa,
        }
      : null,
    messages: row.messages.map((message) => ({
      id: message.id,
      body: message.body,
      authorName: message.author.name || "Support",
      authorId: message.author.id,
      createdAt: message.createdAt.toISOString(),
      attachmentUrl: message.attachmentKey ? signedReadUrl(message.attachmentKey) : null,
    })),
  };
}

/** Office reply. A reply to a resolved ticket reopens it. */
export async function replyToTicket(input: {
  ticketId: string;
  actorUserId: string;
  body: string;
  attachmentKey?: string;
}): Promise<void> {
  const result = await getPrisma().$transaction(async (tx) => {
    // Lock first so a concurrent resolve cannot flip the status mid-reply.
    const locked = await tx.$queryRaw<
      { id: string; status: SupportStatus; customerId: string; bookingId: string | null }[]
    >`
      SELECT id, status, "customerId", "bookingId" FROM support_tickets
      WHERE id = ${input.ticketId} FOR UPDATE
    `;
    const lockedRow = locked[0];
    if (!lockedRow) throw new AppError("NOT_FOUND", "That ticket does not exist.", 404);
    const customer = await tx.user.findUnique({
      where: { id: lockedRow.customerId },
      select: { phone: true },
    });
    const ticket = { ...lockedRow, customer: { phone: customer?.phone ?? "" } };
    if (
      input.attachmentKey &&
      !isSupportAttachmentKeyFor(input.attachmentKey, ticket.customerId, ticket.id)
    ) {
      throw new AppError("VALIDATION", "That attachment does not belong to this ticket.", 422);
    }

    await tx.supportMessage.create({
      data: {
        ticketId: ticket.id,
        authorUserId: input.actorUserId,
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
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "SUPPORT_REPLY",
      entityType: "support_ticket",
      entityId: ticket.id,
    });

    return ticket;
  });

  await notifyUser({
    userId: result.customerId,
    type: "support_reply",
    title: "Support replied",
    body: "The Sajilo DMK team replied to your ticket. Open Alerts to read it.",
    href: "/alerts",
    bookingId: result.bookingId,
    sms: {
      phone: result.customer.phone,
      body: "Sajilo DMK: our team replied to your support ticket. Open your alerts to read it.",
    },
    email: true,
  });
}

export async function resolveTicket(input: {
  ticketId: string;
  actorUserId: string;
  note: string;
}): Promise<{ alreadyResolved: boolean }> {
  return getPrisma().$transaction(async (tx) => {
    const ticket = await tx.supportTicket.findUnique({
      where: { id: input.ticketId },
      select: { id: true, status: true },
    });
    if (!ticket) throw new AppError("NOT_FOUND", "That ticket does not exist.", 404);

    // Only the winner of a resolve race writes the audit row.
    const updated = await tx.supportTicket.updateMany({
      where: { id: ticket.id, status: { not: "RESOLVED" } },
      data: { status: "RESOLVED", resolvedAt: new Date() },
    });
    if (updated.count !== 1) return { alreadyResolved: true };

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "SUPPORT_RESOLVE",
      entityType: "support_ticket",
      entityId: ticket.id,
      reason: input.note,
    });
    return { alreadyResolved: false };
  });
}
