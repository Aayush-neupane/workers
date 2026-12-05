import { NextResponse } from "next/server";
import { appOrigin, handleRouteError } from "@/lib/api";
import { getEnv } from "@/lib/env";
import { safeInternalPath } from "@/lib/paths";
import {
  buildAuthUrl,
  googleConfigured,
  newStateToken,
  redirectUri,
  stateCookieOptions,
} from "@/features/auth/google";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "sd_oauth_state";

export async function GET(request: Request) {
  try {
    if (!googleConfigured()) {
      return NextResponse.redirect(new URL("/signin?google=off", request.url));
    }
    const url = new URL(request.url);
    const state = newStateToken();
    const response = NextResponse.redirect(
      buildAuthUrl({
        clientId: getEnv().GOOGLE_CLIENT_ID as string,
        redirectUri: redirectUri(appOrigin()),
        state,
      }),
    );
    response.cookies.set(
      STATE_COOKIE,
      JSON.stringify({ token: state, next: safeInternalPath(url.searchParams.get("next")) }),
      stateCookieOptions(),
    );
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}
