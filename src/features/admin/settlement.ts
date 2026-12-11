import { AppError } from "../../lib/errors.ts";
import { formatNpr } from "../../lib/money.ts";

export type LedgerRow = {
  id: string;
  commissionPaisa: number;
  createdAt: Date;
};

export type SettlementSelection = {
  rows: LedgerRow[];
  totalPaisa: number;
};

export function openBalancePaisa(rows: readonly LedgerRow[]): number {
  return rows.reduce((sum, row) => sum + row.commissionPaisa, 0);
}

/** A refund adjustment can reduce a ledger row to zero but never below it. */
export function effectiveCommissionPaisa(
  commissionPaisa: number,
  adjustmentPaisa: number,
): number {
  return Math.max(0, commissionPaisa + adjustmentPaisa);
}

/**
 * A monthly-company job is paid by the platform, not collected in cash. The
 * pro is owed the gross price minus the effective commission.
 */
export function payoutNetPaisa(
  grossPaisa: number,
  commissionPaisa: number,
  adjustmentPaisa: number,
): number {
  return Math.max(0, grossPaisa - effectiveCommissionPaisa(commissionPaisa, adjustmentPaisa));
}

/**
 * FIFO settlement against whole ledger rows, oldest first. The amount may not
 * exceed the open balance and must land on a row boundary, so no ledger row is
 * ever part-settled or over-settled.
 */
export function selectFifoSettlement(
  rows: readonly LedgerRow[],
  amountPaisa: number,
): SettlementSelection {
  if (!Number.isInteger(amountPaisa) || amountPaisa <= 0) {
    throw new AppError("VALIDATION", "Enter a settlement amount above zero.", 422, {
      amountPaisa: ["Enter an amount above zero."],
    });
  }

  const ordered = [...rows].sort(
    (left, right) => left.createdAt.getTime() - right.createdAt.getTime() || left.id.localeCompare(right.id),
  );
  const balance = openBalancePaisa(ordered);

  if (balance === 0) {
    throw new AppError("CONFLICT", "This pro has no open commission balance.", 409);
  }
  if (amountPaisa > balance) {
    throw new AppError(
      "VALIDATION",
      `A settlement cannot exceed the open balance of ${formatNpr(balance)}.`,
      422,
      { amountPaisa: ["That is more than the open balance."] },
    );
  }

  const selected: LedgerRow[] = [];
  let remaining = amountPaisa;
  for (const row of ordered) {
    if (remaining === 0) break;
    if (row.commissionPaisa > remaining) {
      const boundary = amountPaisa - remaining + row.commissionPaisa;
      throw new AppError(
        "VALIDATION",
        `Settle whole ledger rows only. The next valid amount is ${formatNpr(boundary)}.`,
        422,
        { amountPaisa: ["Settle whole ledger rows."] },
      );
    }
    selected.push(row);
    remaining -= row.commissionPaisa;
  }

  return { rows: selected, totalPaisa: amountPaisa };
}
