import { createReviewSchema } from "@/contracts/reviews";
import { requireActor } from "@/features/auth/session";
import { createReview } from "@/features/reviews/reviews";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = createReviewSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check your review.", parsed.error.flatten().fieldErrors);
    }

    const result = await createReview({
      bookingId: id,
      customerId: actor.userId,
      payload: parsed.data,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
