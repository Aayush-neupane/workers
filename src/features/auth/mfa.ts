import "server-only";
import { decryptString, encryptString } from "@/lib/crypto";
import { getPrisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/lib/totp";

function secret(): string {
  return getEnv().AUTH_SECRET;
}

const MFA_TICKET_MS = 5 * 60_000;
export const MFA_COOKIE = "sd_mfa_pending";

export function mfaCookieOptions() {
  return {
    httpOnly: true as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: MFA_TICKET_MS / 1000,
  };
}

export function clearedMfaCookieOptions() {
  return { ...mfaCookieOptions(), maxAge: 0 };
}

/** Short-lived proof that the first factor passed. */
export function sealMfaTicket(input: { userId: string; next?: string | null }): string {
  return encryptString(
    JSON.stringify({ userId: input.userId, next: input.next ?? null, exp: Date.now() + MFA_TICKET_MS }),
    secret(),
  );
}

export function openMfaTicket(sealed: string): { userId: string; next: string | null } {
  let parsed: { userId?: unknown; next?: unknown; exp?: unknown } | null = null;
  try {
    parsed = JSON.parse(decryptString(sealed, secret())) as {
      userId?: unknown;
      next?: unknown;
      exp?: unknown;
    };
  } catch {
    parsed = null;
  }
  if (
    !parsed ||
    typeof parsed.userId !== "string" ||
    typeof parsed.exp !== "number" ||
    parsed.exp <= Date.now()
  ) {
    throw new AppError("UNAUTHORIZED", "That sign-in step expired. Start again.", 401);
  }
  return {
    userId: parsed.userId,
    next: typeof parsed.next === "string" ? parsed.next : null,
  };
}

/** True once the user has confirmed a second factor. */
export async function mfaRequired(userId: string): Promise<boolean> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { mfaEnabledAt: true },
  });
  return Boolean(user?.mfaEnabledAt);
}

/** Settings page state: has this admin finished TOTP setup? */
export async function isMfaEnabled(userId: string): Promise<boolean> {
  return mfaRequired(userId);
}

/**
 * Starts TOTP setup for an office account (support, verification or admin).
 * The secret is encrypted at rest and the plain value is returned once, for
 * the authenticator app.
 */
export async function beginMfaSetup(userId: string): Promise<{ secret: string; uri: string }> {
  const plainSecret = generateTotpSecret();
  await getPrisma().user.update({
    where: { id: userId },
    data: { mfaSecret: encryptString(plainSecret, secretKey()), mfaEnabledAt: null },
  });

  return {
    secret: plainSecret,
    uri: otpauthUri({ secret: plainSecret, account: `admin:${userId}`, issuer: "Sajilo DMK" }),
  };
}

function secretKey(): string {
  return secret();
}

export async function confirmMfa(userId: string, token: string): Promise<void> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { mfaSecret: true },
  });

  if (!user?.mfaSecret) {
    throw new AppError("CONFLICT", "Start MFA setup first.", 409);
  }

  const plain = decryptString(user.mfaSecret, secretKey());
  if (!verifyTotp(plain, token)) {
    throw new AppError("VALIDATION", "That code is not valid.", 422, { token: ["That code is not valid."] });
  }

  await getPrisma().user.update({
    where: { id: userId },
    data: { mfaEnabledAt: new Date() },
  });
}

/** True when the office account has an enabled second factor and the token matches. */
export async function verifyMfa(userId: string, token: string): Promise<boolean> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { mfaSecret: true, mfaEnabledAt: true },
  });

  if (!user?.mfaSecret || !user.mfaEnabledAt) return false;
  return verifyTotp(decryptString(user.mfaSecret, secretKey()), token);
}
