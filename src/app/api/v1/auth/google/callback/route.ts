import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/api";
import { createLogger } from "@/lib/logger";
import { getProfile } from "@/features/auth/profile";
import { OFFICE_COOKIE, isOfficeRoles, officeCookieOptions } from "@/features/auth/cookies";
import {
  SESSION_COOKIE,
  createWebSession,
  sessionCookieOptions,
} from "@/features/auth/session";
import { getPrisma } from "@/lib/db";
import { safeInternalPath } from "@/lib/paths";
import { MFA_COOKIE, mfaCookieOptions, sealMfaTicket } from "@/features/auth/mfa";
import {
  clearedStateCookieOptions,
  exchangeCode,
  pendingCookieOptions,
  redirectUri,
  sealPendingSignup,
  verifyIdToken,
} from "@/features/auth/google";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "sd_oauth_state";
const PENDING_COOKIE = "sd_oauth_pending";

function failTo(url: URL, reason: string): NextResponse {
  return NextResponse.redirect(new URL(`/signin?google=${reason}`, url));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const log = createLogger("oauth");
  const jar = await cookies();

  let stored: { token?: unknown; next?: unknown } | null = null;
  try {
    const raw = jar.get(STATE_COOKIE)?.value;
    stored = raw ? (JSON.parse(raw) as { token?: unknown; next?: unknown }) : null;
  } catch {
    stored = null;
  }

  const clearState = (response: NextResponse) => {
    response.cookies.set(STATE_COOKIE, "", clearedStateCookieOptions());
    return response;
  };

  if (!stored || typeof stored.token !== "string" || stored.token !== url.searchParams.get("state")) {
    return clearState(failTo(url, "csrf"));
  }
  const next = safeInternalPath(typeof stored.next === "string" ? stored.next : null);

  if (url.searchParams.get("error")) {
    return clearState(failTo(url, "cancelled"));
  }
  const code = url.searchParams.get("code");
  if (!code) return clearState(failTo(url, "missing"));

  try {
    const { idToken } = await exchangeCode({ code, redirectUri: redirectUri(appOrigin()) });
    const profile = await verifyIdToken(idToken);

    const existing = await getPrisma().user.findUnique({
      where: { googleSub: profile.sub },
      select: { id: true, isActive: true, mfaEnabledAt: true },
    });
    if (existing) {
      if (!existing.isActive) return clearState(failTo(url, "suspended"));
      if (existing.mfaEnabledAt) {
        const pending = NextResponse.redirect(
          new URL(`/signin/mfa?next=${encodeURIComponent(next)}`, url),
        );
        pending.cookies.set(
          MFA_COOKIE,
          sealMfaTicket({ userId: existing.id, next }),
          mfaCookieOptions(),
        );
        return clearState(pending);
      }
      const session = await createWebSession(existing.id, {
        userAgent: request.headers.get("user-agent"),
        ipHash: null,
      });
      const full = await getProfile(existing.id);
      const office = isOfficeRoles(full.roles);
      const response = NextResponse.redirect(new URL(office ? "/admin" : next, url));
      response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
      if (office) {
        response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(session.expiresAt));
      } else {
        response.cookies.set(OFFICE_COOKIE, "", { ...officeCookieOptions(session.expiresAt), maxAge: 0 });
      }
      return clearState(response);
    }

    const response = NextResponse.redirect(
      new URL(`/signin/complete?next=${encodeURIComponent(next)}`, url),
    );
    response.cookies.set(PENDING_COOKIE, sealPendingSignup(profile), pendingCookieOptions());
    return clearState(response);
  } catch (error) {
    log.error("oauth.callback_failed", { error });
    return clearState(failTo(url, "failed"));
  }
}
