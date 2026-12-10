import { en } from "./en";
import { mergeDict } from "./merge";
import { ne } from "./ne";

export type Dict = typeof en;

export const LOCALES = ["en", "ne"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_COOKIE = "sd_locale";

export function parseLocale(value: string | undefined | null): Locale {
  return value === "ne" ? "ne" : "en";
}

let cachedNe: Dict | null = null;

/** Full dictionary for the locale, with English underneath every gap. */
export function pickDict(locale: string | undefined | null): Dict {
  if (parseLocale(locale) !== "ne") return en;
  if (!cachedNe) cachedNe = mergeDict(ne, en) as Dict;
  return cachedNe;
}
