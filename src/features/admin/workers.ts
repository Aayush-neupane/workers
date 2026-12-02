import "server-only";
import type { BookingStatus } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { getWorkerOnboarding, type WorkerOnboardingView } from "@/features/worker/onboarding";

export type AdminWorkerListItem = {
  id: string;
  name: string;
  phone: string;
  state: string;
  isActive: boolean;
  services: string[];
  openCommissionPaisa: number;
  completedJobs: number;
};

export async function listAdminWorkers(): Promise<AdminWorkerListItem[]> {
  const prisma = getPrisma();
  const rows = await prisma.workerProfile.findMany({
    orderBy: { displayName: "asc" },
    select: {
      id: true,
      displayName: true,
      verificationState: true,
      isActive: true,
      completedJobs: true,
      user: { select: { name: true, phone: true } },
      services: { select: { service: { select: { name: true } } } },
    },
  });

  const balances = await prisma.commissionLedger.groupBy({
    by: ["workerId"],
    where: { isSettled: false, workerId: { in: rows.map((row) => row.id) } },
    _sum: { commissionPaisa: true },
  });
  const open = new Map(balances.map((row) => [row.workerId, row._sum.commissionPaisa ?? 0]));

  return rows.map((row) => ({
    id: row.id,
    name: row.user.name || row.displayName,
    phone: row.user.phone,
    state: row.verificationState,
    isActive: row.isActive,
    services: row.services.map((service) => service.service.name),
    openCommissionPaisa: open.get(row.id) ?? 0,
    completedJobs: row.completedJobs,
  }));
}

export type AdminWorkerDetail = WorkerOnboardingView & {
  workerId: string;
  name: string;
  phone: string;
  openCommissionPaisa: number;
  recentBookings: {
    id: string;
    bookingNo: string;
    status: BookingStatus;
    slotStart: string;
    slotEnd: string;
  }[];
};

export async function getAdminWorker(workerId: string): Promise<AdminWorkerDetail | null> {
  const prisma = getPrisma();
  const worker = await prisma.workerProfile.findUnique({
    where: { id: workerId },
    select: { id: true, userId: true, reviewNote: true, user: { select: { name: true, phone: true } } },
  });
  if (!worker) return null;

  const view = await getWorkerOnboarding(worker.userId);
  if (!view) return null;

  const [balance, recent] = await Promise.all([
    prisma.commissionLedger.aggregate({
      where: { workerId: worker.id, isSettled: false },
      _sum: { commissionPaisa: true },
    }),
    prisma.booking.findMany({
      where: { workerId: worker.id },
      orderBy: { slotStart: "desc" },
      take: 5,
      select: { id: true, bookingNo: true, status: true, slotStart: true, slotEnd: true },
    }),
  ]);

  return {
    ...view,
    workerId: worker.id,
    name: worker.user.name || view.displayName,
    phone: worker.user.phone,
    openCommissionPaisa: balance._sum.commissionPaisa ?? 0,
    recentBookings: recent.map((row) => ({
      ...row,
      slotStart: row.slotStart.toISOString(),
      slotEnd: row.slotEnd.toISOString(),
    })),
  };
}

/** Suspend or restore a verified pro. Both directions are audited. */
export async function setWorkerSuspension(input: {
  workerId: string;
  actorUserId: string;
  suspend: boolean;
  reason: string;
}): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const worker = await tx.workerProfile.findUnique({
      where: { id: input.workerId },
      select: { id: true, displayName: true, verificationState: true },
    });
    if (!worker) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);

    if (input.suspend) {
      if (worker.verificationState !== "VERIFIED") {
        throw new AppError("CONFLICT", "Only verified pros can be suspended.", 409);
      }
      await tx.workerProfile.update({
        where: { id: worker.id },
        data: { verificationState: "SUSPENDED", isActive: false, reviewNote: input.reason },
      });
      await tx.bookingOffer.updateMany({
        where: { workerId: worker.id, status: "OFFERED" },
        data: { status: "EXPIRED", respondedAt: new Date(), reason: "Pro suspended" },
      });
    } else {
      if (worker.verificationState !== "SUSPENDED") {
        throw new AppError("CONFLICT", "Only suspended pros can be restored.", 409);
      }
      await tx.workerProfile.update({
        where: { id: worker.id },
        data: { verificationState: "VERIFIED", isActive: true, reviewNote: input.reason },
      });
    }

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: input.suspend ? "WORKER_SUSPEND" : "WORKER_RESTORE",
      entityType: "worker",
      entityId: worker.id,
      reason: input.reason,
      metadata: { workerName: worker.displayName },
    });
  });
}
