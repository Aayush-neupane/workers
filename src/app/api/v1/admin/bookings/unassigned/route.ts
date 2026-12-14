import { requirePermission } from "@/features/auth/session";
import { listUnassignedBookings } from "@/features/booking/dispatch";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePermission("bookings.assign", request);
    return ok({ bookings: await listUnassignedBookings() });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
