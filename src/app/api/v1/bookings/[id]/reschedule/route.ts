import { rescheduleRequestSchema } from "@/contracts/booking";
import { requireActor } from "@/features/auth/session";
import { requestReschedule } from "@/features/booking/reschedule";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = rescheduleRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Pick a new time.", parsed.error.flatten().fieldErrors);
    }

    const result = await requestReschedule({
      bookingId: id,
      userId: actor.userId,
      roles: actor.roles,
      payload: parsed.data,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
