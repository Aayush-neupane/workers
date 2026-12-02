import "server-only";
import { formatSlotRange } from "@/lib/time";
import { notifyUser } from "@/features/notifications/notifications";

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
  code: string;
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
      body: `Sajilo Damak: ${input.bookingNo} for ${input.serviceName} on ${formatSlotRange(input.slotStart, input.slotEnd)}. Finding your pro. Your completion code is ${input.code}. Share it only after the work is done.`,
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
      body: `Sajilo Damak: ${input.bookingNo} is confirmed. ${input.workerName} is your pro. You will get an SMS when they are on the way.`,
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
      body: `Sajilo Damak: ${input.workerName} is on the way for ${input.bookingNo}.`,
    },
  });
}

export async function smsCompleted(input: {
  userId: string;
  phone: string;
  bookingId: string;
  bookingNo: string;
  paymentMethod?: string;
}): Promise<void> {
  const paidOnline = input.paymentMethod && input.paymentMethod !== "CASH";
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
        ? `Sajilo Damak: ${input.bookingNo} is complete. The online payment is confirmed. Keep the receipt in your bookings.`
        : `Sajilo Damak: ${input.bookingNo} is complete. Thank you. Pay the pro in cash and keep the receipt in your bookings.`,
    },
    email: true,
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
      body: `Sajilo Damak: we are still finding a pro for ${input.bookingNo}. Our team is on it and will call you if it takes longer.`,
    },
  });
}
