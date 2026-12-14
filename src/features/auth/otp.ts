import "server-only";
import type { OtpPurpose } from "@prisma/client";
import { generateOtpCode, hashOtpCode, verifyOtpCode } from "@/lib/crypto";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { LIMITS, limiter } from "@/lib/rate-limit";
import { getSmsDriver, otpMessage } from "@/lib/sms";
import { normalizePhone } from "@/features/auth/phone";
import { resolveOtpIntent, type OtpIntent } from "@/features/auth/otp-intent";
import { ipHashOf } from "@/features/auth/session";

export { normalizePhone };

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_MS = 60_000;
/** DB-backed failed-verification budget per phone+purpose over an hour. */
export const OTP_VERIFY_PHONE_HOUR_MAX = 15;

export type OtpRequestResult =
  | { ok: true }
  | { ok: false; code: "RATE_LIMITED"; retryAfterMs: number }
  | { ok: false; code: "SEND_FAILED"; retryAfterMs: number };

export type OtpVerifyResult =
  | { ok: true; userId: string }
  | {
      ok: false;
      code: "INVALID_CODE" | "RATE_LIMITED" | "ACCOUNT_EXISTS" | "ACCOUNT_NOT_FOUND";
    };

function hourAgo(now: Date): Date {
  return new Date(now.getTime() - 60 * 60_000);
}

function dayAgo(now: Date): Date {
  return new Date(now.getTime() - 24 * 60 * 60_000);
}

/**
 * Sends an OTP. The response is the same whether or not the phone is
 * registered, so the endpoint cannot be used to enumerate accounts.
 * Count-check, invalidation of prior unconsumed codes for the same
 * phone+purpose, and creation run in one transaction behind a per-phone
 * advisory lock, so bursts cannot slip past the database caps.
 */
