import { assignBookingSchema } from "@/contracts/booking";
import { requirePermission } from "@/features/auth/session";
import { assignWorker } from "@/features/booking/dispatch";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("bookings.assign", request);
    const { id } = await params;

    const parsed = assignBookingSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose a pro.", parsed.error.flatten().fieldErrors);
    }

    await assignWorker({
      bookingId: id,
      workerId: parsed.data.workerId,
      adminUserId: actor.userId,
      note: parsed.data.note,
    });

    return ok({ assigned: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
