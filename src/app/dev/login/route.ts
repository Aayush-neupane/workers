import { NextResponse } from "next/server";
import {
  DEV_PERSONAS,
  devLoginEnabled,
  isDevPersonaKey,
} from "@/features/auth/dev-bypass";
import {
  createWebSession,
  ipHashOf,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/features/auth/session";
import { isOfficeRoles, OFFICE_COOKIE, officeCookieOptions } from "@/features/auth/cookies";
import { assertSameOrigin, clientIp } from "@/lib/api";
import { getEnv } from "@/lib/env";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" } as const;

function isLoopbackHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  try {
    const hostname = new URL(`http://${hostHeader}`).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
}

/**
 * Sign in as an exact seeded account for local work or an explicit demo
 * deployment (POST, same-origin form). No role fallback: the persona's seeded
 * phone must exist. Office personas with MFA enabled are refused — use the
 * real OTP + MFA flow. Off unless DEV_LOGIN=1 on loopback or DEMO_LOGIN=1.
 */
export async function POST(request: Request) {
  if (!devLoginEnabled()) {
    return new NextResponse("Not found", { status: 404, headers: NO_STORE });
  }

  try {
    assertSameOrigin(request);
  } catch {
    return new NextResponse("Forbidden", { status: 403, headers: NO_STORE });
  }

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!isLoopbackHost(host) && getEnv().DEMO_LOGIN !== "1") {
    return new NextResponse("Not found", { status: 404, headers: NO_STORE });
  }

  let key: string | null = null;
  try {
    const form = await request.formData();
    const value = form.get("as");
    key = typeof value === "string" ? value : null;
  } catch {
    key = null;
  }
  if (!isDevPersonaKey(key)) {
    return NextResponse.redirect(new URL("/dev", request.url), { headers: NO_STORE });
  }

  const persona = DEV_PERSONAS[key];
  const user = await getPrisma().user.findFirst({
    where: { phone: persona.phone, isActive: true },
    select: { id: true, mfaEnabledAt: true, roles: { select: { role: true } } },
  });

  if (!user) {
    return NextResponse.redirect(new URL("/dev?missing=1", request.url), { headers: NO_STORE });
  }

  const roles = user.roles.map((row) => row.role);
  // Demo sign-in may enter an office account that has MFA enabled; the real
  // sign-in flow still requires TOTP for every office session.
  if (user.mfaEnabledAt && isOfficeRoles(roles) && getEnv().DEMO_LOGIN !== "1") {
    return new NextResponse(
      "This office account has two-factor sign-in enabled. Sign in with the mobile OTP + authenticator flow instead.",
      { status: 403, headers: NO_STORE },
    );
  }

  const session = await createWebSession(user.id, {
    userAgent: request.headers.get("user-agent"),
    ipHash: ipHashOf(clientIp(request)),
  });

  // Keep the redirect on the host the developer opened. Request.url can be
  // rewritten to APP_ORIGIN, which would strand a 127.0.0.1 cookie on localhost.
  const url = new URL(request.url);
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const destination = host ? new URL(persona.home, `${protocol}://${host}`) : new URL(persona.home, url);

  const response = NextResponse.redirect(destination, { headers: NO_STORE });
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  if (isOfficeRoles(roles)) {
    response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(session.expiresAt));
  } else {
    response.cookies.set(OFFICE_COOKIE, "", { ...officeCookieOptions(session.expiresAt), maxAge: 0 });
  }

  createLogger("dev-login").warn("dev.session.minted", { persona: key });
  return response;
}
