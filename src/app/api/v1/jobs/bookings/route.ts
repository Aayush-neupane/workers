import { sweepDispatchOffers, expireStaleBookings } from "@/features/booking/expiry";
import { assertCron } from "@/lib/cron";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Cron: advance timed-out offers, then close unassigned bookings near their slot. */
export async function POST(request: Request) {
  try {
    assertCron(request);
    const advanced = await sweepDispatchOffers();
    const expired = await expireStaleBookings();
    return ok({ ...advanced, ...expired });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
