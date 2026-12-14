import "server-only";
import { brand } from "@/config/brand";
import { enqueueOutbox } from "@/features/notifications/outbox";
import { preferredMessageChannel } from "@/lib/whatsapp";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { formatSlotRange } from "@/lib/time";
import { REMINDER_KINDS, reminderDedupeKey, reminderSendAt } from "./reminder-rules";

const logger = createLogger();

/**
 * Schedules 24h + 2h SMS reminders for a confirmed job. Best-effort: failures
 * are logged and never break the booking flow. Runs outside the booking txn.
 */
export async function scheduleReminders(input: {
  bookingId: string;
  bookingNo: string;
  serviceName: string;
  phone: string;
  slotStart: Date;
  slotEnd: Date;
}): Promise<void> {
  const when = formatSlotRange(input.slotStart, input.slotEnd);
  for (const { kind, hours } of REMINDER_KINDS) {
    try {
      const sendAfter = reminderSendAt(input.slotStart, hours);
      if (!sendAfter) continue;
      const body =
        kind === "24h"
          ? `Sajilo DMK: reminder — ${input.serviceName} (${input.bookingNo}) is booked for ${when}. Call ${brand.supportPhone} to change it.`
          : `Sajilo DMK: your pro is coming soon for ${input.bookingNo} (${when}). Please be available.`;
      await enqueueOutbox({
        channel: preferredMessageChannel(),
        recipient: input.phone,
        body,
        type: `reminder_${kind}`,
        dedupeKey: reminderDedupeKey(input.bookingId, kind, input.slotStart),
        sendAfter,
      });
    } catch (error) {
      logger.warn("reminder.schedule_failed", { bookingId: input.bookingId, kind, error });
    }
  }
}

/** Drops unsent reminders; sent ones are history. Runs on cancel and completion. */
export async function cancelReminders(bookingId: string): Promise<void> {
  try {
    await getPrisma().outbox.deleteMany({
      where: { status: "PENDING", dedupeKey: { startsWith: `reminder:${bookingId}:` } },
    });
  } catch (error) {
    logger.warn("reminder.cancel_failed", { bookingId, error });
  }
}
