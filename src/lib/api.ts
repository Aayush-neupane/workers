import { NextResponse } from "next/server";
import { AppError, isAppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

export const MAX_JSON_BODY_BYTES = 1024 * 1024;

/**
 * Parses a JSON body, turning malformed input into a 400 rather than a 500.
 * The body is streamed with a byte cap (default 1 MB): an oversized body
 * is rejected with 413 before any parsing happens.
 */
export async function readJson(
  request: Request,
  maxBytes: number = MAX_JSON_BODY_BYTES,
): Promise<unknown> {
  const tooLarge = () => new AppError("VALIDATION", "Request body is too large.", 413);
  try {
    let text: string;
    if (request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw tooLarge();
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      text = new TextDecoder().decode(bytes);
    } else {
      text = await request.text();
      if (new TextEncoder().encode(text).byteLength > maxBytes) throw tooLarge();
    }
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("VALIDATION", "Send a valid JSON body.", 400);
  }
}

export function requestIdOf(request: Request): string | undefined {
  return request.headers.get("x-request-id") ?? undefined;
}

/**
 * Last hop of X-Forwarded-For, falling back to x-real-ip. nginx appends the
 * real client address last ($proxy_add_x_forwarded_for), so earlier hops
 * are client-controlled and must not be trusted for hashed limits.
 */
export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((hop) => hop.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1] ?? null;
  }
  return request.headers.get("x-real-ip");
}

export function appOrigin(): string {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) return configured;
  // Fail closed: a production host must say its origin explicitly. Falling
  // back to localhost would mint OAuth and link URLs for the wrong host.
  if (process.env.NODE_ENV === "production") {
    throw new AppError("INTERNAL", "APP_ORIGIN is not configured.", 500);
  }
  return "http://localhost:3001";
}

/**
 * CSRF defence for cookie-authenticated mutations: the browser's Origin
 * must be our configured origin, or the origin of the host the request
 * actually arrived on (covers localhost vs 127.0.0.1 in local dev — the
 * session cookie is scoped to that same host, so a cross-site Origin still
 * cannot match). X-Forwarded-Host is never trusted. Requests without an
 * Origin are allowed only with an Authorization bearer header (mobile /
 * API clients, which are not ambient-cookie CSRF targets).
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) {
    const authorization = request.headers.get("authorization") ?? "";
    if (/^Bearer\s+\S+/i.test(authorization)) return;
    throw new AppError("FORBIDDEN", "Cross-origin request rejected.", 403);
  }

  const requestUrl = new URL(request.url);
  const allowed = new Set([new URL(appOrigin()).origin, requestUrl.origin]);
  // Next can canonicalise request.url to APP_ORIGIN, so also accept a loopback
  // Host header (localhost vs 127.0.0.1 in local dev). Never trust non-loopback.
  const host = request.headers.get("host");
  if (host) {
    try {
      const hostUrl = new URL(`${requestUrl.protocol}//${host}`);
      const loopback = ["localhost", "127.0.0.1", "::1", "[::1]"];
      if (loopback.includes(hostUrl.hostname)) allowed.add(hostUrl.origin);
    } catch {
      // Malformed Host header: ignore it.
    }
  }
  if (!allowed.has(origin)) {
    throw new AppError("FORBIDDEN", "Cross-origin request rejected.", 403);
  }
}

export function ok<T>(data: T, init?: { status?: number; headers?: Record<string, string> }) {
  return NextResponse.json(
    { data },
    {
      status: init?.status ?? 200,
      headers: { "cache-control": "no-store", ...init?.headers },
    },
  );
}

export function fail(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[]>,
) {
  return NextResponse.json(
    { error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } },
    { status, headers: { "cache-control": "no-store" } },
  );
}

/** Translates domain errors; unknown and 5xx errors become a generic 500. */
export function handleRouteError(error: unknown, request?: Request) {
  const logger = createLogger(requestIdOf(request ?? new Request("http://localhost")));

  if (isAppError(error)) {
    if (error.status >= 500) {
      logger.error("route.failed", { code: error.code, error });
      return fail(error.status, error.code, "Something went wrong. Please try again.");
    }
    return fail(error.status, error.code, error.message, error.fieldErrors);
  }

  logger.error("route.unhandled", { error });
  return fail(500, "INTERNAL", "Something went wrong. Please try again.");
}
