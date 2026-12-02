import { suspendWorkerSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { setWorkerSuspension } from "@/features/admin/workers";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("workers.suspend", request);
    const { id } = await params;

    const parsed = suspendWorkerSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Give a reason.", parsed.error.flatten().fieldErrors);
    }

    await setWorkerSuspension({
      workerId: id,
      actorUserId: actor.userId,
      suspend: parsed.data.suspend,
      reason: parsed.data.reason,
    });

    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
