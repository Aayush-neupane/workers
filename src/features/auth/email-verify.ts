import { constantTimeEqual, randomToken, sha256Hex } from "../../lib/crypto.ts";

/** Pure email-verification token helpers (no DB), shared by profile + route + tests. */

export const EMAIL_VERIFY_TTL_MS = 30 * 60_000;

export function hashEmailVerifyToken(token: string): string {
  return sha256Hex(token);
}

/** High-entropy token for the emailed link; only its SHA-256 hash is stored. */
export function createEmailVerifyToken(now: Date = new Date()): {
  token: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const token = randomToken(32);
  return {
    token,
    tokenHash: hashEmailVerifyToken(token),
    expiresAt: new Date(now.getTime() + EMAIL_VERIFY_TTL_MS),
  };
}

/** Constant-time hash compare plus expiry; empty/missing values never pass. */
export function isEmailVerifyTokenCurrent(
  input: { token: string; storedHash: string | null | undefined; expiresAt: Date | null | undefined },
  now: Date = new Date(),
): boolean {
  if (!input.token || !input.storedHash || !input.expiresAt) return false;
  if (input.expiresAt.getTime() <= now.getTime()) return false;
  return constantTimeEqual(hashEmailVerifyToken(input.token), input.storedHash);
}

export function emailVerifyPath(token: string): string {
  return `/api/v1/auth/email/verify?token=${encodeURIComponent(token)}`;
}
