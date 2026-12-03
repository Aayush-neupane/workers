import { quoteDecisionSchema } from "@/contracts/quotes";
import { requirePermission } from "@/features/auth/session";
import { decideQuoteProposal } from "@/features/quotes/quotes";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("bookings.assign", request);
    const { id } = await params;
    const parsed = quoteDecisionSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the decision.", parsed.error.flatten().fieldErrors);
    }
    const result = await decideQuoteProposal({
      actorUserId: actor.userId,
      proposalId: id,
      payload: parsed.data,
    });
    return ok(result);
  } catch (error) {
    return handleRouteError(error, request);
  }
}
