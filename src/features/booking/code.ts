import "server-only";
import { randomInt } from "node:crypto";
import { decryptString, encryptString, hashOtpCode, sha256Hex, verifyOtpCode } from "@/lib/crypto";
import { getEnv } from "@/lib/env";

function secret(): string {
  const value = getEnv().AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not configured");
  return value;
}

/**
 * The completion code is shared by the customer and typed by the worker when
 * the job is finished. The hash verifies it; the encrypted copy lets the
 * customer reveal it once in the app. Nothing is sent by SMS.
 */
export function generateCompletionCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashCompletionCode(code: string): string {
  return hashOtpCode(code);
}

export function sealCompletionCode(code: string): string {
  return encryptString(code, secret());
}

export function openCompletionCode(payload: string): string {
  return decryptString(payload, secret());
}

export function verifyCompletionCode(code: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  return verifyOtpCode(code, storedHash);
}

/** Stable fingerprint for idempotent bookkeeping. */
export function requestFingerprint(payload: unknown): string {
  return sha256Hex(JSON.stringify(payload));
}
