import { isOnSlotGrid, nepalDateKey, slotEndFor, slotsForDate } from "@/lib/time";

export type BookableSlot = { ok: true; end: Date } | { ok: false; message: string };

/**
 * One shared check so booking and reschedule agree on the slot grid.
 * `opts.horizonDays` extends the public 14-day horizon (weekly-series
 * minting) — only the "too far ahead" rejection is waived, every other
 * grid/lead/Sunday rule still applies.
 */
export function resolveBookableSlot(
  slotStart: Date,
  now: Date,
  opts?: { horizonDays?: number },
): BookableSlot {
  if (Number.isNaN(slotStart.getTime()) || !isOnSlotGrid(slotStart)) {
    return { ok: false, message: "Choose a two-hour slot." };
  }
  const window = slotsForDate(nepalDateKey(slotStart), now).find(
    (slot) => slot.start === slotStart.toISOString(),
  );
  if (!window) return { ok: false, message: "That slot is not open." };
  if (!window.available) {
    const withinExtendedHorizon =
      window.reason === "Too far ahead" &&
      opts?.horizonDays !== undefined &&
      slotStart.getTime() - now.getTime() <= opts.horizonDays * 86_400_000;
    if (!withinExtendedHorizon) {
      return { ok: false, message: window.reason ?? "That slot is not available." };
    }
  }
  return { ok: true, end: slotEndFor(slotStart) };
}
