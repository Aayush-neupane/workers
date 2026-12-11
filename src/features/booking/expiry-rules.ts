/**
 * An unassigned booking is worthless once the slot is close: the customer
 * cannot be served and the slot is already lost. Expire it so it stops
 * blocking the day and the office queue.
 */
export const EXPIRY_WINDOW_MINUTES = 120;

export function shouldExpireBooking(
  booking: {
    status: string;
    slotStart: Date;
    paymentMethod: string;
    paymentStatus: string;
  },
  now: Date,
): boolean {
  if (booking.status !== "AWAITING_WORKER") return false;
  // A paid online booking is money the office must refund, not auto-close.
  if (booking.paymentMethod !== "CASH" && ["PAID", "PARTIALLY_REFUNDED"].includes(booking.paymentStatus)) {
    return false;
  }
  return booking.slotStart.getTime() - now.getTime() <= EXPIRY_WINDOW_MINUTES * 60_000;
}
