import { cookies } from "next/headers";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";
import {
  getActor,
  revokeSession,
  sessionCookieOptions,
  SESSION_COOKIE,
  sessionIdFromWebToken,
} from "@/features/auth/session";
import { clearedCookieOptions, OFFICE_COOKIE, PREVIEW_COOKIE } from "@/features/auth/cookies";
import { clearedMfaCookieOptions, MFA_COOKIE } from "@/features/auth/mfa";

export const dynamic = "force-dynamic";

// Legacy pending-signup cookie from the removed OAuth flow; cleared so no
// stale handoff survives a sign-out.
const LEGACY_PENDING_COOKIE = "sd_oauth_pending";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    const actor = await getActor(request);
    if (actor) {
      await revokeSession(actor.sessionId);
    } else {
      // An invalid/absent Bearer must not strand the web cookie session:
      // resolve the cookie token directly and revoke that row.
      const jar = await cookies();
      const token = jar.get(SESSION_COOKIE)?.value;
      if (token) {
        const sessionId = await sessionIdFromWebToken(token);
        if (sessionId) await revokeSession(sessionId);
      }
    }

    const response = ok({ signedOut: true });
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
