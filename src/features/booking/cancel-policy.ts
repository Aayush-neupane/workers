import { LIMITS } from "../../lib/rate-limit.ts";

/** Owner-side cancel abuse guard: at most 5 customer cancels per rolling 24h.
 * Admin and support cancels are exempt. Counted from booking events in the DB,
 * so restarts and extra instances cannot reset it. */
export function customerCancelBlocked(recentCancels: number): boolean {
  return recentCancels >= LIMITS.cancelPerDay.limit;
}

export function cancelWindowStart(now = Date.now()): Date {
  return new Date(now - LIMITS.cancelPerDay.windowMs);
}
