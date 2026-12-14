import { cookies } from "next/headers";
import { mfaChallengeSchema } from "@/contracts/auth";
import { getProfile } from "@/features/auth/profile";
import { mfaRequired, openMfaTicket, verifyMfa, clearedMfaCookieOptions, MFA_COOKIE } from "@/features/auth/mfa";
import {
  ACCESS_TOKEN_MINUTES,
  createMobileSession,
  createWebSession,
  ipHashOf,
  issueAccessToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/features/auth/session";
import { isOfficeRoles, OFFICE_COOKIE, officeCookieOptions } from "@/features/auth/cookies";
import { assertSameOrigin, clientIp, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { limiter } from "@/lib/rate-limit";
import { safeInternalPath } from "@/lib/paths";

export const dynamic = "force-dynamic";

/** Second step for an account with TOTP enabled. No session exists until this passes. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = mfaChallengeSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Enter the 6-digit code.", parsed.error.flatten().fieldErrors);
    }

    const jar = await cookies();
    const sealed = parsed.data.ticket ?? jar.get(MFA_COOKIE)?.value;
    if (!sealed) {
      return fail(401, "UNAUTHORIZED", "That sign-in step expired. Start again.");
    }

    const pending = openMfaTicket(sealed, {
      ipHash: ipHashOf(clientIp(request)),
      userAgent: request.headers.get("user-agent"),
    });
    const limited = limiter.check(`mfa:${pending.userId}`, 10, 10 * 60_000);
    if (!limited.allowed) {
      return fail(429, "RATE_LIMITED", "Too many attempts. Try again in a few minutes.");
    }
    if (!(await mfaRequired(pending.userId))) {
      return fail(401, "UNAUTHORIZED", "That sign-in step expired. Start again.");
    }
    if (!(await verifyMfa(pending.userId, parsed.data.token))) {
      return fail(401, "INVALID_CODE", "That code is not correct.");
    }

    const ip = clientIp(request);
    const meta = {
      userAgent: request.headers.get("user-agent"),
      ipHash: ipHashOf(ip),
    };

    if (parsed.data.channel === "mobile") {
      const session = await createMobileSession(pending.userId, meta);
      const profile = await getProfile(pending.userId);
      const accessToken = await issueAccessToken({
        userId: pending.userId,
        sessionId: session.sessionId,
        roles: profile.roles,
      });
      const response = ok({
        accessToken,
        refreshToken: session.token,
        expiresIn: ACCESS_TOKEN_MINUTES * 60,
        user: { id: profile.id, phone: profile.phone, name: profile.name, roles: profile.roles },
      });
      response.cookies.set(MFA_COOKIE, "", clearedMfaCookieOptions());
      return response;
    }

    const session = await createWebSession(pending.userId, meta);
    const profile = await getProfile(pending.userId);
    const office = isOfficeRoles(profile.roles);
    const target = safeInternalPath(pending.next);
    const response = ok({
      user: { id: profile.id, phone: profile.phone, name: profile.name, roles: profile.roles },
      next: office ? "/admin" : target,
    });
    response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
    response.cookies.set(MFA_COOKIE, "", clearedMfaCookieOptions());
    if (office) {
      response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(session.expiresAt));
    } else {
      response.cookies.set(OFFICE_COOKIE, "", { ...officeCookieOptions(session.expiresAt), maxAge: 0 });
    }
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}
