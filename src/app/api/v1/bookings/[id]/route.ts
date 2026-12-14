import { getBookingForViewer } from "@/features/booking/booking";
import { offerNext } from "@/features/booking/dispatch";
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

    // Read-path fallback (the cron sweepDispatchOffers is primary): reading an
    // awaiting booking advances expired offers, nothing more.
    if (found.booking.status === "AWAITING_WORKER") {
      try {
        await offerNext(found.booking.id);
      } catch {
        // The read must succeed even if dispatch cannot run.
      }
    }

    return ok({ booking: found.booking, viewer: found.role });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
