import "server-only";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { notifyUser } from "@/features/notifications/notifications";
import { returnRedeemedPoints, reverseEarnBonus } from "@/features/rewards/rewards";
import { cancelReminders } from "./reminders";
import { cancelSlaAlarm } from "./sla";
import { EXPIRY_WINDOW_MINUTES, shouldExpireBooking } from "./expiry-rules";
import { offerNext } from "./dispatch";
import { notifyOffice, smsEscalated } from "./notify";

const logger = createLogger();

/** Paid-online bookings stuck without a pro this long need the office now. */
export const STUCK_PAID_ONLINE_MINUTES = 30;
/** A job past its slot by this long with no progress is stuck. */
export const STUCK_JOB_MINUTES = 120;

const STUCK_JOB_STATUSES = [
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  "AWAITING_CONFIRMATION",
] as const;

/**
 * Cron: advance bookings whose offer timed out. Without this a timed-out
 * offer only advances when someone happens to open the queue. Each advance
 * goes through `offerNext`, which locks the booking row (FOR UPDATE) and
 * re-checks state — a pro accepting at the same moment always wins.
 */
/** An unassigned booking with no offer at all for this long is orphaned. */
export const ORPHAN_OFFER_MINUTES = 15;

export async function sweepDispatchOffers(now = new Date()): Promise<{ advanced: number }> {
  const prisma = getPrisma();
  const rows = await prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      offers: { some: { status: "OFFERED", expiresAt: { lte: now } } },
      slotStart: { gt: now },
    },
    select: { id: true },
    orderBy: [{ slotStart: "asc" }, { createdAt: "asc" }],
    take: 50,
  });
  // Orphans: waiting bookings that never got a first offer (e.g. dispatch
  // crashed at creation) also advance through offerNext.
  const orphans = await prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      offers: { none: {} },
      createdAt: { lte: new Date(now.getTime() - ORPHAN_OFFER_MINUTES * 60_000) },
      slotStart: { gt: now },
    },
    select: { id: true },
    orderBy: [{ slotStart: "asc" }, { createdAt: "asc" }],
    take: 50,
  });

  let advanced = 0;
  for (const row of [...rows, ...orphans]) {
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
 * locked with FOR UPDATE and re-checked, so a pro accepting at the same
 * moment wins. A single expiry touches only that instance: ending a whole
 * weekly repeat is an explicit separate intent through cancelSeries.
 */
export async function expireStaleBookings(now = new Date()): Promise<{ expired: number }> {
  const prisma = getPrisma();
  const candidates = await prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      slotStart: { lte: new Date(now.getTime() + EXPIRY_WINDOW_MINUTES * 60_000) },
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
      paymentMethod: true,
      paymentStatus: true,
    },
    orderBy: [{ slotStart: "asc" }, { createdAt: "asc" }],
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
          data: {
            status: "EXPIRED",
            cancelReason: "No pro found before the slot",
            completionCodeHash: null,
            completionCodeEnc: null,
          },
        });
        await tx.rescheduleRequest.updateMany({
          where: { bookingId: candidate.id, status: "PENDING" },
          data: { status: "CANCELLED", resolvedAt: now },
        });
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
        await reverseEarnBonus(tx, {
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

/**
 * Cron (read-path fallback in the bookings list route): a paid-online booking
 * is never auto-expired — the money must be refunded by hand — but one stuck
 * in AWAITING_WORKER past the window still needs the office and the customer
 * told. Locks the row (FOR UPDATE) and re-checks before writing.
 */
export async function escalateStuckPaidOnline(now = new Date()): Promise<{ escalated: number }> {
  const prisma = getPrisma();
  const candidates = await prisma.booking.findMany({
    where: {
      status: "AWAITING_WORKER",
      paymentMethod: { not: "CASH" },
      paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED"] },
      // Stuck by age, or past its slot entirely (refund task, never silent).
      OR: [
        { createdAt: { lte: new Date(now.getTime() - STUCK_PAID_ONLINE_MINUTES * 60_000) } },
        { slotStart: { lte: now } },
      ],
    },
    orderBy: [{ slotStart: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      bookingNo: true,
      ward: true,
      customer: { select: { id: true, phone: true } },
    },
    take: 50,
  });

  let escalated = 0;
  for (const candidate of candidates) {
    try {
      const first = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string; status: string }[]>`
          SELECT id, status FROM bookings WHERE id = ${candidate.id} FOR UPDATE
        `;
        if (!locked[0] || locked[0].status !== "AWAITING_WORKER") return false;
        const last = await tx.bookingEvent.findFirst({
          where: { bookingId: candidate.id, type: "ESCALATED" },
          orderBy: { createdAt: "desc" },
          select: { createdAt: true },
        });
        // Re-alert at most once a day instead of "first escalation only".
        if (last && now.getTime() - last.createdAt.getTime() <= 24 * 60 * 60_000) return false;
        await tx.bookingEvent.create({
          data: {
            bookingId: candidate.id,
            type: "ESCALATED",
            note: "Paid-online booking stuck without a pro — office must assign or refund",
          },
        });
        return true;
      });
      if (!first) continue;
      escalated += 1;
      await smsEscalated({
        userId: candidate.customer.id,
        phone: candidate.customer.phone,
        bookingId: candidate.id,
        bookingNo: candidate.bookingNo,
      });
      await notifyOffice({
        bookingId: candidate.id,
        bookingNo: candidate.bookingNo,
        title: "Paid booking needs the office",
        body: `Paid online and still unassigned after ${STUCK_PAID_ONLINE_MINUTES}min (Ward ${candidate.ward}). Assign a pro or refund.`,
      });
    } catch (error) {
      logger.warn("booking.escalate_paid_failed", { bookingId: candidate.id, error });
    }
  }
  return { escalated };
}

