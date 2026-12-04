import "server-only";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, pickDict, type Dict } from "./dict";

/** Request locale from the `sd_locale` cookie. Defaults to English. */
export async function locale(): Promise<"en" | "ne"> {
  const jar = await cookies();
  return jar.get(LOCALE_COOKIE)?.value === "ne" ? "ne" : "en";
}

/** Full dictionary for this request, Nepali over an English fallback. */
export async function dict(): Promise<Dict> {
  const jar = await cookies();
  return pickDict(jar.get(LOCALE_COOKIE)?.value);
}
