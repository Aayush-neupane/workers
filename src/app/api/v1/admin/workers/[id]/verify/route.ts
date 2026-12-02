import { verifyDecisionSchema } from "@/contracts/worker";
import { requireActor } from "@/features/auth/session";
import { isVerificationRole, reviewWorker } from "@/features/worker/onboarding";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    if (!isVerificationRole(actor.roles)) {
      return fail(403, "FORBIDDEN", "You do not have access to verification.");
    }

    const { id } = await params;
    const parsed = verifyDecisionSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose approve or reject.", parsed.error.flatten().fieldErrors);
    }

    await reviewWorker({
      workerId: id,
      decision: parsed.data.decision,
      note: parsed.data.note,
      reviewerId: actor.userId,
    });

    return ok({ reviewed: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
