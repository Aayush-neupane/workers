import "server-only";
import { formatSlotRange } from "@/lib/time";
import { createLogger } from "@/lib/logger";
import { getSmsDriver } from "@/lib/sms";

const logger = createLogger();

/**
 * Direct SMS on status changes for M3. M6 replaces this with the durable
 * outbox and retries; failures here must never break a booking.
 */
async function send(to: string, body: string, event: string): Promise<void> {
  try {
    await getSmsDriver().send({ to, body });
  } catch (error) {
    logger.error("booking.sms_failed", { event, error });
  }
}

export async function smsBookingRequested(input: {
  phone: string;
  bookingNo: string;
  serviceName: string;
  slotStart: Date;
  slotEnd: Date;
  code: string;
}): Promise<void> {
  await send(
    input.phone,
    `Sajilo Damak: ${input.bookingNo} for ${input.serviceName} on ${formatSlotRange(input.slotStart, input.slotEnd)}. Finding your pro. Your completion code is ${input.code}. Share it only after the work is done.`,
    "booking_requested",
  );
}

export async function smsWorkerAssigned(input: {
  phone: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await send(
    input.phone,
    `Sajilo Damak: ${input.bookingNo} is confirmed. ${input.workerName} is your pro. You will get an SMS when they are on the way.`,
    "worker_assigned",
  );
}

export async function smsEnRoute(input: {
  phone: string;
  bookingNo: string;
  workerName: string;
}): Promise<void> {
  await send(
    input.phone,
    `Sajilo Damak: ${input.workerName} is on the way for ${input.bookingNo}.`,
    "en_route",
  );
}

export async function smsCompleted(input: { phone: string; bookingNo: string }): Promise<void> {
  await send(
    input.phone,
    `Sajilo Damak: ${input.bookingNo} is complete. Thank you. Pay the pro in cash and keep the receipt in your bookings.`,
    "completed",
  );
}

export async function smsEscalated(input: { phone: string; bookingNo: string }): Promise<void> {
  await send(
    input.phone,
    `Sajilo Damak: we are still finding a pro for ${input.bookingNo}. Our team is on it and will call you if it takes longer.`,
    "escalated",
  );
}
