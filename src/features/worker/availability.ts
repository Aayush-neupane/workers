/**
 * Weekly availability, stored as minutes from midnight in Nepal time.
 * Pure so the matching rules can be unit tested.
 */
import { nepalWeekday } from "../../lib/time.ts";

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

export function coversSlot(rows: AvailabilityRow[], start: Date, end: Date): boolean {
  if (rows.length === 0) return false;

  const weekday = nepalWeekday(start);
  const startMinute = nepalMinutes(start);
  const endMinute = nepalMinutes(end);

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
