import { quoteProposalSchema } from "@/contracts/quotes";
import { requireActor } from "@/features/auth/session";
import { submitQuoteProposal } from "@/features/quotes/quotes";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const parsed = quoteProposalSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check your quote.", parsed.error.flatten().fieldErrors);
    }
    const result = await submitQuoteProposal({
      userId: actor.userId,
      quoteId: id,
      payload: parsed.data,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
