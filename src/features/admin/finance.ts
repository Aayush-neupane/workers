import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { nepalDateKey, nepalInstant } from "@/lib/time";
import { effectiveCommissionPaisa, payoutNetPaisa, selectFifoSettlement } from "./settlement";

export type WorkerBalance = {
  workerId: string;
  name: string;
  openPaisa: number;
  rows: number;
  oldestAt: string | null;
};

export async function listOpenBalances(): Promise<WorkerBalance[]> {
  const prisma = getPrisma();
  const open = await prisma.commissionLedger.findMany({
    where: {
      isSettled: false,
      // Monthly company jobs are paid out to the pro, not collected in cash.
      booking: {
        OR: [{ companyId: null }, { company: { billingMode: "CASH" } }],
      },
    },
    select: { id: true, workerId: true, bookingId: true, commissionPaisa: true, createdAt: true },
  });
  const adjustments = await prisma.commissionAdjustment.findMany({
    where: { bookingId: { in: open.map((row) => row.bookingId) } },
    select: { bookingId: true, amountPaisa: true },
  });
  const adjusted = new Map<string, number>();
  for (const row of adjustments) {
    adjusted.set(row.bookingId, (adjusted.get(row.bookingId) ?? 0) + row.amountPaisa);
  }

  const balances = new Map<string, WorkerBalance>();
  for (const row of open) {
    const effective = effectiveCommissionPaisa(
      row.commissionPaisa,
      adjusted.get(row.bookingId) ?? 0,
    );
    if (effective === 0) continue;
    const current = balances.get(row.workerId);
    if (current) {
      current.openPaisa += effective;
      current.rows += 1;
      if (!current.oldestAt || row.createdAt.toISOString() < current.oldestAt) {
        current.oldestAt = row.createdAt.toISOString();
      }
    } else {
      balances.set(row.workerId, {
        workerId: row.workerId,
        name: "Unknown pro",
        openPaisa: effective,
        rows: 1,
        oldestAt: row.createdAt.toISOString(),
      });
    }
  }

  const workers = await prisma.workerProfile.findMany({
    where: { id: { in: [...balances.keys()] } },
    select: { id: true, displayName: true },
  });
  const names = new Map(workers.map((worker) => [worker.id, worker.displayName]));
  for (const [id, balance] of balances) {
    balance.name = names.get(id) ?? "Unknown pro";
  }

  return [...balances.values()].sort((left, right) => right.openPaisa - left.openPaisa);
}

/** Open commission after refund adjustments. */
export type WorkerPayout = {
  workerId: string;
  name: string;
  netPaisa: number;
  rows: number;
  oldestAt: string | null;
  /** Open rows for the partial-payout picker (oldest first). */
  lines: { ledgerId: string; bookingNo: string; netPaisa: number }[];
};

/** Monthly company jobs: the platform collected from the office and owes the pro net. */
export async function listMonthlyPayouts(): Promise<WorkerPayout[]> {
  const prisma = getPrisma();
  const open = await prisma.commissionLedger.findMany({
    where: {
      isSettled: false,
      booking: { company: { billingMode: "MONTHLY" } },
    },
    select: {
      id: true,
      workerId: true,
      bookingId: true,
      grossPaisa: true,
      commissionPaisa: true,
      createdAt: true,
    },
  });
  const adjustments = await prisma.commissionAdjustment.findMany({
    where: { bookingId: { in: open.map((row) => row.bookingId) } },
    select: { bookingId: true, amountPaisa: true },
  });
  const adjusted = new Map<string, number>();
  for (const row of adjustments) {
    adjusted.set(row.bookingId, (adjusted.get(row.bookingId) ?? 0) + row.amountPaisa);
  }

  const payouts = new Map<string, WorkerPayout>();
  for (const row of open) {
    const net = payoutNetPaisa(
      row.grossPaisa,
      row.commissionPaisa,
      adjusted.get(row.bookingId) ?? 0,
    );
    if (net === 0) continue;
    const current = payouts.get(row.workerId);
    if (current) {
      current.netPaisa += net;
      current.rows += 1;
      current.lines.push({ ledgerId: row.id, bookingNo: row.bookingId, netPaisa: net });
      if (!current.oldestAt || row.createdAt.toISOString() < current.oldestAt) {
        current.oldestAt = row.createdAt.toISOString();
      }
    } else {
      payouts.set(row.workerId, {
        workerId: row.workerId,
        name: "Unknown pro",
        netPaisa: net,
        rows: 1,
        oldestAt: row.createdAt.toISOString(),
        lines: [{ ledgerId: row.id, bookingNo: row.bookingId, netPaisa: net }],
      });
    }
  }

  const [workers, bookings] = await Promise.all([
    prisma.workerProfile.findMany({
      where: { id: { in: [...payouts.keys()] } },
      select: { id: true, displayName: true },
    }),
    prisma.booking.findMany({
      where: { id: { in: open.map((row) => row.bookingId) } },
      select: { id: true, bookingNo: true },
    }),
  ]);
  const names = new Map(workers.map((worker) => [worker.id, worker.displayName]));
  const numbers = new Map(bookings.map((booking) => [booking.id, booking.bookingNo]));
  for (const [id, payout] of payouts) {
    payout.name = names.get(id) ?? "Unknown pro";
    for (const line of payout.lines) {
      line.bookingNo = numbers.get(line.bookingNo) ?? line.bookingNo;
    }
  }

  return [...payouts.values()].sort((left, right) => right.netPaisa - left.netPaisa);
}

