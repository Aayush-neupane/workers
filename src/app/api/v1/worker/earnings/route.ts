import { requireActor } from "@/features/auth/session";
import { getWorkerEarnings } from "@/features/worker/onboarding";
import { fail, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const earnings = await getWorkerEarnings(actor.userId);
    if (!earnings) return fail(404, "NOT_FOUND", "No worker profile for this account.");
    return ok({ earnings });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
