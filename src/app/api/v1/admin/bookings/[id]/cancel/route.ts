import { adminCancelSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { cancelBooking } from "@/features/booking/booking";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("bookings.cancel", request);
    const { id } = await params;

    const parsed = adminCancelSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Give a cancellation reason.", parsed.error.flatten().fieldErrors);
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
