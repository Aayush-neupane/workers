/** Bookings that can still be moved by the customer or assigned pro. */
export function canReschedule(status: string): boolean {
  return status === "REQUESTED" || status === "AWAITING_WORKER" || status === "CONFIRMED";
}

export function slotsOverlap(
  a: { start: Date; end: Date },
  b: { start: Date; end: Date },
): boolean {
  return a.start.getTime() < b.end.getTime() && a.end.getTime() > b.start.getTime();
}
