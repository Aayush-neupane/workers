import { requireActor } from "@/features/auth/session";
import { requestCompletionCode } from "@/features/booking/booking";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    await requestCompletionCode({ bookingId: id, workerUserId: actor.userId });
    return ok({ requested: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
