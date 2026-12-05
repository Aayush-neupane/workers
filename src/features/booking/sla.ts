import "server-only";
import { brand } from "@/config/brand";
import { enqueueOutbox } from "@/features/notifications/outbox";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { SLA_MINUTES } from "./sla-rules";

const logger = createLogger();

function dedupeKey(bookingId: string): string {
  return `sla:${bookingId}:office`;
}

/**
 * One office SMS if a booking still has no pro after the SLA window.
 * Best-effort; cancelled the moment a worker is assigned. In dev the SMS
 * driver only writes to the server log.
 */
export async function scheduleSlaAlarm(input: {
  bookingId: string;
  bookingNo: string;
  ward: number;
}): Promise<void> {
  try {
    await enqueueOutbox({
      channel: "SMS",
      recipient: brand.supportPhone,
      body: `Sajilo Damak office: ${input.bookingNo} (Ward ${input.ward}) has no pro after ${SLA_MINUTES / 60}h. Open dispatch.`,
      type: "sla_breach",
      dedupeKey: dedupeKey(input.bookingId),
      sendAfter: new Date(Date.now() + SLA_MINUTES * 60_000),
    });
  } catch (error) {
    logger.warn("sla.schedule_failed", { bookingId: input.bookingId, error });
  }
}

/** Drops the unsent alarm; sent ones are history. */
export async function cancelSlaAlarm(bookingId: string): Promise<void> {
  try {
    await getPrisma().outbox.deleteMany({
      where: { status: "PENDING", dedupeKey: dedupeKey(bookingId) },
    });
  } catch (error) {
    logger.warn("sla.cancel_failed", { bookingId, error });
  }
}