/**
 * Cron (read-path fallback in the bookings list route): CONFIRMED, EN_ROUTE,
 * IN_PROGRESS and AWAITING_CONFIRMATION jobs past slot end +2h are stuck —
 * mark them escalated, tell the office and the customer. The office then marks
 * IN_PROGRESS jobs NO_SHOW by hand. Locks each row (FOR UPDATE) and
 * re-checks before writing so a worker finishing at the same moment wins.
 */
export async function sweepStuckJobs(now = new Date()): Promise<{ escalated: number }> {
  const prisma = getPrisma();
  const candidates = await prisma.booking.findMany({
    where: {
      status: { in: [...STUCK_JOB_STATUSES] },
      slotEnd: { lte: new Date(now.getTime() - STUCK_JOB_MINUTES * 60_000) },
    },
    orderBy: [{ slotEnd: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      bookingNo: true,
      ward: true,
      status: true,
      customer: { select: { id: true, phone: true } },
    },
    take: 50,
  });

  let escalated = 0;
  for (const candidate of candidates) {
    try {
      let lockedStatus: string = candidate.status;
      const first = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string; status: string }[]>`
          SELECT id, status FROM bookings WHERE id = ${candidate.id} FOR UPDATE
        `;
        if (!locked[0]) return false;
        lockedStatus = locked[0].status;
        if (!(STUCK_JOB_STATUSES as readonly string[]).includes(locked[0].status)) return false;
        const last = await tx.bookingEvent.findFirst({
          where: { bookingId: candidate.id, type: "ESCALATED" },
          orderBy: { createdAt: "desc" },
          select: { createdAt: true },
        });
        if (last && now.getTime() - last.createdAt.getTime() <= 24 * 60 * 60_000) return false;
        await tx.bookingEvent.create({
          data: {
            bookingId: candidate.id,
            type: "ESCALATED",
            note: `Job stuck in ${locked[0].status} past the slot — office to follow up`,
          },
        });
        return true;
      });
      if (!first) continue;
      escalated += 1;
      await notifyUser({
        userId: candidate.customer.id,
        type: "escalated",
        title: "Checking on your job",
        body: `Your job ${candidate.bookingNo} ran past its slot. Our team is following up.`,
        href: `/bookings/${candidate.id}`,
        bookingId: candidate.id,
        sms: {
          phone: candidate.customer.phone,
          body: `Sajilo DMK: your job ${candidate.bookingNo} ran past its slot. Our team is following up.`,
        },
      });
      await notifyOffice({
        bookingId: candidate.id,
        bookingNo: candidate.bookingNo,
        title: "Stuck job needs the office",
        body: `Stuck in ${lockedStatus} past the slot (Ward ${candidate.ward}). Follow up with the pro.`,
      });
    } catch (error) {
      logger.warn("booking.sweep_stuck_failed", { bookingId: candidate.id, error });
    }
  }
  return { escalated };
}