/**
 * Records a monthly-company payout for every open ledger row of one pro.
 * There is no provider integration: the office pays externally and this is the
 * append-only record of what was paid.
 */
export async function createMonthlyPayout(input: {
  workerId: string;
  note: string;
  actorUserId: string;
  /** Partial payout: settle only these ledger rows (must all be open MONTHLY rows). */
  ledgerIds?: string[];
}): Promise<{ id: string; amountPaisa: number; rows: number }> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const worker = await tx.workerProfile.findUnique({
      where: { id: input.workerId },
      select: { id: true, displayName: true },
    });
    if (!worker) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);

    // Lock the open rows so two settlements cannot claim the same commission.
    const fetched = await tx.$queryRaw<
      {
        id: string;
        bookingId: string;
        grossPaisa: number;
        commissionPaisa: number;
        createdAt: Date;
      }[]
    >`
      SELECT l.id, l."bookingId", l."grossPaisa", l."commissionPaisa", l."createdAt"
      FROM commission_ledger l
      JOIN bookings b ON b.id = l."bookingId"
      JOIN companies c ON c.id = b."companyId"
      WHERE l."workerId" = ${worker.id}
        AND l."isSettled" = false
        AND c."billingMode"::text = 'MONTHLY'
      ORDER BY l."createdAt" ASC, l.id ASC
      FOR UPDATE OF l
    `;
    if (fetched.length === 0) {
      throw new AppError("CONFLICT", "This pro has no open company payout.", 409);
    }
    const open = input.ledgerIds
      ? fetched.filter((row) => input.ledgerIds?.includes(row.id))
      : fetched;
    if (input.ledgerIds && open.length !== input.ledgerIds.length) {
      throw new AppError("CONFLICT", "A selected payout row is no longer open.", 409);
    }

    const adjustments = await tx.commissionAdjustment.groupBy({
      by: ["bookingId"],
      where: { bookingId: { in: open.map((row) => row.bookingId) } },
      _sum: { amountPaisa: true },
    });
    const adjusted = new Map(adjustments.map((row) => [row.bookingId, row._sum.amountPaisa ?? 0]));
    const lines = open.map((row) => ({
      id: row.id,
      amountPaisa: payoutNetPaisa(
        row.grossPaisa,
        row.commissionPaisa,
        adjusted.get(row.bookingId) ?? 0,
      ),
    }));
    const totalPaisa = lines.reduce((sum, line) => sum + line.amountPaisa, 0);
    const now = new Date();

    const settlement = await tx.settlement.create({
      data: {
        kind: "PAYOUT",
        workerId: worker.id,
        amountPaisa: totalPaisa,
        note: input.note,
        createdByUserId: input.actorUserId,
      },
      select: { id: true },
    });

    await tx.settlementLine.createMany({
      data: lines.map((line) => ({
        settlementId: settlement.id,
        ledgerId: line.id,
        amountPaisa: line.amountPaisa,
      })),
    });

    const updated = await tx.commissionLedger.updateMany({
      where: { id: { in: lines.map((line) => line.id) }, isSettled: false },
      data: { isSettled: true, settledAt: now },
    });
    if (updated.count !== lines.length) {
      throw new AppError("CONFLICT", "A ledger row changed while paying out. Try again.", 409);
    }

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "SETTLEMENT_CREATE",
      entityType: "settlement",
      entityId: settlement.id,
      reason: input.note,
      metadata: {
        kind: "PAYOUT",
        workerName: worker.displayName,
        amountPaisa: totalPaisa,
        ledgerRows: lines.length,
      },
    });

    return { id: settlement.id, amountPaisa: totalPaisa, rows: lines.length };
  });
}

