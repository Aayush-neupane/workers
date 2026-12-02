import { requireActor } from "@/features/auth/session";
import { acceptOffer } from "@/features/booking/dispatch";
import { notifyAssigned } from "@/features/booking/booking";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const accepted = await acceptOffer(id, actor.userId);

    await notifyAssigned({
      customerId: accepted.customerId,
      customerPhone: accepted.customerPhone,
      bookingId: accepted.bookingId,
      bookingNo: accepted.bookingNo,
      workerName: accepted.workerName,
    });

    return ok({ bookingId: accepted.bookingId, status: "CONFIRMED" });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
