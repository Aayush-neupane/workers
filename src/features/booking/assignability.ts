/**
 * Whether one verified pro is free for one slot. Pure so the office view and
 * the unit tests share one rule set. Dispatch enforces the same rules again
 * under row locks before it writes an assignment.
 */
import { nepalDateKey } from "../../lib/time.ts";
import { coversSlot, type AvailabilityRow } from "../worker/availability.ts";

export type AssignabilityReason = "outside-hours" | "booked" | "day-full";

export type AssignabilityBooking = { id: string; slotStart: Date; slotEnd: Date };

export type AssignabilityWorker = {
  dailyCap: number;
  availability: AvailabilityRow[];
  /** The pro's live bookings (blocking statuses) in or near the slot's day. */
  bookings: AssignabilityBooking[];
};

export type AssignabilitySlot = { id: string; slotStart: Date; slotEnd: Date };

export type Assignability = { available: boolean; reason: AssignabilityReason | null };

/** The booking being assigned never blocks itself, so a reassign can keep its own row. */
export function assignability(worker: AssignabilityWorker, slot: AssignabilitySlot): Assignability {
  if (!coversSlot(worker.availability, slot.slotStart, slot.slotEnd)) {
    return { available: false, reason: "outside-hours" };
  }

  const others = worker.bookings.filter((row) => row.id !== slot.id);
  const clash = others.some(
    (row) => row.slotStart < slot.slotEnd && row.slotEnd > slot.slotStart,
  );
  if (clash) return { available: false, reason: "booked" };

  const dayKey = nepalDateKey(slot.slotStart);
  const jobsToday = others.filter((row) => nepalDateKey(row.slotStart) === dayKey).length;
  if (jobsToday >= worker.dailyCap) return { available: false, reason: "day-full" };

  return { available: true, reason: null };
}
