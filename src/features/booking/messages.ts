import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { limiter } from "@/lib/rate-limit";
import { createLogger } from "@/lib/logger";
import { notifyUser } from "@/features/notifications/notifications";
import { ACTIVE_STATUSES } from "./state";

const logger = createLogger();

export type BookingMessageView = {
  id: string;
  body: string;
  mine: boolean;
  senderName: string;
  createdAt: string;
};

type Viewer = { userId: string; roles: readonly string[] };

function isOffice(roles: readonly string[]): boolean {
  return roles.some((role) => ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"].includes(role));
}

async function authorize(bookingId: string, viewer: Viewer) {
  const prisma = getPrisma();
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      bookingNo: true,
      customerId: true,
      status: true,
      worker: { select: { id: true, displayName: true, user: { select: { id: true } } } },
      customer: { select: { id: true, name: true } },
      service: { select: { name: true } },
    },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

  const workerUserId = booking.worker?.user.id ?? null;
  const allowed =
    booking.customerId === viewer.userId || workerUserId === viewer.userId || isOffice(viewer.roles);
  if (!allowed) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
  return { booking, workerUserId };
}

/** Newest last. Names only, no phone numbers. */
export async function listMessages(bookingId: string, viewer: Viewer): Promise<BookingMessageView[]> {
  const { booking } = await authorize(bookingId, viewer);
  const names = new Map<string, string>();
  names.set(booking.customerId, booking.customer.name || "Customer");
  if (booking.worker) names.set(booking.worker.user.id, booking.worker.displayName);

  // Latest 100, then flipped back to chronological for display.
  const rows = (
    await getPrisma().bookingMessage.findMany({
      where: { bookingId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, body: true, senderId: true, createdAt: true, sender: { select: { name: true } } },
    })
  ).reverse();

  const staffIds = rows.map((row) => row.senderId).filter((id) => !names.has(id));
  if (staffIds.length > 0) {
    const staff = await getPrisma().user.findMany({
      where: { id: { in: [...new Set(staffIds)] } },
      select: { id: true, name: true },
    });
    for (const row of staff) names.set(row.id, row.name ? `${row.name} (office)` : "Office");
  }

  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    mine: row.senderId === viewer.userId,
    senderName: names.get(row.senderId) ?? row.sender.name ?? "Office",
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function postMessage(input: {
  bookingId: string;
  viewer: Viewer;
  body: string;
}): Promise<{ id: string }> {
  const text = input.body.trim().replace(/\s+/g, " ");
  if (text.length < 1 || text.length > 500) {
    throw new AppError("VALIDATION", "Keep messages between 1 and 500 characters.", 422, {
      body: ["Keep messages between 1 and 500 characters."],
    });
  }

  const limited = limiter.check(`chat:${input.viewer.userId}`, 30, 60 * 60_000);
  if (!limited.allowed) {
    throw new AppError("RATE_LIMITED", "Too many messages. Try again later.", 429);
  }

  const { booking, workerUserId } = await authorize(input.bookingId, input.viewer);
  // Posting is limited to live or disputed jobs; reads stay open always.
  if (!ACTIVE_STATUSES.includes(booking.status) && booking.status !== "DISPUTED") {
    throw new AppError("CONFLICT", "Messages are closed for this booking.", 409);
  }
  const prisma = getPrisma();

  const message = await prisma.bookingMessage.create({
    data: { bookingId: booking.id, senderId: input.viewer.userId, body: text },
    select: { id: true },
  });

  const recipients = new Set<string>();
  if (booking.customerId !== input.viewer.userId) recipients.add(booking.customerId);
  if (workerUserId && workerUserId !== input.viewer.userId) recipients.add(workerUserId);

  for (const userId of recipients) {
    // Link target follows the recipient's relationship to this booking, not
    // any global role they may also hold.
    const href = userId === workerUserId ? "/worker/jobs" : `/bookings/${booking.id}`;
    try {
      await notifyUser({
        userId,
        type: "booking_message",
        title: `New message about ${booking.bookingNo}`,
        body: text.length > 120 ? `${text.slice(0, 120)}…` : text,
        href,
        bookingId: booking.id,
      });
    } catch (error) {
      // The message is already stored; a failed ping must not 500 the post
      // (a retry would duplicate the message).
      logger.warn("message.notify_failed", { bookingId: booking.id, error });
    }
  }

  return { id: message.id };
}
