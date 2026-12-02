import { requireRole } from "@/features/auth/session";
import { listUnassigned } from "@/features/booking/dispatch";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireRole("ADMIN", request);
    return ok({ bookings: await listUnassigned() });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
