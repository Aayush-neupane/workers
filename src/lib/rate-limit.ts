/**
 * Sliding-window-log rate limiter for a single PM2 instance. OTP daily caps
 * also count rows in `otp_codes`, so a restart cannot reset the expensive
 * limits.
 *
 * A fixed window would allow 2x the limit across a window boundary (limit
 * hits at the end of one window plus a full limit at the start of the
 * next); the sliding log counts hits in the trailing window instead, so
 * the burst stays at `limit`. Memory per key is bounded by `limit` hits.
 */
export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
};

type Entry = { hits: number[] };

const MAX_ENTRIES = 10_000;

export class FixedWindowLimiter {
  private entries = new Map<string, Entry>();
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  check(key: string, limit: number, windowMs: number): RateLimitResult {
    const current = this.now();

    // A non-positive limit denies everything.
    if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(windowMs) || windowMs <= 0) {
      const existing = this.entries.get(key);
      const retryAfterMs = existing ? Math.max(0, this.oldestRetryMs(existing, current, windowMs)) : 0;
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    let entry = this.entries.get(key);
    if (!entry) {
      entry = { hits: [] };
      this.entries.set(key, entry);
      this.boundSize(current, windowMs);
    }

    const cutoff = current - windowMs;
    entry.hits = entry.hits.filter((hit) => hit > cutoff);

    if (entry.hits.length >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(0, (entry.hits[0] ?? current) + windowMs - current),
      };
    }

    entry.hits.push(current);
    return { allowed: true, remaining: limit - entry.hits.length, retryAfterMs: 0 };
  }

  reset(): void {
    this.entries.clear();
  }

  private oldestRetryMs(entry: Entry, current: number, windowMs: number): number {
    const oldest = entry.hits[0];
    return oldest === undefined ? 0 : Math.max(0, oldest + windowMs - current);
  }

  /** Evict expired entries first, then oldest-inserted, once past the cap. */
  private boundSize(current: number, windowMs: number): void {
    if (this.entries.size <= MAX_ENTRIES) return;
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= MAX_ENTRIES) return;
      const newest = entry.hits[entry.hits.length - 1];
      if (newest === undefined || newest <= current - windowMs) this.entries.delete(key);
    }
    while (this.entries.size > MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (oldest === undefined) return;
      this.entries.delete(oldest);
    }
  }
}

export const limiter = new FixedWindowLimiter();

export const LIMITS = {
  otpPerPhoneBurst: { limit: 1, windowMs: 60_000 },
  otpPerPhoneHour: { limit: 5, windowMs: 60 * 60_000 },
  otpPerIpHour: { limit: 20, windowMs: 60 * 60_000 },
  otpVerifyPerIpHour: { limit: 20, windowMs: 60 * 60_000 },
  loginPerIpHour: { limit: 20, windowMs: 60 * 60_000 },
  generalApi: { limit: 120, windowMs: 60_000 },
  adminApi: { limit: 300, windowMs: 60_000 },
  bookingCreate: { limit: 5, windowMs: 60 * 60_000 },
  /** DB-backed abuse guard, not the in-process limiter: owner cancels per 24h. */
  cancelPerDay: { limit: 5, windowMs: 24 * 60 * 60_000 },
  supportTicket: { limit: 5, windowMs: 60 * 60_000 },
  paymentInitiate: { limit: 10, windowMs: 60 * 60_000 },
  webhook: { limit: 120, windowMs: 60 * 60_000 },
} as const;
