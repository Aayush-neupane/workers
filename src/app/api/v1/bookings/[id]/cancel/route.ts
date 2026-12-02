import { cancelBookingSchema } from "@/contracts/booking";
import { cancelBooking } from "@/features/booking/booking";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = cancelBookingSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Tell us why you are cancelling.", parsed.error.flatten().fieldErrors);
    }

    await cancelBooking({
      bookingId: id,
      userId: actor.userId,
      roles: actor.roles,
      reason: parsed.data.reason,
    });

    return ok({ cancelled: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