export async function requestOtp(input: {
  phone: string;
  purpose?: OtpPurpose;
  userId?: string | null;
  ip?: string | null;
}): Promise<OtpRequestResult> {
  const phone = input.phone;
  const purpose = input.purpose ?? "LOGIN";
  const now = new Date();
  const ipHash = ipHashOf(input.ip);
  // Never skip the IP bucket when the client IP is unknown.
  const ipKey = ipHash ?? "unknown";

  const burst = limiter.check(`otp:burst:${phone}`, LIMITS.otpPerPhoneBurst.limit, LIMITS.otpPerPhoneBurst.windowMs);
  if (!burst.allowed) return { ok: false, code: "RATE_LIMITED", retryAfterMs: burst.retryAfterMs };

  const ipLimit = limiter.check(
    `otp:ip:${ipKey}`,
    LIMITS.otpPerIpHour.limit,
    LIMITS.otpPerIpHour.windowMs,
  );
  if (!ipLimit.allowed) return { ok: false, code: "RATE_LIMITED", retryAfterMs: ipLimit.retryAfterMs };

  const prisma = getPrisma();
  const code = generateOtpCode();

  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"otp:" + phone + ":" + purpose}))`;

    const [lastHour, lastDay] = await Promise.all([
      tx.otpCode.count({ where: { phone, createdAt: { gte: hourAgo(now) } } }),
      tx.otpCode.count({ where: { phone, createdAt: { gte: dayAgo(now) } } }),
    ]);
    if (lastHour >= LIMITS.otpPerPhoneHour.limit || lastDay >= 10) {
      return null;
    }

    await tx.otpCode.updateMany({
      where: { phone, purpose, consumedAt: null },
      data: { consumedAt: now },
    });

    return tx.otpCode.create({
      data: {
        phone,
        purpose,
        ...(input.userId ? { userId: input.userId } : {}),
        codeHash: hashOtpCode(code),
        expiresAt: new Date(now.getTime() + OTP_TTL_MS),
        ipHash,
      },
      select: { id: true },
    });
  });

  if (!created) {
    return { ok: false, code: "RATE_LIMITED", retryAfterMs: 60 * 60_000 };
  }

  try {
    await getSmsDriver().send({ to: phone, body: otpMessage(code) });
  } catch {
    // The code never reached the phone: kill the row so it cannot be used
    // or counted, and fail neutrally (no code/phone/SMS body in logs).
    await prisma.otpCode.delete({ where: { id: created.id } }).catch(() => undefined);
    createLogger("otp").error("otp.send_failed", { outcome: "row_deleted" });
    return { ok: false, code: "SEND_FAILED", retryAfterMs: 60_000 };
  }

  return { ok: true };
}

/**
 * Verifies an OTP, creating the user on first sign-in (signup and sign-in
 * are the same step). Every non-rate-limit failure returns the same
 * INVALID_CODE so callers cannot tell missing/expired/exhausted/wrong
 * apart. A correct code is claimed atomically before any session-worthy
 * outcome, so even a suspended account's code is consumed.
 */
export async function verifyOtp(input: {
  phone: string;
  code: string;
  purpose?: OtpPurpose;
  intent?: OtpIntent;
  userId?: string | null;
  ip?: string | null;
}): Promise<OtpVerifyResult> {
  const purpose = input.purpose ?? "LOGIN";
  const ipHash = ipHashOf(input.ip);
  const ipKey = ipHash ?? "unknown";

  const ipLimit = limiter.check(
    `otp:verify:${ipKey}`,
    LIMITS.otpVerifyPerIpHour.limit,
    LIMITS.otpVerifyPerIpHour.windowMs,
  );
  if (!ipLimit.allowed) return { ok: false, code: "RATE_LIMITED" };

  const phoneLimit = limiter.check(`otp:verify-phone:${input.phone}`, 10, 60 * 60_000);
  if (!phoneLimit.allowed) return { ok: false, code: "RATE_LIMITED" };

  const prisma = getPrisma();
  const now = new Date();

  // Database throttle: recent failed attempts across this phone's codes.
  const failed = await prisma.otpCode.aggregate({
    where: { phone: input.phone, purpose, createdAt: { gte: hourAgo(now) } },
    _sum: { attempts: true },
  });
  if ((failed._sum.attempts ?? 0) >= OTP_VERIFY_PHONE_HOUR_MAX) {
    return { ok: false, code: "INVALID_CODE" };
  }

  const otp = await prisma.otpCode.findFirst({
    where: {
      phone: input.phone,
      purpose,
      // PHONE_CHANGE codes are bound to the requesting account.
      ...(purpose === "PHONE_CHANGE" && input.userId ? { userId: input.userId } : {}),
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, codeHash: true, expiresAt: true, attempts: true, maxAttempts: true },
  });

  if (!otp || otp.expiresAt.getTime() <= now.getTime() || otp.attempts >= otp.maxAttempts) {
    return { ok: false, code: "INVALID_CODE" };
  }

  if (!verifyOtpCode(input.code, otp.codeHash)) {
    await prisma.otpCode.updateMany({
      where: { id: otp.id, consumedAt: null, attempts: { lt: otp.maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, code: "INVALID_CODE" };
  }

  // Atomic claim: exactly one caller may consume this code.
  const claimed = await prisma.otpCode.updateMany({
    where: { id: otp.id, consumedAt: null, attempts: { lt: otp.maxAttempts } },
    data: { consumedAt: now, attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return { ok: false, code: "INVALID_CODE" };

  // Explicit Log in / Sign up modes: phone ownership is already proven by
  // the claimed code, so naming the outcome cannot be used to enumerate
  // accounts. The consumed code is gone either way — the client switches
  // mode and requests a fresh one.
  const existedBefore = await prisma.user.findUnique({
    where: { phone: input.phone },
    select: { id: true },
  });
  const gate = resolveOtpIntent(Boolean(existedBefore), input.intent);
  if (gate === "account_exists") return { ok: false, code: "ACCOUNT_EXISTS" };
  if (gate === "account_not_found") return { ok: false, code: "ACCOUNT_NOT_FOUND" };

  const user = await prisma.user.upsert({
    where: { phone: input.phone },
    update: { phoneVerifiedAt: now },
    create: {
      phone: input.phone,
      phoneVerifiedAt: now,
      roles: { create: { role: "CUSTOMER" } },
    },
    select: { id: true, isActive: true },
  });

  // The code is already consumed/charged above; a suspended account still
  // gets the uniform invalid-code answer.
  if (!user.isActive) return { ok: false, code: "INVALID_CODE" };

  return { ok: true, userId: user.id };
}
