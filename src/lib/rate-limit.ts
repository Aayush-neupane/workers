/**
 * Fixed-window rate limiter for a single PM2 instance. OTP daily caps also
 * count rows in `otp_codes`, so a restart cannot reset the expensive limits.
 */
export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
};

type Entry = { count: number; resetAt: number };

export class FixedWindowLimiter {
  private entries = new Map<string, Entry>();
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  check(key: string, limit: number, windowMs: number): RateLimitResult {
    const current = this.now();
    const existing = this.entries.get(key);

    if (!existing || existing.resetAt <= current) {
      this.entries.set(key, { count: 1, resetAt: current + windowMs });
      this.prune(current);
      return { allowed: true, remaining: limit - 1, retryAfterMs: 0 };
    }

    if (existing.count >= limit) {
      return { allowed: false, remaining: 0, retryAfterMs: existing.resetAt - current };
    }

    existing.count += 1;
    return { allowed: true, remaining: limit - existing.count, retryAfterMs: 0 };
  }

  reset(): void {
    this.entries.clear();
  }

  private prune(current: number): void {
    if (this.entries.size < 5_000) return;
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= current) this.entries.delete(key);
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
