import { en } from "./en";
import { ne } from "./ne";

export type Dict = typeof en;

export const LOCALES = ["en", "ne"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_COOKIE = "sd_locale";

export function parseLocale(value: string | undefined | null): Locale {
  return value === "ne" ? "ne" : "en";
}

/** Merges Nepali over English so a missing key never renders blank. */
function merge(primary: unknown, fallback: unknown): unknown {
  if (typeof primary === "string" && primary.length > 0) return primary;
  if (Array.isArray(primary) && Array.isArray(fallback)) {
    return fallback.map((item, index) =>
      index < primary.length ? merge(primary[index], item) : item,
    );
  }
  if (
    primary !== null &&
    fallback !== null &&
    typeof primary === "object" &&
    typeof fallback === "object" &&
    !Array.isArray(primary) &&
    !Array.isArray(fallback)
  ) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(fallback as Record<string, unknown>)) {
      out[key] = merge(
        (primary as Record<string, unknown>)[key],
        (fallback as Record<string, unknown>)[key],
      );
    }
    return out;
  }
  return fallback;
}

let cachedNe: Dict | null = null;

/** Full dictionary for the locale, with English underneath every gap. */
export function pickDict(locale: string | undefined | null): Dict {
  if (parseLocale(locale) !== "ne") return en;
  if (!cachedNe) cachedNe = merge(ne, en) as Dict;
  return cachedNe;
}
