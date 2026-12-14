import "server-only";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { nepalDateKey, nepalInstant } from "@/lib/time";
import { can } from "./permissions";
import {
  checkManualAdjustmentBounds,
  effectiveCommissionPaisa,
  payoutNetPaisa,
  selectFifoSettlement,
  signedEffectiveCommissionPaisa,
} from "./settlement";

type LedgerKind = "COLLECTION" | "PAYOUT";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/** Snapshot kind wins; legacy company classification only when it is null. */
function kindOfLedger(row: {
  settlementKind: string | null;
  booking: { companyId: string | null; company: { billingMode: string } | null };
}): LedgerKind {
  if (row.settlementKind) return row.settlementKind as LedgerKind;
  return row.booking.company?.billingMode === "MONTHLY" ? "PAYOUT" : "COLLECTION";
}

function assertFinanceSettle(roles?: Role[]): void {
  if (roles && !can(roles, "finance.settle")) {
    throw new AppError("FORBIDDEN", "You cannot settle finance balances.", 403);
  }
}

export type WorkerBalance = {
  workerId: string;
  name: string;
  openPaisa: number;
  rows: number;
  oldestAt: string | null;
};

export async function listOpenBalances(): Promise<WorkerBalance[]> {
  const prisma = getPrisma();
  // Single-transaction snapshot read, FIFO order.
  return prisma.$transaction(async (tx) => {
    const openAll = await tx.commissionLedger.findMany({
      where: { isSettled: false },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        workerId: true,
        bookingId: true,
        commissionPaisa: true,
        settlementKind: true,
        createdAt: true,
        booking: {
          select: {
            companyId: true,
            company: { select: { billingMode: true } },
          },
        },
      },
    });
    const open = openAll.filter((row) => kindOfLedger(row) === "COLLECTION");
    const adjustments = await tx.commissionAdjustment.findMany({
      where: { bookingId: { in: open.map((row) => row.bookingId) } },
      select: { bookingId: true, amountPaisa: true },
    });
    const adjusted = new Map<string, number>();
    for (const row of adjustments) {
      adjusted.set(row.bookingId, (adjusted.get(row.bookingId) ?? 0) + row.amountPaisa);
    }

    const balances = new Map<string, WorkerBalance>();
    for (const row of open) {
      // Reports show the signed effective commission.
      const effective = signedEffectiveCommissionPaisa(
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

    const workers = await tx.workerProfile.findMany({
      where: { id: { in: [...balances.keys()] } },
      select: { id: true, displayName: true },
    });
    const names = new Map(workers.map((worker) => [worker.id, worker.displayName]));
    for (const [id, balance] of balances) {
      balance.name = names.get(id) ?? "Unknown pro";
    }

    return [...balances.values()].sort((left, right) => right.openPaisa - left.openPaisa);
  });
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
  return prisma.$transaction(async (tx) => {
    const openAll = await tx.commissionLedger.findMany({
      where: { isSettled: false },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        workerId: true,
        bookingId: true,
        grossPaisa: true,
        commissionPaisa: true,
        settlementKind: true,
        createdAt: true,
        booking: {
          select: {
            companyId: true,
            company: { select: { billingMode: true } },
          },
        },
      },
    });
    const open = openAll.filter((row) => kindOfLedger(row) === "PAYOUT");
    const adjustments = await tx.commissionAdjustment.findMany({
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
      tx.workerProfile.findMany({
        where: { id: { in: [...payouts.keys()] } },
        select: { id: true, displayName: true },
      }),
      tx.booking.findMany({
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
  });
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
  idempotencyKey: string;
  actorRoles?: Role[];
  /** Partial payout: settle only these ledger rows (must all be open MONTHLY rows). */
  ledgerIds?: string[];
}): Promise<{ id: string; amountPaisa: number; rows: number; replayed?: boolean }> {
  if (!input.idempotencyKey?.trim()) {
    throw new AppError("VALIDATION", "Send an Idempotency-Key header.", 400);
  }
  assertFinanceSettle(input.actorRoles);
  const prisma = getPrisma();

  const findReplay = async () => {
    const row = await prisma.settlement.findFirst({
      where: { idempotencyKey: input.idempotencyKey },
      orderBy: { createdAt: "asc" },
      include: {
        _count: { select: { lines: true } },
        lines: { select: { ledgerId: true } },
      },
    });
    if (!row) return null;
    const sameLines =
      !input.ledgerIds ||
      (row._count.lines === input.ledgerIds.length &&
        row.lines.every((line) => input.ledgerIds?.includes(line.ledgerId)));
    if (row.workerId !== input.workerId || row.note !== input.note || !sameLines) {
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    return { id: row.id, amountPaisa: row.amountPaisa, rows: row._count.lines, replayed: true };
  };
  const replay = await findReplay();
  if (replay) return replay;

  try {
    return await prisma.$transaction(async (tx) => {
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
          AND (l."settlementKind"::text = 'PAYOUT'
            OR (l."settlementKind" IS NULL AND c."billingMode"::text = 'MONTHLY'))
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
      const grossById = new Map(open.map((row) => [row.id, row.grossPaisa]));
      const lines = open.map((row) => ({
        id: row.id,
        amountPaisa: payoutNetPaisa(
          row.grossPaisa,
          row.commissionPaisa,
          adjusted.get(row.bookingId) ?? 0,
        ),
      }));
      for (const line of lines) {
        const gross = grossById.get(line.id) ?? 0;
        if (line.amountPaisa < 0 || line.amountPaisa > gross) {
          throw new AppError("CONFLICT", "A payout line is outside its job gross.", 409);
        }
      }
      const totalPaisa = lines.reduce((sum, line) => sum + line.amountPaisa, 0);
      if (totalPaisa <= 0) {
        throw new AppError("CONFLICT", "This pro has no payable company payout amount.", 409);
      }
      const now = new Date();

      const settlement = await tx.settlement.create({
        data: {
          kind: "PAYOUT",
          workerId: worker.id,
          amountPaisa: totalPaisa,
          note: input.note,
          idempotencyKey: input.idempotencyKey,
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
  } catch (error) {
    if (isUniqueViolation(error)) {
      const found = await findReplay();
      if (found) return found;
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    throw error;
  }
}

export async function openCommissionPaisa(): Promise<number> {
  const prisma = getPrisma();
  const [ledger, adjustments] = await Promise.all([
    prisma.commissionLedger.aggregate({
      where: {
        isSettled: false,
        OR: [
          { settlementKind: "COLLECTION" },
          {
            settlementKind: null,
            booking: { OR: [{ companyId: null }, { company: { billingMode: "CASH" } }] },
          },
        ],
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
  completedAt: string | null;
};

export async function listLedger(
  limit = 100,
  opts: { offset?: number; from?: Date; to?: Date } = {},
): Promise<LedgerEntryView[]> {
  if (!Number.isSafeInteger(limit)) {
    throw new AppError("VALIDATION", "limit must be a whole number.", 422);
  }
  const offset = opts.offset ?? 0;
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new AppError("VALIDATION", "offset must be a non-negative whole number.", 422);
  }
  const boundedLimit = Math.min(Math.max(limit, 1), 100);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const rows = await tx.commissionLedger.findMany({
      where: {
        ...(opts.from || opts.to
          ? { createdAt: { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lte: opts.to } : {}) } }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: boundedLimit,
      skip: offset,
      include: { worker: { select: { displayName: true } } },
    });

    const bookings = await tx.booking.findMany({
      where: { id: { in: rows.map((row) => row.bookingId) } },
      select: { id: true, bookingNo: true, completedAt: true },
    });
    const bookingById = new Map(bookings.map((booking) => [booking.id, booking]));
    const adjustments = await tx.commissionAdjustment.groupBy({
      by: ["bookingId"],
      where: { bookingId: { in: rows.map((row) => row.bookingId) } },
      _sum: { amountPaisa: true },
    });
    const adjusted = new Map(adjustments.map((row) => [row.bookingId, row._sum.amountPaisa ?? 0]));

    return rows.map((row) => ({
      id: row.id,
      bookingId: row.bookingId,
      bookingNo: bookingById.get(row.bookingId)?.bookingNo ?? "—",
      workerName: row.worker.displayName,
      grossPaisa: row.grossPaisa,
      commissionPaisa: row.commissionPaisa,
      adjustmentPaisa: adjusted.get(row.bookingId) ?? 0,
      isSettled: row.isSettled,
      settledAt: row.settledAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      completedAt: bookingById.get(row.bookingId)?.completedAt?.toISOString() ?? null,
    }));
  });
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
  if (!Number.isSafeInteger(limit)) {
    throw new AppError("VALIDATION", "limit must be a whole number.", 422);
  }
  const bounded = Math.min(Math.max(limit, 1), 500);
  const rows = await getPrisma().settlement.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: bounded,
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
      discountPaisa: true,
      commissionBps: true,
      paymentMethod: true,
      worker: { select: { displayName: true } },
      company: { select: { billingMode: true } },
      ledger: {
        select: { grossPaisa: true, commissionPaisa: true, isSettled: true, settlementKind: true },
      },
      adjustments: { select: { amountPaisa: true } },
    },
  });

  const payouts = new Map<string, WeeklyPayout>();
  for (const row of rows) {
    if (!row.workerId) continue;
    const kind =
      (row.ledger?.settlementKind as string | null | undefined) ??
      (row.company?.billingMode === "MONTHLY" ? "PAYOUT" : "COLLECTION");
    // Outstanding payouts only: settled rows and unpaid collections are out.
    if (row.ledger?.isSettled) continue;
    if (row.ledger && kind === "COLLECTION") continue;

    // Gross from the ledger (already net of discount); fallback for legacy rows.
    const grossPaisa =
      row.ledger?.grossPaisa ?? Math.max(0, row.estimatePaisa - row.discountPaisa);
    const adjustment = row.adjustments.reduce((sum, entry) => sum + entry.amountPaisa, 0);
    const commission = signedEffectiveCommissionPaisa(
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
    if (row.paymentMethod === "ESEWA" || row.paymentMethod === "KHALTI") current.onlineJobs += 1;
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
  // Same Nepal-midnight window as the weekly report.
  const since = nepalInstant(nepalDateKey(new Date(Date.now() - (bounded - 1) * 24 * 60 * 60_000)), 0);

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
      ledger: { select: { grossPaisa: true, commissionPaisa: true } },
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
    const grossPaisa =
      booking.ledger?.grossPaisa ?? Math.max(0, booking.estimatePaisa - booking.discountPaisa);
    const adjustment = booking.adjustments.reduce((sum, entry) => sum + entry.amountPaisa, 0);
    const commission = signedEffectiveCommissionPaisa(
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
  idempotencyKey: string;
  actorRoles?: Role[];
}): Promise<{ id: string; amountPaisa: number; rows: number; replayed?: boolean }> {
  if (!input.idempotencyKey?.trim()) {
    throw new AppError("VALIDATION", "Send an Idempotency-Key header.", 400);
  }
  assertFinanceSettle(input.actorRoles);
  const prisma = getPrisma();

  const findReplay = async () => {
    const row = await prisma.settlement.findFirst({
      where: { idempotencyKey: input.idempotencyKey },
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { lines: true } } },
    });
    if (!row) return null;
    if (
      row.workerId !== input.workerId ||
      row.amountPaisa !== input.amountPaisa ||
      row.note !== input.note
    ) {
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    return { id: row.id, amountPaisa: row.amountPaisa, rows: row._count.lines, replayed: true };
  };
  const replay = await findReplay();
  if (replay) return replay;

  try {
    return await prisma.$transaction(async (tx) => {
      const worker = await tx.workerProfile.findUnique({
        where: { id: input.workerId },
        select: { id: true, displayName: true },
      });
      if (!worker) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);

      // Lock the open rows so two settlements cannot claim the same commission.
      const open = await tx.$queryRaw<
        { id: string; bookingId: string; grossPaisa: number; commissionPaisa: number; createdAt: Date }[]
      >`
        SELECT l.id, l."bookingId", l."grossPaisa", l."commissionPaisa", l."createdAt"
        FROM commission_ledger l
        JOIN bookings b ON b.id = l."bookingId"
        LEFT JOIN companies c ON c.id = b."companyId"
        WHERE l."workerId" = ${worker.id}
          AND l."isSettled" = false
          AND (l."settlementKind"::text = 'COLLECTION'
            OR (l."settlementKind" IS NULL AND (b."companyId" IS NULL OR c."billingMode"::text = 'CASH')))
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
      if (selection.totalPaisa <= 0) {
        throw new AppError("CONFLICT", "This pro has no open commission balance.", 409);
      }
      const lineTotal = selection.rows.reduce((sum, row) => sum + row.commissionPaisa, 0);
      if (lineTotal !== selection.totalPaisa || selection.rows.some((row) => row.commissionPaisa < 0)) {
        throw new AppError("CONFLICT", "Settlement lines do not match the open balance.", 409);
      }
      const now = new Date();
      const settlement = await tx.settlement.create({
        data: {
          kind: "COLLECTION",
          workerId: worker.id,
          amountPaisa: selection.totalPaisa,
          note: input.note,
          idempotencyKey: input.idempotencyKey,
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

      // Only rows carried by a settlement line are marked settled. Zero rows
      // outside the selection stay open: BLOCKED-schema, no disposition column.
      const settledIds = selection.rows.map((row) => row.id);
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
  } catch (error) {
    if (isUniqueViolation(error)) {
      const found = await findReplay();
      if (found) return found;
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    throw error;
  }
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
  idempotencyKey?: string;
  actorRoles?: Role[];
}): Promise<{ bookingId: string; amountPaisa: number; adjustmentId: string }> {
  if (!Number.isSafeInteger(input.amountPaisa) || input.amountPaisa === 0) {
    throw new AppError("VALIDATION", "Give a non-zero adjustment amount.", 422);
  }
  const reason = input.reason.trim();
  if (reason.length < 5) {
    throw new AppError("VALIDATION", "Give a reason of at least 5 characters.", 422);
  }
  assertFinanceSettle(input.actorRoles);
  const prisma = getPrisma();

  const requestHash = `${input.bookingId}:${input.amountPaisa}:${reason}`;
  const findReplay = async () => {
    if (!input.idempotencyKey) return null;
    const row = await prisma.idempotencyKey.findUnique({
      where: { userId_key: { userId: input.actorUserId, key: input.idempotencyKey } },
      select: { userId: true, requestHash: true, response: true, expiresAt: true },
    });
    if (!row) return null;
    if (row.expiresAt <= new Date()) {
      await prisma.idempotencyKey.deleteMany({
        where: { key: input.idempotencyKey, expiresAt: { lte: new Date() } },
      });
      return null;
    }
    if (row.userId !== input.actorUserId || row.requestHash !== requestHash || !row.response) {
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    return row.response as unknown as { bookingId: string; amountPaisa: number; adjustmentId: string };
  };
  const replay = await findReplay();
  if (replay) return replay;

  try {
    return await prisma.$transaction(async (tx) => {
      const lockedBooking = await tx.$queryRaw<{ id: string; bookingNo: string }[]>`
        SELECT id, "bookingNo" FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
      `;
      if (!lockedBooking[0]) {
        throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
      }

      const lockedLedger = await tx.$queryRaw<
        {
          id: string;
          workerId: string;
          grossPaisa: number;
          commissionPaisa: number;
          isSettled: boolean;
        }[]
      >`
        SELECT id, "workerId", "grossPaisa", "commissionPaisa", "isSettled"
        FROM commission_ledger WHERE "bookingId" = ${input.bookingId} FOR UPDATE
      `;
      const ledger = lockedLedger[0];
      if (!ledger) {
        throw new AppError("CONFLICT", "That booking has no pro ledger to adjust.", 409);
      }
      if (ledger.isSettled) {
        throw new AppError("CONFLICT", "That commission is already settled.", 409);
      }

      const existing = await tx.commissionAdjustment.aggregate({
        where: { bookingId: input.bookingId },
        _sum: { amountPaisa: true },
      });
      const bounds = checkManualAdjustmentBounds({
        amountPaisa: input.amountPaisa,
        commissionPaisa: ledger.commissionPaisa,
        grossPaisa: ledger.grossPaisa,
        existingAdjustmentPaisa: existing._sum.amountPaisa ?? 0,
      });

      const adjustment = await tx.commissionAdjustment.create({
        data: {
          workerId: ledger.workerId,
          bookingId: input.bookingId,
          amountPaisa: input.amountPaisa,
          reason,
        },
        select: { id: true },
      });

      const response = {
        bookingId: input.bookingId,
        amountPaisa: input.amountPaisa,
        adjustmentId: adjustment.id,
      };
      if (input.idempotencyKey) {
        await tx.idempotencyKey.create({
          data: {
            key: input.idempotencyKey,
            userId: input.actorUserId,
            endpoint: "POST /api/v1/admin/finance/adjustments",
            requestHash,
            response,
            expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          },
        });
      }

      await writeAudit(tx, {
        actorUserId: input.actorUserId,
        action: "SETTLEMENT_CREATE",
        entityType: "commission_adjustment",
        entityId: adjustment.id,
        reason,
        metadata: {
          bookingId: input.bookingId,
          bookingNo: lockedBooking[0].bookingNo,
          workerId: ledger.workerId,
          ledgerId: ledger.id,
          amountPaisa: input.amountPaisa,
          manual: true,
          grossPaisa: ledger.grossPaisa,
          commissionBeforePaisa: bounds.effectiveBeforePaisa,
          commissionAfterPaisa: bounds.effectiveAfterPaisa,
        },
      });

      return response;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const found = await findReplay();
      if (found) return found;
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    throw error;
  }
}
