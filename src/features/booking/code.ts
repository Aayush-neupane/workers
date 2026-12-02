import "server-only";
import { randomInt } from "node:crypto";
import { hashOtpCode, sha256Hex, verifyOtpCode } from "@/lib/crypto";

/**
 * The completion code is shared by the customer and typed by the worker when
 * the job is finished. It is generated once, stored only as a hash, and
 * returned exactly once (at creation) so the customer can see it.
 */
export function generateCompletionCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashCompletionCode(code: string): string {
  return hashOtpCode(code);
}

export function verifyCompletionCode(code: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  return verifyOtpCode(code, storedHash);
}

/** Stable fingerprint for idempotent bookkeeping. */
export function requestFingerprint(payload: unknown): string {
  return sha256Hex(JSON.stringify(payload));
}
