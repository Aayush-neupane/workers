import { rescheduleDecisionSchema } from "@/contracts/booking";
import { requirePermission } from "@/features/auth/session";
import { decideReschedule } from "@/features/booking/reschedule";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("bookings.assign", request);
    const { id } = await params;

    const parsed = rescheduleDecisionSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the decision.", parsed.error.flatten().fieldErrors);
    }

    const result = await decideReschedule({
      bookingId: id,
      actorUserId: actor.userId,
      roles: actor.roles,
      payload: parsed.data,
    });
    return ok(result);
  } catch (error) {
    return handleRouteError(error, request);
  }
}
