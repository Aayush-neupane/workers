import { requireActor } from "@/features/auth/session";
import { acceptOffer } from "@/features/booking/dispatch";
import { notifyAssigned } from "@/features/booking/booking";
import { scheduleReminders } from "@/features/booking/reminders";
import { cancelSlaAlarm } from "@/features/booking/sla";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const accepted = await acceptOffer(id, actor.userId);

    // The offer is committed; a notification failure must not mask success.
    try {
      await notifyAssigned({
        customerId: accepted.customerId,
        customerPhone: accepted.customerPhone,
        bookingId: accepted.bookingId,
        bookingNo: accepted.bookingNo,
        workerName: accepted.workerName,
      });

      await scheduleReminders({
        bookingId: accepted.bookingId,
        bookingNo: accepted.bookingNo,
        serviceName: accepted.serviceName,
        phone: accepted.customerPhone,
        slotStart: accepted.slotStart,
        slotEnd: accepted.slotEnd,
      });
      await cancelSlaAlarm(accepted.bookingId);
    } catch {
      // Post-commit notify failures are non-fatal; the accept already landed.
    }

    return ok({ bookingId: accepted.bookingId, status: "CONFIRMED" });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
