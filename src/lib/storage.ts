import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { assertSafeStorageKey, sniffContentType } from "@/lib/storage-key";
import { randomToken } from "@/lib/crypto";
import { createLogger } from "@/lib/logger";
import { r2GetObject, r2PutObject } from "@/lib/r2";

export { sniffContentType };

/**
 * Private object storage. Development writes under `.data/uploads`; the R2
 * driver lands with deployment. Nothing here is ever served publicly: reads
 * need a short-lived signed URL issued by an authorised route.
 *
 * The root comes from the validated env (STORAGE_DIR: absolute, never under
 * public/). The fallbacks keep module import harmless in tooling that runs
 * without a full app env; boot validation in instrumentation still fails
 * fast on a misconfigured STORAGE_DIR.
 */
function resolveUploadRoot(): string {
  try {
    const fromEnv = getEnv().STORAGE_DIR?.trim();
    if (fromEnv) return fromEnv;
  } catch {
    const raw = process.env.STORAGE_DIR?.trim();
    if (raw && (raw.startsWith("/") || /^[a-zA-Z]:[\\/]/.test(raw))) return raw;
  }
  return join(process.cwd(), ".data", "uploads");
}

export const UPLOAD_ROOT = resolveUploadRoot();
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

/**
 * Server-issued upload ticket; the token is bound to the key, type, size,
 * expiry and (when supplied) the issuing actor. Callers that pass `actorId`
 * must pass the same value to verifyUploadToken.
 */
export function createUploadTicket(input: {
  key: string;
  contentType: string;
  sizeBytes: number;
  actorId?: string;
}): UploadTicket {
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
  const signature = sign("upload", [
    input.key,
    input.contentType,
    String(input.sizeBytes),
    String(expiresAt.getTime()),
    input.actorId ?? "",
  ]);
  const token = `${expiresAt.getTime()}.${signature}`;
  return { key: input.key, token, expiresAt };
}

/** Length-prefixed parts under a domain tag: "a|b" can never collide with "a"+"|b". */
function sign(domain: string, parts: string[]): string {
  const payload = [domain, ...parts]
    .map((part) => `${Buffer.byteLength(part, "utf8")}:${part}`)
    .join("\n");
  return createHmac("sha256", signingSecret()).update(`sajilo-storage:v1\n${payload}`).digest("base64url");
}

export function verifyUploadToken(input: {
  key: string;
  contentType: string;
  sizeBytes: number;
  token: string;
  actorId?: string;
}): void {
  const [expiryPart, signature] = input.token.split(".");
  if (!expiryPart || !signature) throw new AppError("FORBIDDEN", "Invalid upload token.", 403);

  const expiresAt = Number(expiryPart);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    throw new AppError("FORBIDDEN", "That upload link expired.", 403);
  }

  const expected = sign("upload", [
    input.key,
    input.contentType,
    String(input.sizeBytes),
    expiryPart,
    input.actorId ?? "",
  ]);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    throw new AppError("FORBIDDEN", "Invalid upload token.", 403);
  }
}

export function documentKey(workerId: string, kind: string): string {
  return `kyc/${workerId}/${randomToken(8)}-${kind.toLowerCase()}.bin`;
}

/**
 * Writes an object. Keys are generated server-side, never user supplied.
 * The body is size-capped here and its magic bytes must match the declared
 * type (or, when no type is declared, an allowed sniffed type). The write
 * is atomic: temp file in the same directory, then rename.
 */
export async function putObject(
  key: string,
  body: Uint8Array,
  contentType?: string,
): Promise<void> {
  assertSafeStorageKey(key);
  if (body.byteLength === 0) {
    throw new AppError("VALIDATION", "The file is empty.", 422);
  }
  if (body.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError("VALIDATION", "Files must be 5 MB or smaller.", 413);
  }
  const declared = contentType === "image/jpg" ? "image/jpeg" : contentType;
  const sniffed = sniffContentType(body);
  if (declared) {
    if (sniffed !== declared) {
      throw new AppError("VALIDATION", "The file content does not match its type.", 422);
    }
  } else if (!sniffed || !ALLOWED_UPLOAD_TYPES.includes(sniffed)) {
    throw new AppError("VALIDATION", "Upload a JPEG, PNG, WebP or PDF file.", 422);
  }

  if (getEnv().STORAGE_DRIVER === "r2") {
    await r2PutObject(key, body, declared ?? sniffed ?? "application/octet-stream");
    return;
  }

  // Object keys are runtime data, not build inputs; do not trace the project.
  const path = join(/*turbopackIgnore: true*/ resolveUploadRoot(), key);
  const tempPath = `${path}.tmp-${randomToken(8)}`;
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(tempPath, body);
    await rename(tempPath, path);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function readObject(key: string): Promise<Buffer> {
  assertSafeStorageKey(key);
  if (getEnv().STORAGE_DRIVER === "r2") return r2GetObject(key);
  try {
    return await readFile(join(/*turbopackIgnore: true*/ resolveUploadRoot(), key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      throw new AppError("NOT_FOUND", "That file does not exist.", 404);
    }
    createLogger().error("storage.read_failed", { error });
    throw new AppError("INTERNAL", "That file could not be read.", 500);
  }
}

/** Five-minute signed read link. Access is decided when it is issued. */
export function signedReadUrl(key: string): string {
  const exp = String(Date.now() + 5 * 60_000);
  const sig = sign("read", [key, exp]);
  const path = key.split("/").map(encodeURIComponent).join("/");
  return `/api/v1/files/${path}?exp=${exp}&sig=${sig}`;
}

export function verifyReadSignature(key: string, exp: string, sig: string): void {
  const expiry = Number(exp);
  if (!Number.isFinite(expiry) || expiry < Date.now()) {
    throw new AppError("FORBIDDEN", "That link expired.", 403);
  }
  const expected = sign("read", [key, exp]);
  const given = Buffer.from(sig);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    throw new AppError("FORBIDDEN", "Invalid link.", 403);
  }
}
