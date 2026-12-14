import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";
import {
  requireActor,
  revokeAllSessions,
  sessionCookieOptions,
  SESSION_COOKIE,
} from "@/features/auth/session";
import { clearedCookieOptions, OFFICE_COOKIE, PREVIEW_COOKIE } from "@/features/auth/cookies";
import { clearedMfaCookieOptions, MFA_COOKIE } from "@/features/auth/mfa";

export const dynamic = "force-dynamic";

const LEGACY_PENDING_COOKIE = "sd_oauth_pending";

/**
 * Revokes every session for the signed-in user — including this one and all
 * mobile refresh families — clears auth cookies, and forces a fresh OTP
 * sign-in everywhere. Use after a suspected compromise.
 */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    await revokeAllSessions(actor.userId);

    const response = ok({ signedOut: true, revokedAll: true });
    response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(new Date()), maxAge: 0 });
    response.cookies.set(OFFICE_COOKIE, "", clearedCookieOptions());
    response.cookies.set(PREVIEW_COOKIE, "", clearedCookieOptions());
    response.cookies.set(MFA_COOKIE, "", clearedMfaCookieOptions());
    response.cookies.set(LEGACY_PENDING_COOKIE, "", clearedCookieOptions());
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}
