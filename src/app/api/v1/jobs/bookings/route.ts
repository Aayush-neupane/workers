import { sweepUnassignedBookings, expireStaleBookings } from "@/features/booking/expiry";
import { pruneExpiredAuth } from "@/features/auth/session";
import { assertCron } from "@/lib/cron";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Cron: re-check unassigned bookings, then close the ones near their slot. */
export async function POST(request: Request) {
  try {
    assertCron(request);
    const advanced = await sweepUnassignedBookings();
    const expired = await expireStaleBookings();
    // Best-effort TTL hygiene; auth failures never fail the booking sweep.
    const pruned = await pruneExpiredAuth().catch(() => ({ otpCodes: 0, sessions: 0 }));
    return ok({ ...advanced, ...expired, ...pruned });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
