/** Reminders too close to now are skipped; the confirmation SMS already went out. */
export const REMINDER_MIN_LEAD_MS = 15 * 60_000;

export const REMINDER_KINDS = [
  { kind: "24h", hours: 24 },
  { kind: "2h", hours: 2 },
] as const;

/**
 * Send time for a reminder, or null when the slot is too close.
 * Behaviour: when the scheduled send time has already slipped inside the
 * lead window but the slot itself is still more than the lead away, send
 * immediately (max(slot-hours, now)) so a short-lead booking still gets its
 * 2h reminder instead of never reaching it.
 */
export function reminderSendAt(slotStart: Date, hoursBefore: number, now = Date.now()): Date | null {
  const slotMs = slotStart.getTime();
  if (slotMs - now <= REMINDER_MIN_LEAD_MS) return null;
  const at = slotMs - hoursBefore * 3_600_000;
  return new Date(Math.max(at, now));
}

/** The slot is part of the key, so a rescheduled booking can send new reminders. */
export function reminderDedupeKey(bookingId: string, kind: string, slotStart: Date): string {
  return `reminder:${bookingId}:${kind}:${slotStart.toISOString()}:sms`;
}
