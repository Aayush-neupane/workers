import "server-only";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";
import { encodeKeyPath, sha256Hex, signRequest } from "@/lib/r2-sigv4";

/**
 * Cloudflare R2 object client for private storage (S3 API, SigV4). Objects
 * are only ever read by our server after an authorised check; the bucket is
 * never public, so no R2 URL reaches a browser.
 */
function credentials() {
  const env = getEnv();
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const bucket = env.R2_BUCKET?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
    throw new AppError("INTERNAL", "File storage is not configured.", 500);
  }
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

async function r2Fetch(method: "GET" | "PUT", key: string, body?: Uint8Array, contentType?: string): Promise<Response> {
  const { accountId, bucket, accessKeyId, secretAccessKey } = credentials();
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const path = `/${encodeURIComponent(bucket)}/${encodeKeyPath(key)}`;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const signed = signRequest({
    method,
    path,
    headers: {
      host,
      "x-amz-date": amzDate,
      "x-amz-content-sha256": sha256Hex(body ?? new Uint8Array()),
      ...(contentType ? { "content-type": contentType } : {}),
    },
    region: "auto",
    service: "s3",
    accessKeyId,
    secretAccessKey,
    amzDate,
  });
  // fetch sets Host itself from the URL; it must match the signed value.
  const sent = Object.fromEntries(Object.entries(signed).filter(([name]) => name !== "host"));
  return fetch(`https://${host}${path}`, {
    method,
    headers: sent,
    body: body ? (body as BodyInit) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
}

export async function r2PutObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  const response = await r2Fetch("PUT", key, body, contentType);
  await response.body?.cancel().catch(() => undefined);
  if (!response.ok) {
    // Never log the key or body: status is enough to investigate.
    createLogger().error("storage.r2_put_failed", { status: response.status });
    throw new AppError("INTERNAL", "That file could not be saved.", 500);
  }
}

export async function r2GetObject(key: string): Promise<Buffer> {
  const response = await r2Fetch("GET", key);
  if (response.status === 404) {
    await response.body?.cancel().catch(() => undefined);
    throw new AppError("NOT_FOUND", "That file does not exist.", 404);
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    createLogger().error("storage.r2_get_failed", { status: response.status });
    throw new AppError("INTERNAL", "That file could not be read.", 500);
  }
  return Buffer.from(await response.arrayBuffer());
}
