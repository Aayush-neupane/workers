import { nepalDateKey } from "../../lib/time.ts";

/** Same-day dispatch costs 25% more, and commission follows the total. */
export const SAME_DAY_SURCHARGE_BPS = 2500;
/** A same-day job cannot wait 15 minutes per offer; the slot is hours away. */
export const SAME_DAY_OFFER_MINUTES = 5;

export function sameDaySurchargePaisa(basePricePaisa: number): number {
  return Math.round((basePricePaisa * SAME_DAY_SURCHARGE_BPS) / 10_000);
}

/** Only a slot later today can carry the emergency surcharge. */
export function isSameDaySlot(slotStart: Date, now: Date): boolean {
  return nepalDateKey(slotStart) === nepalDateKey(now);
}
