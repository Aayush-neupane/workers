import { requireActor } from "@/features/auth/session";
import { revealCompletionCode } from "@/features/booking/booking";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const result = await revealCompletionCode({ bookingId: id, customerId: actor.userId });
    return ok(result);
  } catch (error) {
    return handleRouteError(error, request);
  }
}
