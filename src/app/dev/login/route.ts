import { NextResponse } from "next/server";
import {
  DEV_PERSONAS,
  devLoginEnabled,
  isDevPersonaKey,
} from "@/features/auth/dev-bypass";
import {
  createWebSession,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/features/auth/session";
import { isOfficeRoles, OFFICE_COOKIE, officeCookieOptions } from "@/features/auth/cookies";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * Sign in as a seeded account for local work only. It resolves the persona's
 * seeded phone first, then any active account with the persona's role, and sets
 * the normal web session cookie. Off unless `DEV_LOGIN=1`.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!devLoginEnabled()) {
    return new NextResponse("Not found", { status: 404 });
  }

  const key = url.searchParams.get("as");
  if (!isDevPersonaKey(key)) {
    return NextResponse.redirect(new URL("/dev", url));
  }

  const persona = DEV_PERSONAS[key];
  const prisma = getPrisma();
  const seeded = await prisma.user.findFirst({
    where: { phone: persona.phone, isActive: true },
    select: { id: true },
  });
  const user =
    seeded ??
    (await prisma.user.findFirst({
      where: { isActive: true, roles: { some: { role: { in: persona.roles } } } },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    }));

  if (!user) {
    return NextResponse.redirect(new URL("/dev?missing=1", url));
  }

  const session = await createWebSession(user.id, {
    userAgent: request.headers.get("user-agent"),
    ipHash: null,
  });

  // Keep the redirect on the host the developer opened. Request.url can be
  // rewritten to APP_ORIGIN, which would strand a 127.0.0.1 cookie on localhost.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const destination = host
    ? new URL(persona.home, `${protocol}://${host}`)
    : new URL(persona.home, url);

  const response = NextResponse.redirect(destination);
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  if (isOfficeRoles(persona.roles)) {
    response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(session.expiresAt));
  } else {
    response.cookies.set(OFFICE_COOKIE, "", { ...officeCookieOptions(session.expiresAt), maxAge: 0 });
  }

  createLogger("dev-login").warn("dev.session.minted", { persona: key });
  return response;
}