export async function openCommissionPaisa(): Promise<number> {
  const prisma = getPrisma();
  const [ledger, adjustments] = await Promise.all([
    prisma.commissionLedger.aggregate({
      where: {
        isSettled: false,
        booking: { OR: [{ companyId: null }, { company: { billingMode: "CASH" } }] },
      },
      _sum: { commissionPaisa: true },
    }),
    prisma.commissionAdjustment.aggregate({
      where: {
        booking: {
          ledger: { isSettled: false },
          OR: [{ companyId: null }, { company: { billingMode: "CASH" } }],
        },
      },
      _sum: { amountPaisa: true },
    }),
  ]);
  return Math.max(
    0,
    (ledger._sum.commissionPaisa ?? 0) + (adjustments._sum.amountPaisa ?? 0),
  );
}

export type LedgerEntryView = {
  id: string;
  bookingId: string;
  bookingNo: string;
  workerName: string;
  grossPaisa: number;
  commissionPaisa: number;
  adjustmentPaisa: number;
  isSettled: boolean;
  settledAt: string | null;
  createdAt: string;
};

export async function listLedger(
  limit = 100,
  opts: { offset?: number; from?: Date; to?: Date } = {},
): Promise<LedgerEntryView[]> {
  const prisma = getPrisma();
  const boundedLimit = Math.min(Math.max(Math.trunc(limit), 1), 5000);
  const offset = Math.max(Math.trunc(opts.offset ?? 0), 0);
  const rows = await prisma.commissionLedger.findMany({
    where: {
      ...(opts.from || opts.to
        ? { createdAt: { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lte: opts.to } : {}) } }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: boundedLimit,
    skip: offset,
    include: { worker: { select: { displayName: true } } },
  });

  const bookings = await prisma.booking.findMany({
    where: { id: { in: rows.map((row) => row.bookingId) } },
    select: { id: true, bookingNo: true },
  });
  const numbers = new Map(bookings.map((booking) => [booking.id, booking.bookingNo]));
  const adjustments = await prisma.commissionAdjustment.groupBy({
    by: ["bookingId"],
    where: { bookingId: { in: rows.map((row) => row.bookingId) } },
    _sum: { amountPaisa: true },
  });
  const adjusted = new Map(adjustments.map((row) => [row.bookingId, row._sum.amountPaisa ?? 0]));

  return rows.map((row) => ({
    id: row.id,
    bookingId: row.bookingId,
    bookingNo: numbers.get(row.bookingId) ?? "—",
    workerName: row.worker.displayName,
    grossPaisa: row.grossPaisa,
    commissionPaisa: row.commissionPaisa,
    adjustmentPaisa: adjusted.get(row.bookingId) ?? 0,
    isSettled: row.isSettled,
    settledAt: row.settledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type SettlementView = {
  id: string;
  kind: "PAYOUT" | "COLLECTION";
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
    kind: row.kind,
    workerName: row.worker.displayName,
    amountPaisa: row.amountPaisa,
    note: row.note,
    rows: row._count.lines,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type WeeklyPayout = {
  workerId: string;
  name: string;
  jobs: number;
  grossPaisa: number;
  commissionPaisa: number;
  netPaisa: number;
  onlineJobs: number;
};

/** Last seven Nepal days, grouped by pro. Read-only; payouts are M6. */
export async function getWeeklyPayouts(days = 7): Promise<WeeklyPayout[]> {
  const bounded = Math.min(Math.max(Math.trunc(days), 1), 31);
  // Nepal-day boundary, not UTC: weeks start at Kathmandu midnight.
  const since = nepalInstant(nepalDateKey(new Date(Date.now() - (bounded - 1) * 24 * 60 * 60_000)), 0);

  const rows = await getPrisma().booking.findMany({
    where: { status: "COMPLETED", completedAt: { gte: since }, workerId: { not: null } },
    select: {
      workerId: true,
      estimatePaisa: true,
      commissionBps: true,
      paymentMethod: true,
      worker: { select: { displayName: true } },
      ledger: { select: { commissionPaisa: true } },
      adjustments: { select: { amountPaisa: true } },
    },
  });

  const payouts = new Map<string, WeeklyPayout>();
  for (const row of rows) {
    if (!row.workerId) continue;
    // The PRD treats loyalty discounts as platform-funded, so the pro's gross
    // stays at the booking price; the ledger already carries the net commission.
    const grossPaisa = row.estimatePaisa;
    const adjustment = row.adjustments.reduce((sum, entry) => sum + entry.amountPaisa, 0);
    const commission = effectiveCommissionPaisa(
      row.ledger?.commissionPaisa ??
        Math.round((grossPaisa * row.commissionBps) / 10_000),
      adjustment,
    );
    const current = payouts.get(row.workerId) ?? {
      workerId: row.workerId,
      name: row.worker?.displayName ?? "Unknown pro",
      jobs: 0,
      grossPaisa: 0,
      commissionPaisa: 0,
      netPaisa: 0,
      onlineJobs: 0,
    };
    current.jobs += 1;
    current.grossPaisa += grossPaisa;
    current.commissionPaisa += commission;
    current.netPaisa += grossPaisa - commission;
    if (row.paymentMethod !== "CASH") current.onlineJobs += 1;
    payouts.set(row.workerId, current);
  }

  return [...payouts.values()].sort((left, right) => right.netPaisa - left.netPaisa);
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
    select: {
      completedAt: true,
      estimatePaisa: true,
      discountPaisa: true,
      commissionBps: true,
      ledger: { select: { commissionPaisa: true } },
      adjustments: { select: { amountPaisa: true } },
    },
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
    const grossPaisa = Math.max(0, booking.estimatePaisa - booking.discountPaisa);
    const adjustment = booking.adjustments.reduce((sum, entry) => sum + entry.amountPaisa, 0);
    const commission = effectiveCommissionPaisa(
      booking.ledger?.commissionPaisa ??
        Math.round((grossPaisa * booking.commissionBps) / 10_000),
      adjustment,
    );
    day.jobs += 1;
    day.grossPaisa += grossPaisa;
    day.commissionPaisa += commission;
    day.netPaisa += grossPaisa - commission;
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
      { id: string; bookingId: string; commissionPaisa: number; createdAt: Date }[]
    >`
      SELECT l.id, l."bookingId", l."commissionPaisa", l."createdAt"
      FROM commission_ledger l
      JOIN bookings b ON b.id = l."bookingId"
      LEFT JOIN companies c ON c.id = b."companyId"
      WHERE l."workerId" = ${worker.id}
        AND l."isSettled" = false
        AND (b."companyId" IS NULL OR c."billingMode"::text = 'CASH')
      ORDER BY l."createdAt" ASC, l.id ASC
      FOR UPDATE OF l
    `;

    const adjustments = await tx.commissionAdjustment.groupBy({
      by: ["bookingId"],
      where: { bookingId: { in: open.map((row) => row.bookingId) } },
      _sum: { amountPaisa: true },
    });
    const adjusted = new Map(adjustments.map((row) => [row.bookingId, row._sum.amountPaisa ?? 0]));
    const effective = open.map((row) => ({
      id: row.id,
      commissionPaisa: effectiveCommissionPaisa(
        row.commissionPaisa,
        adjusted.get(row.bookingId) ?? 0,
      ),
      createdAt: row.createdAt,
    }));
    const selection = selectFifoSettlement(effective, input.amountPaisa);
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

    const settledIds = [
      ...new Set([
        ...effective.filter((row) => row.commissionPaisa === 0).map((row) => row.id),
        ...selection.rows.map((row) => row.id),
      ]),
    ];
    const updated = await tx.commissionLedger.updateMany({
      where: { id: { in: settledIds }, isSettled: false },
      data: { isSettled: true, settledAt: now },
    });
    if (updated.count !== settledIds.length) {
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

/**
 * Structured manual correction for cases the refund flow blocks (e.g. commission
 * already settled). Writes a CommissionAdjustment + audit instead of improvising
 * outside the ledger. Amount may be negative (reduce commission) or positive.
 */
export async function recordManualAdjustment(input: {
  bookingId: string;
  amountPaisa: number;
  reason: string;
  actorUserId: string;
}): Promise<{ bookingId: string; amountPaisa: number }> {
  if (!Number.isInteger(input.amountPaisa) || input.amountPaisa === 0) {
    throw new AppError("VALIDATION", "Give a non-zero adjustment amount.", 422);
  }
  if (input.reason.trim().length < 5) {
    throw new AppError("VALIDATION", "Give a reason of at least 5 characters.", 422);
  }
  const prisma = getPrisma();
  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    select: { id: true, bookingNo: true, workerId: true, ledger: { select: { workerId: true } } },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
  const workerId = booking.workerId ?? booking.ledger?.workerId;
  if (!workerId) throw new AppError("CONFLICT", "That booking has no pro ledger to adjust.", 409);

  await prisma.$transaction(async (tx) => {
    await tx.commissionAdjustment.create({
      data: { workerId, bookingId: booking.id, amountPaisa: input.amountPaisa, reason: input.reason.trim() },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "SETTLEMENT_CREATE",
      entityType: "commission_adjustment",
      entityId: booking.id,
      reason: input.reason.trim(),
      metadata: { bookingNo: booking.bookingNo, amountPaisa: input.amountPaisa, manual: true },
    });
  });

  return { bookingId: booking.id, amountPaisa: input.amountPaisa };
}
