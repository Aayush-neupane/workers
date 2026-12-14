import { workerStatusSchema } from "@/contracts/booking";
import { requireActor } from "@/features/auth/session";
import { advanceWorkerStatus, notifyEnRoute } from "@/features/booking/booking";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = workerStatusSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose an action.", parsed.error.flatten().fieldErrors);
    }

    const result = await advanceWorkerStatus({
      bookingId: id,
      workerUserId: actor.userId,
      action: parsed.data.action,
    });

    if (parsed.data.action === "en_route") {
      // The status change is committed; notify failure must not mask it.
      try {
        await notifyEnRoute({
          customerId: result.customerId,
          customerPhone: result.customerPhone,
          bookingId: result.bookingId,
          bookingNo: result.bookingNo,
          workerName: result.workerName,
        });
      } catch {
        // Post-commit notify failures are non-fatal.
      }
    }

    return ok({ updated: true, action: parsed.data.action });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
