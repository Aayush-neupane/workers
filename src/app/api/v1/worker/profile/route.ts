import { workerProfileSchema } from "@/contracts/worker";
import { requireActor } from "@/features/auth/session";
import { getWorkerOnboarding, updateWorkerProfile } from "@/features/worker/onboarding";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const profile = await getWorkerOnboarding(actor.userId);
    if (!profile) return fail(404, "NOT_FOUND", "No worker profile for this account.");
    return ok({ profile });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = workerProfileSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the profile details.", parsed.error.flatten().fieldErrors);
    }

    await updateWorkerProfile({ userId: actor.userId, patch: parsed.data });
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
