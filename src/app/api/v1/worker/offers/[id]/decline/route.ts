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
    // offerNext notifies the next worker, or the office and customer on
    // escalation — nothing more to send from here.
    const next = await offerNext(bookingId);

    return ok({ declined: true, dispatch: next.kind });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
