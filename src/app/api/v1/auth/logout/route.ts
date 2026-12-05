import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";
import { getActor, revokeSession, SESSION_COOKIE } from "@/features/auth/session";
import { clearedCookieOptions, OFFICE_COOKIE, PREVIEW_COOKIE } from "@/features/auth/cookies";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    const actor = await getActor(request);
    if (actor) await revokeSession(actor.sessionId);

    const response = ok({ signedOut: true });
    response.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    response.cookies.set(OFFICE_COOKIE, "", clearedCookieOptions());
    response.cookies.set(PREVIEW_COOKIE, "", clearedCookieOptions());
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}
