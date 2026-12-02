import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";
import { getActor, revokeSession, SESSION_COOKIE } from "@/features/auth/session";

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
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}
