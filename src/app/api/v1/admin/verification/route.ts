import { requirePermission } from "@/features/auth/session";
import { listVerificationQueue } from "@/features/worker/onboarding";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePermission("workers.verify", request);
    return ok({ workers: await listVerificationQueue() });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
