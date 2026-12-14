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

/** State changes are POST-only (form fields); a GET link must never toggle. */
export async function GET() {
  return NextResponse.json(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST to change preview mode." } },
    { status: 405, headers: { allow: "POST" } },
  );
}

/** Toggles the office "view site" preview. This is a UX cookie, not a grant. */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const actor = await getActor(request);
  const office = actor ? isOfficeRoles(actor.roles) : false;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION", message: "Send the preview form fields." } },
      { status: 422 },
    );
  }
  const enter = String(form.get("enter") ?? "") === "1";
  const exit = String(form.get("exit") ?? "") === "1";
  const nextRaw = form.get("next");
  const next = safeInternalPath(typeof nextRaw === "string" ? nextRaw : null, "/");

  if (exit || !office || !enter) {
    const response = NextResponse.redirect(new URL(office ? "/admin" : "/", url), 303);
    response.cookies.set(PREVIEW_COOKIE, "", clearedCookieOptions());
    if (office) response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(officeHintExpiry()));
    return response;
  }

  const response = NextResponse.redirect(new URL(next, url), 303);
  response.cookies.set(PREVIEW_COOKIE, "1", previewCookieOptions());
  response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(officeHintExpiry()));
  return response;
}

/** Long-lived because the real authorisation is still the session cookie. */
function officeHintExpiry(): Date {
  return new Date(Date.now() + 30 * 24 * 60 * 60_000);
}
