import { requireActor } from "@/features/auth/session";
import { cancelQuoteRequest } from "@/features/quotes/quotes";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    await cancelQuoteRequest({ userId: actor.userId, quoteId: id });
    return ok({ cancelled: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
