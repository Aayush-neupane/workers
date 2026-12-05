/** Reminders too close to now are skipped; the confirmation SMS already went out. */
export const REMINDER_MIN_LEAD_MS = 15 * 60_000;

export const REMINDER_KINDS = [
  { kind: "24h", hours: 24 },
  { kind: "2h", hours: 2 },
] as const;

/** Send time for a reminder, or null when the slot is too close. */
export function reminderSendAt(slotStart: Date, hoursBefore: number, now = Date.now()): Date | null {
  const at = slotStart.getTime() - hoursBefore * 3_600_000;
  return at > now + REMINDER_MIN_LEAD_MS ? new Date(at) : null;
}

/** The slot is part of the key, so a rescheduled booking can send new reminders. */
export function reminderDedupeKey(bookingId: string, kind: string, slotStart: Date): string {
  return `reminder:${bookingId}:${kind}:${slotStart.toISOString()}:sms`;
}
