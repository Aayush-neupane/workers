/**
 * A refund returns gross money to the customer, so the platform's commission
 * is reduced by the same ratio. Rounded once, capped at what is still owed.
 */
export function refundCommissionPaisa(input: {
  refundPaisa: number;
  commissionBps: number;
  remainingCommissionPaisa: number;
}): number {
  if (input.refundPaisa <= 0 || input.remainingCommissionPaisa <= 0) return 0;
  const proportional = Math.round((input.refundPaisa * input.commissionBps) / 10_000);
  return Math.max(0, Math.min(proportional, input.remainingCommissionPaisa));
}

/** Commission still owed after existing refund adjustments; never negative. */
export function remainingCommissionPaisa(
  commissionPaisa: number,
  adjustmentPaisa: number,
): number {
  return Math.max(0, commissionPaisa + adjustmentPaisa);
}
