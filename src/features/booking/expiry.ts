import "server-only";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { notifyUser } from "@/features/notifications/notifications";
import { returnRedeemedPoints } from "@/features/rewards/rewards";
import { cancelReminders } from "./reminders";
import { cancelSlaAlarm } from "./sla";
import { shouldExpireBooking } from "./expiry-rules";
import { offerNext } from "./dispatch";

const logger = createLogger();

/**
 * Cron: advance bookings whose offer timed out. Without this a timed-out
 * offer only advances when someone happens to open the queue.
 */
export async function sweepDispatchOffers(now = new Date()): Promise<{ advanced: number }> {
  const rows = await getPrisma().booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      offers: { some: { status: "OFFERED", expiresAt: { lte: now } } },
      slotStart: { gt: now },
    },
    select: { id: true },
    take: 50,
  });

  let advanced = 0;
  for (const row of rows) {
    try {
      await offerNext(row.id);
      advanced += 1;
    } catch (error) {
      logger.warn("dispatch.sweep_failed", { bookingId: row.id, error });
    }
  }
  return { advanced };
}

/**
 * Cron: close unassigned bookings whose slot is within two hours. The row is
 * locked and re-checked so a pro accepting at the same moment wins.
 */
export async function expireStaleBookings(now = new Date()): Promise<{ expired: number }> {
  const prisma = getPrisma();
  const candidates = await prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      slotStart: { lte: new Date(now.getTime() + 120 * 60_000) },
      OR: [
        { paymentMethod: "CASH" },
        { paymentStatus: { notIn: ["PAID", "PARTIALLY_REFUNDED"] } },
      ],
    },
    select: {
      id: true,
      customerId: true,
      customer: { select: { phone: true } },
      status: true,
      slotStart: true,
      seriesId: true,
      paymentMethod: true,
      paymentStatus: true,
    },
    take: 100,
  });

  let expired = 0;
  for (const candidate of candidates) {
    if (!shouldExpireBooking(candidate, now)) continue;

    try {
      const closed = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM bookings WHERE id = ${candidate.id} FOR UPDATE
        `;
        if (!locked[0]) return false;
        const fresh = await tx.booking.findUnique({
          where: { id: candidate.id },
          select: {
            status: true,
            slotStart: true,
            paymentMethod: true,
            paymentStatus: true,
            customerId: true,
          },
        });
        if (!fresh || !shouldExpireBooking(fresh, now)) return false;

        await tx.booking.update({
          where: { id: candidate.id },
          data: { status: "EXPIRED", cancelReason: "No pro found before the slot" },
        });
        if (candidate.seriesId) {
          await tx.bookingSeries.update({
            where: { id: candidate.seriesId },
            data: { status: "CANCELLED" },
          });
        }
        await tx.bookingOffer.updateMany({
          where: { bookingId: candidate.id, status: "OFFERED" },
          data: { status: "EXPIRED", respondedAt: now },
        });
        await tx.bookingEvent.create({
          data: {
            bookingId: candidate.id,
            type: "EXPIRED",
            note: "No pro found before the slot",
          },
        });
        await returnRedeemedPoints(tx, {
          userId: fresh.customerId,
          bookingId: candidate.id,
        });
        await tx.couponRedemption.deleteMany({ where: { bookingId: candidate.id } });
        return true;
      });
      if (!closed) continue;

      expired += 1;
      await cancelReminders(candidate.id);
      await cancelSlaAlarm(candidate.id);
      await notifyUser({
        userId: candidate.customerId,
        type: "booking_expired",
        title: "We could not find a pro",
        body: "No verified pro was free for your slot, so the booking is closed. Nothing was charged. Please pick a new time.",
        href: `/bookings/${candidate.id}`,
        bookingId: candidate.id,
        sms: {
          phone: candidate.customer.phone,
          body: "Sajilo DMK: no pro was free for your slot, so the booking is closed. Nothing was charged. Please book a new time.",
        },
      });
    } catch (error) {
      logger.warn("booking.expire_failed", { bookingId: candidate.id, error });
    }
  }

  return { expired };
}
