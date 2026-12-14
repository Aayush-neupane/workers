import { NextResponse } from "next/server";
import { AppError, isAppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

/** Parses a JSON body, turning malformed input into a 400 rather than a 500. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("VALIDATION", "Send a valid JSON body.", 400);
  }
}

export function requestIdOf(request: Request): string | undefined {
  return request.headers.get("x-request-id") ?? undefined;
}

/** First hop of X-Forwarded-For; nginx sets it. Used only for hashed limits. */
export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? null;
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
 * CSRF defence for cookie-authenticated mutations: if the browser sends an
 * Origin, it must be ours. Requests without Origin (curl, server-to-server)
 * still need a valid session, and SameSite=Lax applies in browsers.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;

  // Also accept the host the request actually arrived on. The dev server is
  // reachable as both localhost and 127.0.0.1; a proxy may add another name.
  const allowed = new Set([appOrigin(), new URL(appOrigin()).origin, new URL(request.url).origin]);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host) allowed.add(`${new URL(appOrigin()).protocol}//${host}`);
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

/** Translates domain errors; unknown errors become a generic 500. */
export function handleRouteError(error: unknown, request?: Request) {
  const logger = createLogger(requestIdOf(request ?? new Request("http://localhost")));

  if (isAppError(error)) {
    if (error.status >= 500) logger.error("route.failed", { code: error.code });
    return fail(error.status, error.code, error.message, error.fieldErrors);
  }

  logger.error("route.unhandled", { error });
  return fail(500, "INTERNAL", "Something went wrong. Please try again.");
}
