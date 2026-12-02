import "server-only";
import { decryptString, encryptString } from "@/lib/crypto";
import { getPrisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/lib/totp";

function secret(): string {
  const value = getEnv().AUTH_SECRET;
  if (!value) throw new AppError("INTERNAL", "AUTH_SECRET is not configured.", 500);
  return value;
}

/**
 * Starts TOTP setup for an admin. The secret is encrypted at rest and the
 * plain value is returned once, for the authenticator app.
 */
export async function beginMfaSetup(userId: string): Promise<{ secret: string; uri: string }> {
  const plainSecret = generateTotpSecret();
  await getPrisma().user.update({
    where: { id: userId },
    data: { mfaSecret: encryptString(plainSecret, secretKey()), mfaEnabledAt: null },
  });

  return {
    secret: plainSecret,
    uri: otpauthUri({ secret: plainSecret, account: `admin:${userId}`, issuer: "Sajilo Damak" }),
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

/** True when the admin has an enabled second factor and the token matches. */
export async function verifyMfa(userId: string, token: string): Promise<boolean> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { mfaSecret: true, mfaEnabledAt: true },
  });

  if (!user?.mfaSecret || !user.mfaEnabledAt) return false;
  return verifyTotp(decryptString(user.mfaSecret, secretKey()), token);
}
