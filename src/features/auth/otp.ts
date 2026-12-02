import "server-only";
import type { OtpPurpose } from "@prisma/client";
import {
  generateOtpCode,
  hashOtpCode,
  sha256Hex,
  verifyOtpCode,
} from "@/lib/crypto";
import { getPrisma } from "@/lib/db";
import { LIMITS, limiter } from "@/lib/rate-limit";
import { getSmsDriver, otpMessage } from "@/lib/sms";
import { normalizePhone } from "@/features/auth/phone";

export { normalizePhone };

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_MS = 60_000;

export type OtpRequestResult =
  | { ok: true }
  | { ok: false; code: "RATE_LIMITED"; retryAfterMs: number };

export type OtpVerifyResult =
  | { ok: true; userId: string }
  | { ok: false; code: "INVALID_CODE" | "EXPIRED" | "TOO_MANY_ATTEMPTS" | "RATE_LIMITED" };

function hourAgo(now: Date): Date {
  return new Date(now.getTime() - 60 * 60_000);
}

function dayAgo(now: Date): Date {
  return new Date(now.getTime() - 24 * 60 * 60_000);
}

/**
 * Sends an OTP. The response is the same whether or not the phone is
 * registered, so the endpoint cannot be used to enumerate accounts.
 */
export async function requestOtp(input: {
  phone: string;
  purpose?: OtpPurpose;
  ip?: string | null;
}): Promise<OtpRequestResult> {
  const phone = input.phone;
  const now = new Date();
  const ipHash = input.ip ? sha256Hex(input.ip) : null;

  const burst = limiter.check(`otp:burst:${phone}`, LIMITS.otpPerPhoneBurst.limit, LIMITS.otpPerPhoneBurst.windowMs);
  if (!burst.allowed) return { ok: false, code: "RATE_LIMITED", retryAfterMs: burst.retryAfterMs };

  if (ipHash) {
    const ipLimit = limiter.check(
      `otp:ip:${ipHash}`,
      LIMITS.otpPerIpHour.limit,
      LIMITS.otpPerIpHour.windowMs,
    );
    if (!ipLimit.allowed) return { ok: false, code: "RATE_LIMITED", retryAfterMs: ipLimit.retryAfterMs };
  }

  const prisma = getPrisma();

  // Database-backed caps survive a restart.
  const [lastHour, lastDay] = await Promise.all([
    prisma.otpCode.count({ where: { phone, createdAt: { gte: hourAgo(now) } } }),
    prisma.otpCode.count({ where: { phone, createdAt: { gte: dayAgo(now) } } }),
  ]);

  if (lastHour >= LIMITS.otpPerPhoneHour.limit || lastDay >= 10) {
    return { ok: false, code: "RATE_LIMITED", retryAfterMs: 60 * 60_000 };
  }

  const code = generateOtpCode();

  await prisma.otpCode.create({
    data: {
      phone,
      purpose: input.purpose ?? "LOGIN",
      codeHash: hashOtpCode(code),
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      ipHash,
    },
  });

  await getSmsDriver().send({ to: phone, body: otpMessage(code) });

  return { ok: true };
}

/**
 * Verifies an OTP, creating the user on first sign-in. Attempts are counted
 * on the row; five wrong tries invalidate the code.
 */
export async function verifyOtp(input: {
  phone: string;
  code: string;
  ip?: string | null;
}): Promise<OtpVerifyResult> {
  const ipHash = input.ip ? sha256Hex(input.ip) : null;

  if (ipHash) {
    const verifyLimit = limiter.check(
      `otp:verify:${ipHash}`,
      LIMITS.otpVerifyPerIpHour.limit,
      LIMITS.otpVerifyPerIpHour.windowMs,
    );
    if (!verifyLimit.allowed) {
      return { ok: false, code: "RATE_LIMITED" };
    }
  }

  const prisma = getPrisma();
  const now = new Date();

  const otp = await prisma.otpCode.findFirst({
    where: { phone: input.phone, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!otp) return { ok: false, code: "EXPIRED" };
  if (otp.expiresAt.getTime() <= now.getTime()) return { ok: false, code: "EXPIRED" };
  if (otp.attempts >= otp.maxAttempts) return { ok: false, code: "TOO_MANY_ATTEMPTS" };

  if (!verifyOtpCode(input.code, otp.codeHash)) {
    const updated = await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return {
      ok: false,
      code: updated.attempts >= updated.maxAttempts ? "TOO_MANY_ATTEMPTS" : "INVALID_CODE",
    };
  }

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

  if (!user.isActive) {
    return { ok: false, code: "INVALID_CODE" };
  }

  await prisma.otpCode.update({
    where: { id: otp.id },
    data: { consumedAt: now, attempts: otp.attempts + 1 },
  });

  return { ok: true, userId: user.id };
}
