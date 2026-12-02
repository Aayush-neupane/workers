import { requireActor } from "@/features/auth/session";
import { isVerificationRole, listVerificationQueue } from "@/features/worker/onboarding";
import { fail, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    if (!isVerificationRole(actor.roles)) {
      return fail(403, "FORBIDDEN", "You do not have access to verification.");
    }
    return ok({ workers: await listVerificationQueue() });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
