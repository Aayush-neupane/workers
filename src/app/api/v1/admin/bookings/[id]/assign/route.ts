import { assignBookingSchema } from "@/contracts/booking";
import { requirePermission } from "@/features/auth/session";
import { notifyAssigned } from "@/features/booking/booking";
import { scheduleReminders } from "@/features/booking/reminders";
import { cancelSlaAlarm } from "@/features/booking/sla";
import { assignWorker, notifyAssignedPros } from "@/features/booking/dispatch";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("bookings.assign", request);
    const { id } = await params;

    const parsed = assignBookingSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose a pro.", parsed.error.flatten().fieldErrors);
    }

    const assigned = await assignWorker({
      bookingId: id,
      workerId: parsed.data.workerId,
      adminUserId: actor.userId,
      note: parsed.data.note,
    });

    await notifyAssigned({
      customerId: assigned.customerId,
      customerPhone: assigned.customerPhone,
      bookingId: assigned.bookingId,
      bookingNo: assigned.bookingNo,
      workerName: assigned.workerName,
    });

    await scheduleReminders({
      bookingId: assigned.bookingId,
      bookingNo: assigned.bookingNo,
      serviceName: assigned.serviceName,
      phone: assigned.customerPhone,
      slotStart: assigned.slotStart,
      slotEnd: assigned.slotEnd,
    });
    await cancelSlaAlarm(assigned.bookingId);
    await notifyAssignedPros(assigned);

    return ok({ assigned: true, mode: assigned.mode });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
