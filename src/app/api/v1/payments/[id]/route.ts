import { requireActor } from "@/features/auth/session";
import { getPaymentForViewer } from "@/features/payments/payments";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { id } = await params;
    const payment = await getPaymentForViewer({
      paymentId: id,
      userId: actor.userId,
      roles: actor.roles,
    });
    return ok({ payment });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
