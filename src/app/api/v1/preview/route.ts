import { NextResponse } from "next/server";
import { getActor } from "@/features/auth/session";
import { safeInternalPath } from "@/lib/paths";
import {
  clearedCookieOptions,
  isOfficeRoles,
  OFFICE_COOKIE,
  officeCookieOptions,
  PREVIEW_COOKIE,
  previewCookieOptions,
} from "@/features/auth/cookies";

export const dynamic = "force-dynamic";

/** Toggles the office "view site" preview. This is a UX cookie, not a grant. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const actor = await getActor(request);
  const office = actor ? isOfficeRoles(actor.roles) : false;

  if (url.searchParams.get("exit") === "1" || !office) {
    const response = NextResponse.redirect(new URL(office ? "/admin" : "/", url));
    response.cookies.set(PREVIEW_COOKIE, "", clearedCookieOptions());
    if (office) response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(officeHintExpiry()));
    return response;
  }

  const next = safeInternalPath(url.searchParams.get("next"), "/");
  const response = NextResponse.redirect(new URL(next, url));
  response.cookies.set(PREVIEW_COOKIE, "1", previewCookieOptions());
  response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(officeHintExpiry()));
  return response;
}

/** Long-lived because the real authorisation is still the session cookie. */
function officeHintExpiry(): Date {
  return new Date(Date.now() + 30 * 24 * 60 * 60_000);
}
