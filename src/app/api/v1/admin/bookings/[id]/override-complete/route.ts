import { overrideCompleteSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { overrideCompleteBooking } from "@/features/admin/bookings";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("bookings.override", request);
    const { id } = await params;

    const parsed = overrideCompleteSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Give a reason for the override.", parsed.error.flatten().fieldErrors);
    }

    const result = await overrideCompleteBooking({
      bookingId: id,
      actorUserId: actor.userId,
      reason: parsed.data.reason,
    });

    return ok({ completed: true, bookingNo: result.bookingNo });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
