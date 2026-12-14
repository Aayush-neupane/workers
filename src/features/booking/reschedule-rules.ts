/** Bookings that can still be moved by the customer or assigned pro. */
export function canReschedule(status: string): boolean {
  return status === "AWAITING_WORKER" || status === "CONFIRMED";
}

