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

/** Signed effective commission for reporting: over-clawed rows stay negative. */
export function signedEffectiveCommissionPaisa(
  commissionPaisa: number,
  adjustmentPaisa: number,
): number {
  if (!Number.isSafeInteger(commissionPaisa) || !Number.isSafeInteger(adjustmentPaisa)) {
    throw new AppError("VALIDATION", "Money amounts must be whole paisa.", 422);
  }
  return commissionPaisa + adjustmentPaisa;
}

/**
 * Bounds for a manual adjustment against one ledger row. A negative move may
 * never claw back more than the original commission; a positive move may not
 * exceed the job gross, nor push effective commission above it.
 */
export function checkManualAdjustmentBounds(input: {
  amountPaisa: number;
  commissionPaisa: number;
  grossPaisa: number;
  existingAdjustmentPaisa: number;
}): { effectiveBeforePaisa: number; effectiveAfterPaisa: number } {
  const amounts = [
    input.amountPaisa,
    input.commissionPaisa,
    input.grossPaisa,
    input.existingAdjustmentPaisa,
  ];
  if (!amounts.every((value) => Number.isSafeInteger(value))) {
    throw new AppError("VALIDATION", "Money amounts must be whole paisa.", 422);
  }
  if (input.amountPaisa === 0) {
    throw new AppError("VALIDATION", "Give a non-zero adjustment amount.", 422);
  }
  if (input.grossPaisa < 0 || input.commissionPaisa < 0) {
    throw new AppError("CONFLICT", "Ledger amounts are invalid.", 409);
  }

  const effectiveBeforePaisa = signedEffectiveCommissionPaisa(
    input.commissionPaisa,
    input.existingAdjustmentPaisa,
  );
  const effectiveAfterPaisa = effectiveBeforePaisa + input.amountPaisa;

  if (input.amountPaisa < 0 && effectiveAfterPaisa < 0) {
    throw new AppError(
      "VALIDATION",
      "Adjustments cannot claw back more than the original commission.",
      422,
      { amountPaisa: ["That reduces commission below zero."] },
    );
  }
  if (input.amountPaisa > 0 && input.amountPaisa > input.grossPaisa) {
    throw new AppError("VALIDATION", "An adjustment cannot exceed the job gross.", 422, {
      amountPaisa: ["That is more than the job gross."],
    });
  }
  if (effectiveAfterPaisa > input.grossPaisa) {
    throw new AppError(
      "VALIDATION",
      "Effective commission cannot exceed the job gross.",
      422,
      { amountPaisa: ["That exceeds the job gross."] },
    );
  }

  return { effectiveBeforePaisa, effectiveAfterPaisa };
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
