import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { assertSafeStorageKey } from "@/lib/storage-key";
import { randomToken } from "@/lib/crypto";

/**
 * Private object storage. Development writes under `.data/uploads`; the R2
 * driver lands with deployment. Nothing here is ever served publicly: reads
 * need a short-lived signed URL issued by an authorised route.
 */
export const UPLOAD_ROOT = process.env.STORAGE_DIR ?? join(process.cwd(), ".data", "uploads");
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function signingSecret(): string {
  const secret = getEnv().AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new AppError("INTERNAL", "AUTH_SECRET is not configured.", 500);
  }
  return secret;
}

export type UploadTicket = { key: string; token: string; expiresAt: Date };

/** Server-issued upload ticket; the token is bound to the key and expiry. */
export function createUploadTicket(input: { key: string; contentType: string; sizeBytes: number }): UploadTicket {
  if (!ALLOWED_UPLOAD_TYPES.includes(input.contentType)) {
    throw new AppError("VALIDATION", "Upload a JPEG, PNG, WebP or PDF file.", 422, {
      file: ["Upload a JPEG, PNG, WebP or PDF file."],
    });
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0 || input.sizeBytes > MAX_UPLOAD_BYTES) {
    throw new AppError("VALIDATION", "Files must be 5 MB or smaller.", 422, {
      file: ["Files must be 5 MB or smaller."],
    });
  }

  const expiresAt = new Date(Date.now() + 10 * 60_000);
  const signature = sign([input.key, input.contentType, String(input.sizeBytes), String(expiresAt.getTime())]);
  const token = `${expiresAt.getTime()}.${signature}`;
  return { key: input.key, token, expiresAt };
}

function sign(parts: string[]): string {
  return createHmac("sha256", signingSecret()).update(parts.join("|")).digest("base64url");
}

export function verifyUploadToken(input: {
  key: string;
  contentType: string;
  sizeBytes: number;
  token: string;
}): void {
  const [expiryPart, signature] = input.token.split(".");
  if (!expiryPart || !signature) throw new AppError("FORBIDDEN", "Invalid upload token.", 403);

  const expiresAt = Number(expiryPart);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    throw new AppError("FORBIDDEN", "That upload link expired.", 403);
  }

  const expected = sign([input.key, input.contentType, String(input.sizeBytes), expiryPart]);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    throw new AppError("FORBIDDEN", "Invalid upload token.", 403);
  }
}

export function documentKey(workerId: string, kind: string): string {
  return `kyc/${workerId}/${randomToken(8)}-${kind.toLowerCase()}.bin`;
}

/** Writes an object. Keys are generated server-side, never user supplied. */
export async function putObject(key: string, body: Uint8Array): Promise<void> {
  assertSafeStorageKey(key);
  // Object keys are runtime data, not build inputs; do not trace the project.
  const path = join(/*turbopackIgnore: true*/ UPLOAD_ROOT, key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
}

export async function readObject(key: string): Promise<Buffer> {
  assertSafeStorageKey(key);
  try {
    return await readFile(join(/*turbopackIgnore: true*/ UPLOAD_ROOT, key));
  } catch {
    throw new AppError("NOT_FOUND", "That file does not exist.", 404);
  }
}

/** Five-minute signed read link. Access is decided when it is issued. */
export function signedReadUrl(key: string): string {
  const exp = String(Date.now() + 5 * 60_000);
  const sig = sign([key, "read", exp]);
  const path = key.split("/").map(encodeURIComponent).join("/");
  return `/api/v1/files/${path}?exp=${exp}&sig=${sig}`;
}

export function verifyReadSignature(key: string, exp: string, sig: string): void {
  const expiry = Number(exp);
  if (!Number.isFinite(expiry) || expiry < Date.now()) {
    throw new AppError("FORBIDDEN", "That link expired.", 403);
  }
  const expected = sign([key, "read", exp]);
  const given = Buffer.from(sig);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    throw new AppError("FORBIDDEN", "Invalid link.", 403);
  }
}
