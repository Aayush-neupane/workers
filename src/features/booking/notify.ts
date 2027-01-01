import "server-only";
import { brand } from "@/config/brand";
import { formatSlotRange } from "@/lib/time";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { notifyUser } from "@/features/notifications/notifications";
import { attemptOutbox, enqueueOutbox } from "@/features/notifications/outbox";

const logger = createLogger();

/**
 * Booking events fan out to the inbox, push and the durable SMS outbox.
 * Notification failures never break the booking transaction.
 */
export async function smsBookingRequested(input: {
  userId: string;
  phone: string;
  bookingId: string;
  bookingNo: string;
  serviceName: string;
  slotStart: Date;
  slotEnd: Date;
}): Promise<void> {
  await notifyUser({
    userId: input.userId,
    type: "booking_requested",
    title: "Booking received",
    body: `We are finding a pro for ${input.bookingNo} on ${formatSlotRange(input.slotStart, input.slotEnd)}.`,
    href: `/bookings/${input.bookingId}`,
    bookingId: input.bookingId,
    sms: {
      phone: input.phone,
      body: `Sajilo DMK: ${input.bookingNo} for ${input.serviceName} on ${formatSlotRange(input.slotStart, input.slotEnd)}. Finding your pro. Your completion code is in the app.`,
    },
  });
}

export async function smsWorkerAssigned(input: {
  userId: string;
  phone: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await notifyUser({
    userId: input.userId,
    type: "worker_assigned",
    title: "Pro confirmed",
    body: `${input.workerName} will handle ${input.bookingNo}.`,
    href: `/bookings/${input.bookingId}`,
    bookingId: input.bookingId,
    sms: {
      phone: input.phone,
      body: `Sajilo DMK: ${input.bookingNo} is confirmed. ${input.workerName} is your pro. You will get an SMS when they are on the way.`,
    },
  });
}

export async function smsEnRoute(input: {
  userId: string;
  phone: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await notifyUser({
    userId: input.userId,
    type: "en_route",
    title: "Your pro is on the way",
    body: `${input.workerName} is heading to ${input.bookingNo}.`,
    href: `/bookings/${input.bookingId}`,
    bookingId: input.bookingId,
    sms: {
      phone: input.phone,
      body: `Sajilo DMK: ${input.workerName} is on the way for ${input.bookingNo}.`,
    },
  });
}

export async function smsCompleted(input: {
  userId: string;
  phone: string;
  bookingId: string;
  bookingNo: string;
  paymentMethod?: string;
  paymentStatus?: string;
}): Promise<void> {
  const paidOnline = input.paymentMethod !== "CASH" && input.paymentStatus === "PAID";
  await notifyUser({
    userId: input.userId,
    type: "completed",
    title: "Job complete",
    body: `${input.bookingNo} is complete. Your receipt is saved in your bookings.`,
    href: `/bookings/${input.bookingId}`,
    bookingId: input.bookingId,
    sms: {
      phone: input.phone,
      body: paidOnline
        ? `Sajilo DMK: ${input.bookingNo} is complete. The online payment is confirmed. Keep the receipt in your bookings.`
        : `Sajilo DMK: ${input.bookingNo} is complete. Thank you. Pay the pro in cash and keep the receipt in your bookings.`,
    },
    email: true,
  });
}

/** The office assigned this pro. Pros learn about jobs here, never by choosing them. */
export async function notifyProAssigned(input: {
  workerUserId: string;
  workerPhone: string;
  bookingId: string;
  bookingNo: string;
  serviceName: string;
  slotStart: Date;
  slotEnd: Date;
}): Promise<void> {
  const when = formatSlotRange(input.slotStart, input.slotEnd);
  await notifyUser({
    userId: input.workerUserId,
    type: "job_assigned",
    title: "Job assigned to you",
    body: `${input.bookingNo} ${input.serviceName} on ${when}. The address is in your jobs.`,
    href: "/worker/jobs",
    bookingId: input.bookingId,
    sms: {
      phone: input.workerPhone,
      body: `Sajilo DMK: job ${input.bookingNo} (${input.serviceName}) is assigned to you on ${when}. Details are in your jobs. Call the office if you cannot make it.`,
    },
  });
}

/** The office moved this job to another pro. */
export async function notifyProUnassigned(input: {
  workerUserId: string;
  bookingId: string;
  bookingNo: string;
}): Promise<void> {
  await notifyUser({
    userId: input.workerUserId,
    type: "job_reassigned",
    title: "Job moved",
    body: `${input.bookingNo} has been moved to another pro by the office. Call the office if you have questions.`,
    href: "/worker/jobs",
    bookingId: input.bookingId,
  });
}

export async function smsEscalated(input: {
  userId: string;
  phone: string;
  bookingId: string;
  bookingNo: string;
}): Promise<void> {
  await notifyUser({
    userId: input.userId,
    type: "escalated",
    title: "Still finding your pro",
    body: `Our team is working on ${input.bookingNo}.`,
    href: `/bookings/${input.bookingId}`,
    bookingId: input.bookingId,
    sms: {
      phone: input.phone,
      body: `Sajilo DMK: we are still finding a pro for ${input.bookingNo}. Our team is on it and will call you if it takes longer.`,
    },
  });
}

/**
 * The office path for anything a pro never picked up (or got stuck): every
 * admin gets an inbox note and the support phone gets one SMS via the outbox.
 * Best-effort; dispatch and sweeps must never fail because the office ping did.
 */
export async function notifyOffice(input: {
  bookingId: string;
  bookingNo: string;
  title: string;
  body: string;
}): Promise<void> {
  const prisma = getPrisma();
  // Office SMS first, on its own: an admin inbox failure must not lose the page.
  try {
    const prefix = `office_dispatch:${input.bookingId}:${input.title}`;
    const prior = await prisma.outbox.count({ where: { dedupeKey: { startsWith: `${prefix}:` } } });
    const id = await enqueueOutbox({
      channel: "SMS",
      recipient: brand.supportPhone,
      body: `Sajilo DMK office: ${input.bookingNo}: ${input.body}`,
      type: "office_dispatch",
      // Incident sequence in the key: a repeat incident re-pages instead of
      // deduping against the first one.
      dedupeKey: `${prefix}:${prior}`,
    });
    await attemptOutbox(id);
  } catch (error) {
    logger.warn("notify.office_sms_failed", { bookingId: input.bookingId, error });
  }
  try {
    const admins = await prisma.user.findMany({
      where: { isActive: true, roles: { some: { role: { in: ["ADMIN", "SUPERADMIN"] } } } },
      select: { id: true },
    });
    const results = await Promise.allSettled(
      admins.map((admin) =>
        notifyUser({
          userId: admin.id,
          type: "office_dispatch",
          title: input.title,
          body: `${input.body} (${input.bookingNo})`,
          href: `/admin/bookings/${input.bookingId}`,
          bookingId: input.bookingId,
        }),
      ),
    );
    for (const result of results) {
      if (result.status === "rejected") {
        logger.warn("notify.office_admin_failed", { bookingId: input.bookingId, error: result.reason });
      }
    }
  } catch (error) {
    logger.warn("notify.office_failed", { bookingId: input.bookingId, error });
  }
}
