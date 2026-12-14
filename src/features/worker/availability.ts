/**
 * Weekly availability, stored as minutes from midnight in Nepal time.
 * Pure so the matching rules can be unit tested.
 */
import { nepalDateKey, nepalWeekday } from "../../lib/time.ts";

export type AvailabilityRow = {
  weekday: number;
  startMinute: number;
  endMinute: number;
};

/** Nepal local minutes from midnight for an instant. */
export function nepalMinutes(instant: Date): number {
  const shifted = new Date(instant.getTime() + (5 * 60 + 45) * 60_000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/** Absolute Nepal minutes (date offset + time of day, seconds included). */
function nepalAbsoluteMinutes(instant: Date): number {
  return (instant.getTime() + (5 * 60 + 45) * 60_000) / 60_000;
}

/** Fractional Nepal time-of-day minutes, so 18:00:30 falls outside an 18:00 edge. */
function nepalTimeOfDayMinutes(instant: Date): number {
  const absolute = nepalAbsoluteMinutes(instant);
  return absolute - Math.floor(absolute / (24 * 60)) * (24 * 60);
}

export function coversSlot(rows: AvailabilityRow[], start: Date, end: Date): boolean {
  if (rows.length === 0) return false;
  if (!(end.getTime() > start.getTime())) return false;
  // Availability is one row per Nepal weekday: never span midnight.
  if (nepalDateKey(start) !== nepalDateKey(end)) return false;

  const weekday = nepalWeekday(start);
  const startMinute = nepalTimeOfDayMinutes(start);
  const endMinute = nepalTimeOfDayMinutes(end);

  return rows.some(
    (row) =>
      row.weekday === weekday && row.startMinute <= startMinute && row.endMinute >= endMinute,
  );
}

export function isValidAvailabilityRow(row: AvailabilityRow): boolean {
  return (
    Number.isInteger(row.weekday) &&
    row.weekday >= 0 &&
    row.weekday <= 6 &&
    Number.isInteger(row.startMinute) &&
    Number.isInteger(row.endMinute) &&
    row.startMinute >= 0 &&
    row.endMinute <= 24 * 60 &&
    row.startMinute < row.endMinute
  );
}
