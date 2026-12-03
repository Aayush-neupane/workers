/** Loyalty rules. One point per NPR 100 spent; 100 points = Rs 50 off. */
export const POINTS_PER_NPR100 = 1;
export const REDEEM_POINTS = 100;
export const REDEEM_DISCOUNT_PAISA = 5000;
export const REFERRAL_BONUS_POINTS = 50;

export function pointsFor(totalPaisa: number): number {
  if (!Number.isInteger(totalPaisa) || totalPaisa < 0) throw new Error("bad amount");
  return Math.floor(totalPaisa / 10_000) * POINTS_PER_NPR100;
}

export function discountForPoints(balance: number, pricePaisa: number): number {
  if (balance < REDEEM_POINTS) return 0;
  return Math.min(REDEEM_DISCOUNT_PAISA, pricePaisa);
}
