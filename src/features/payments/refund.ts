/**
 * A refund returns gross money to the customer, so the platform's commission
 * is reduced by the same ratio. Rounded once, capped at what is still owed.
 *
 * Cumulative mode (preferred): commission is rounded on the cumulative
 * refunded amount, so three 3-paisa refunds at 15% claw back exactly the
 * commission on 9 paisa (1) instead of rounding each slice to 0. The final
 * slice of a full refund takes all remaining commission.
 */
export function refundCommissionPaisa(input: {
  refundPaisa: number;
  commissionBps: number;
  remainingCommissionPaisa: number;
  /** Gross already refunded before this refund (cumulative mode). */
  alreadyRefundedPaisa?: number;
  /** Commission already clawed back by earlier refunds (cumulative mode). */
  alreadyClawedPaisa?: number;
  /** Full payment amount; reaching it zeroes the remaining commission. */
  totalRefundablePaisa?: number;
}): number {
  if (input.refundPaisa <= 0 || input.remainingCommissionPaisa <= 0) return 0;
  if (
    !Number.isSafeInteger(input.refundPaisa) ||
    !Number.isSafeInteger(input.commissionBps) ||
    !Number.isSafeInteger(input.remainingCommissionPaisa)
  ) {
    return 0;
  }

  if (input.alreadyRefundedPaisa !== undefined) {
    const cumulativePaisa = input.alreadyRefundedPaisa + input.refundPaisa;
    if (
      input.totalRefundablePaisa !== undefined &&
      cumulativePaisa >= input.totalRefundablePaisa
    ) {
      return input.remainingCommissionPaisa;
    }
    const target =
      Math.round((cumulativePaisa * input.commissionBps) / 10_000) -
      (input.alreadyClawedPaisa ??
        Math.round((input.alreadyRefundedPaisa * input.commissionBps) / 10_000));
    return Math.max(0, Math.min(target, input.remainingCommissionPaisa));
  }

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
