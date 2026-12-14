/** Loyalty rules. One point per NPR 100 spent; 100 points = Rs 50 off. */
export const POINTS_PER_NPR100 = 1;
export const REDEEM_POINTS = 100;
export const REDEEM_DISCOUNT_PAISA = 5000;
export const REFERRAL_BONUS_POINTS = 50;

export function pointsFor(totalPaisa: number): number {
  if (!Number.isInteger(totalPaisa) || totalPaisa < 0) throw new Error("bad amount");
  return Math.floor(totalPaisa / 10_000) * POINTS_PER_NPR100;
}

/**
 * Reversal kinds are distinct per source kind so an earn reversal is never
 * skipped because a redeem reversal already exists. The DB enum only has
 * REVERSE today (see BLOCKED note in rewards.ts); this mapping is the
 * contract the schema change must implement.
 */
export function reversalKindFor(kind: "EARN" | "BONUS" | "REDEEM"): "REVERSE_EARN" | "REVERSE_REDEEM" {
  return kind === "REDEEM" ? "REVERSE_REDEEM" : "REVERSE_EARN";
}

export function discountForPoints(balance: number, pricePaisa: number): number {
  if (balance < REDEEM_POINTS) return 0;
  return Math.min(REDEEM_DISCOUNT_PAISA, pricePaisa);
}
