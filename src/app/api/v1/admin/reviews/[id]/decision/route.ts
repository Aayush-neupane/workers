import { reviewDecisionSchema } from "@/contracts/reviews";
import { requirePermission } from "@/features/auth/session";
import { decideReview } from "@/features/reviews/reviews";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("reviews.moderate", request);
    const { id } = await params;
    const parsed = reviewDecisionSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the decision.", parsed.error.flatten().fieldErrors);
    }
    await decideReview({
      reviewId: id,
      actorUserId: actor.userId,
      decision: parsed.data.decision,
    });
    return ok({ decided: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
