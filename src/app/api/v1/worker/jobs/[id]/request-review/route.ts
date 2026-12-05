import { requireActor } from "@/features/auth/session";
import { requestCustomerReview } from "@/features/reviews/requests";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const result = await requestCustomerReview({ workerUserId: actor.userId, bookingId: id });
    return ok(result);
  } catch (error) {
    return handleRouteError(error, request);
  }
}
