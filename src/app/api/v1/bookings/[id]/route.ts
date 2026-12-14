import { getBookingForViewer } from "@/features/booking/booking";
import { requireActor } from "@/features/auth/session";
import { fail, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { id } = await params;

    const found = await getBookingForViewer({ bookingId: id, userId: actor.userId, roles: actor.roles });
    if (!found) return fail(404, "NOT_FOUND", "That booking does not exist.");

    // Dispatch advancement is cron/worker-path only; a GET never mutates.
    return ok({ booking: found.booking, viewer: found.role });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
