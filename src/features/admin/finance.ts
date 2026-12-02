import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { nepalDateKey } from "@/lib/time";
import { selectFifoSettlement } from "./settlement";

export type WorkerBalance = {
  workerId: string;
  name: string;
  openPaisa: number;
  rows: number;
  oldestAt: string | null;
};

export async function listOpenBalances(): Promise<WorkerBalance[]> {
  const prisma = getPrisma();
  const grouped = await prisma.commissionLedger.groupBy({
    by: ["workerId"],
    where: { isSettled: false },
    _sum: { commissionPaisa: true },
    _count: { _all: true },
    _min: { createdAt: true },
  });

  const workers = await prisma.workerProfile.findMany({
    where: { id: { in: grouped.map((row) => row.workerId) } },
    select: { id: true, displayName: true },
  });
  const names = new Map(workers.map((worker) => [worker.id, worker.displayName]));

  return grouped
    .map((row) => ({
      workerId: row.workerId,
      name: names.get(row.workerId) ?? "Unknown pro",
      openPaisa: row._sum.commissionPaisa ?? 0,
      rows: row._count._all,
      oldestAt: row._min.createdAt?.toISOString() ?? null,
    }))
    .sort((left, right) => right.openPaisa - left.openPaisa);
}

export type LedgerEntryView = {
  id: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
  grossPaisa: number;
  commissionPaisa: number;
  isSettled: boolean;
  settledAt: string | null;
  createdAt: string;
};

export async function listLedger(limit = 100): Promise<LedgerEntryView[]> {
  const prisma = getPrisma();
  const rows = await prisma.commissionLedger.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { worker: { select: { displayName: true } } },
  });

  const bookings = await prisma.booking.findMany({
    where: { id: { in: rows.map((row) => row.bookingId) } },
    select: { id: true, bookingNo: true },
  });
  const numbers = new Map(bookings.map((booking) => [booking.id, booking.bookingNo]));

  return rows.map((row) => ({
    id: row.id,
    bookingId: row.bookingId,
    bookingNo: numbers.get(row.bookingId) ?? "—",
    workerName: row.worker.displayName,
    grossPaisa: row.grossPaisa,
    commissionPaisa: row.commissionPaisa,
    isSettled: row.isSettled,
    settledAt: row.settledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type SettlementView = {
  id: string;
  workerName: string;
  amountPaisa: number;
  note: string;
  rows: number;
  createdAt: string;
};

export async function listSettlements(limit = 50): Promise<SettlementView[]> {
  const rows = await getPrisma().settlement.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { worker: { select: { displayName: true } }, _count: { select: { lines: true } } },
  });

  return rows.map((row) => ({
    id: row.id,
    workerName: row.worker.displayName,
    amountPaisa: row.amountPaisa,
    note: row.note,
    rows: row._count.lines,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type ReconciliationDay = {
  date: string;
  jobs: number;
  grossPaisa: number;
  commissionPaisa: number;
  netPaisa: number;
};

/** Cash jobs completed in the window, grouped by Nepal calendar day. */
export async function getCashReconciliation(days = 14): Promise<ReconciliationDay[]> {
  const bounded = Math.min(Math.max(Math.trunc(days), 1), 90);
  const since = new Date(Date.now() - (bounded - 1) * 24 * 60 * 60_000);

  const bookings = await getPrisma().booking.findMany({
    where: {
      status: "COMPLETED",
      paymentMethod: "CASH",
      completedAt: { gte: since },
    },
    select: { completedAt: true, estimatePaisa: true, commissionBps: true },
  });

  const byDate = new Map<string, ReconciliationDay>();
  for (const booking of bookings) {
    if (!booking.completedAt) continue;
    const date = nepalDateKey(booking.completedAt);
    const day = byDate.get(date) ?? {
      date,
      jobs: 0,
      grossPaisa: 0,
      commissionPaisa: 0,
      netPaisa: 0,
    };
    const commission = Math.round((booking.estimatePaisa * booking.commissionBps) / 10_000);
    day.jobs += 1;
    day.grossPaisa += booking.estimatePaisa;
    day.commissionPaisa += commission;
    day.netPaisa += booking.estimatePaisa - commission;
    byDate.set(date, day);
  }

  return [...byDate.values()].sort((left, right) => right.date.localeCompare(left.date));
}

export async function createSettlement(input: {
  workerId: string;
  amountPaisa: number;
  note: string;
  actorUserId: string;
}): Promise<{ id: string; amountPaisa: number; rows: number }> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const worker = await tx.workerProfile.findUnique({
      where: { id: input.workerId },
      select: { id: true, displayName: true },
    });
    if (!worker) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);

    // Lock the open rows so two settlements cannot claim the same commission.
    const open = await tx.$queryRaw<
      { id: string; commissionPaisa: number; createdAt: Date }[]
    >`
      SELECT id, "commissionPaisa", "createdAt"
      FROM commission_ledger
      WHERE "workerId" = ${worker.id} AND "isSettled" = false
      ORDER BY "createdAt" ASC, id ASC
      FOR UPDATE
    `;

    const selection = selectFifoSettlement(open, input.amountPaisa);
    const now = new Date();
    const settlement = await tx.settlement.create({
      data: {
        kind: "COLLECTION",
        workerId: worker.id,
        amountPaisa: selection.totalPaisa,
        note: input.note,
        createdByUserId: input.actorUserId,
      },
      select: { id: true },
    });

    await tx.settlementLine.createMany({
      data: selection.rows.map((row) => ({
        settlementId: settlement.id,
        ledgerId: row.id,
        amountPaisa: row.commissionPaisa,
      })),
    });

    const updated = await tx.commissionLedger.updateMany({
      where: { id: { in: selection.rows.map((row) => row.id) }, isSettled: false },
      data: { isSettled: true, settledAt: now },
    });
    if (updated.count !== selection.rows.length) {
      throw new AppError("CONFLICT", "A ledger row changed while settling. Try again.", 409);
    }

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "SETTLEMENT_CREATE",
      entityType: "settlement",
      entityId: settlement.id,
      reason: input.note,
      metadata: {
        workerName: worker.displayName,
        amountPaisa: selection.totalPaisa,
        ledgerRows: selection.rows.length,
      },
    });

    return { id: settlement.id, amountPaisa: selection.totalPaisa, rows: selection.rows.length };
  });
}
