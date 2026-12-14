import { declineOfferSchema } from "@/contracts/booking";
import { requireActor } from "@/features/auth/session";
import { declineOffer, offerNext } from "@/features/booking/dispatch";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = declineOfferSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Tell us why you are declining.", parsed.error.flatten().fieldErrors);
    }

    const bookingId = await declineOffer(id, actor.userId, parsed.data.reason);
    // The decline is committed; offerNext (next worker / escalation) is
    // post-commit notify work and must not mask that success.
    let dispatch = "unknown";
    try {
      const next = await offerNext(bookingId);
      dispatch = next.kind;
    } catch {
      // Post-commit dispatch failures are non-fatal; the decline landed.
    }

    return ok({ declined: true, dispatch });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
