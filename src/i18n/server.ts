import "server-only";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, localeTag, parseAcceptLanguage, pickDict, type Dict, type Locale } from "./dict";
import { defaultWorkerLocale } from "./locale-default";

/**
 * Cookie choice wins. Without one: Nepali default on /worker routes (the
 * proxy normally injects that cookie already; referer is the fallback),
 * then Accept-Language, then English.
 */
async function resolveLocale(): Promise<Locale> {
  const jar = await cookies();
  const chosen = localeTag(jar.get(LOCALE_COOKIE)?.value);
  if (chosen) return chosen;

  const requestHeaders = await headers();
  let pathname = "";
  const referer = requestHeaders.get("referer");
  if (referer) {
    try {
      pathname = new URL(referer).pathname;
    } catch {
      pathname = "";
    }
  }
  const workerDefault = defaultWorkerLocale(pathname, undefined);
  if (workerDefault) return workerDefault;

  return parseAcceptLanguage(requestHeaders.get("accept-language")) ?? "en";
}

/** Request locale from the `sd_locale` cookie, falling back as above. */
export async function locale(): Promise<"en" | "ne"> {
  return resolveLocale();
}

/** Full dictionary for this request, Nepali over an English fallback. */
export async function dict(): Promise<Dict> {
  return pickDict(await resolveLocale());
}
