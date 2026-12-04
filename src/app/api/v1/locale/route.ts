import { z } from "zod";
import { LOCALE_COOKIE } from "@/i18n/dict";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

const schema = z.object({ locale: z.enum(["en", "ne"]) });

/** Anonymous-safe preference: no session needed to switch language. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Pick English or Nepali.", parsed.error.flatten().fieldErrors);
    }
    const response = ok({ locale: parsed.data.locale });
    response.cookies.set(LOCALE_COOKIE, parsed.data.locale, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
    });
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}
