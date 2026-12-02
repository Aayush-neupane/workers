import { completeJobSchema } from "@/contracts/booking";
import { requireActor } from "@/features/auth/session";
import { completeBooking } from "@/features/booking/booking";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = completeJobSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Enter the 6-digit code.", parsed.error.flatten().fieldErrors);
    }

    await completeBooking({ bookingId: id, workerUserId: actor.userId, code: parsed.data.code });
    return ok({ completed: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
