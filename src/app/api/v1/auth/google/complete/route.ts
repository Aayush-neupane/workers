import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getProfile } from "@/features/auth/profile";
import { OFFICE_COOKIE, isOfficeRoles, officeCookieOptions } from "@/features/auth/cookies";
import {
  SESSION_COOKIE,
  createWebSession,
  sessionCookieOptions,
} from "@/features/auth/session";
import {
  clearedPendingCookieOptions,
  completeGoogleSignup,
  openPendingSignup,
} from "@/features/auth/google";
import {
  MFA_COOKIE,
  mfaCookieOptions,
  mfaRequired,
  sealMfaTicket,
} from "@/features/auth/mfa";
import { normalizePhone } from "@/features/auth/phone";
import { assertSameOrigin, clientIp, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { safeInternalPath } from "@/lib/paths";

export const dynamic = "force-dynamic";

const PENDING_COOKIE = "sd_oauth_pending";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const jar = await cookies();
    const sealed = jar.get(PENDING_COOKIE)?.value;
    if (!sealed) {
      return fail(401, "UNAUTHORIZED", "That Google sign-in expired. Start again.");
    }
    const google = openPendingSignup(sealed);

    const body = (await readJson(request)) as { phone?: unknown; code?: unknown; next?: unknown };
    const phone = normalizePhone(typeof body.phone === "string" ? body.phone : "");
    if (!phone) {
      return fail(422, "VALIDATION", "Enter a 10-digit Nepali mobile number.", {
        phone: ["Enter a 10-digit Nepali mobile number."],
      });
    }
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      return fail(422, "VALIDATION", "Enter the 6-digit code.", {
        code: ["Enter the 6-digit code."],
      });
    }

    const { userId } = await completeGoogleSignup({
      google,
      phone,
      code,
      ip: clientIp(request),
    });
    const full = await getProfile(userId);
    const office = isOfficeRoles(full.roles);
    const target = office ? "/admin" : safeInternalPath(typeof body.next === "string" ? body.next : null);

    if (await mfaRequired(userId)) {
      const response = NextResponse.json(
        { data: { mfaRequired: true, next: target } },
        { headers: { "cache-control": "no-store" } },
      );
      response.cookies.set(
        MFA_COOKIE,
        sealMfaTicket({ userId, next: target }),
        mfaCookieOptions(),
      );
      response.cookies.set(PENDING_COOKIE, "", clearedPendingCookieOptions());
      return response;
    }

    const session = await createWebSession(userId, {
      userAgent: request.headers.get("user-agent"),
      ipHash: null,
    });
    const response = ok({ user: { id: full.id, roles: full.roles }, next: target });
    response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
    if (office) {
      response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(session.expiresAt));
    } else {
      response.cookies.set(OFFICE_COOKIE, "", { ...officeCookieOptions(session.expiresAt), maxAge: 0 });
    }
    response.cookies.set(PENDING_COOKIE, "", clearedPendingCookieOptions());
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}
