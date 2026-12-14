import { suspendWorkerSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { setWorkerSuspension } from "@/features/admin/workers";
import { notifyUser } from "@/features/notifications/notifications";
import { assertSameOrigin, fail, handleRouteError, ok, readJson, requestIdOf } from "@/lib/api";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Nudges the office to reassign live jobs; never fails the suspension. */
async function notifySuspendedReassign(workerId: string): Promise<void> {
  const prisma = getPrisma();
  const jobs = await prisma.booking.findMany({
    where: { workerId, status: { in: ["CONFIRMED", "EN_ROUTE"] } },
    select: { bookingNo: true },
  });
  if (jobs.length === 0) return;

  const office = await prisma.user.findMany({
    where: { isActive: true, roles: { some: { role: { in: ["ADMIN", "SUPERADMIN"] } } } },
    select: { id: true },
  });
  const body = `Suspended pro has ${jobs.length} live job(s) needing reassignment: ${jobs.map((job) => job.bookingNo).join(", ")}.`;
  await Promise.all(
    office.map((admin) =>
      notifyUser({
        userId: admin.id,
        type: "worker_suspended",
        title: "Suspended pro has live jobs",
        body,
        href: `/admin/workers/${workerId}`,
      }),
    ),
  );
}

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

    // Suspended offers expire inside setWorkerSuspension, but in-flight
    // CONFIRMED/EN_ROUTE jobs stay assigned until the office reassigns them.
    if (parsed.data.suspend) {
      try {
        await notifySuspendedReassign(id);
      } catch (error) {
        createLogger(requestIdOf(request)).error("worker_suspend.notify_failed", { error });
      }
    }

    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
