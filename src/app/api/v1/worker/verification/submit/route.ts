import { requireActor } from "@/features/auth/session";
import { submitForReview } from "@/features/worker/onboarding";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    await submitForReview(actor.userId);
    return ok({ submitted: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
