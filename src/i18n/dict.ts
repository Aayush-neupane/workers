import { en } from "./en";
import { mergeDict } from "./merge";
import { ne } from "./ne";

export type Dict = typeof en;

export const LOCALES = ["en", "ne"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_COOKIE = "sd_locale";

/** Primary language tag ("ne-NP" -> "ne"), or null when not en/ne. */
export function localeTag(value: string | undefined | null): Locale | null {
  const primary = value?.trim().toLowerCase().split(/[-_]/)[0];
  return primary === "ne" || primary === "en" ? primary : null;
}

export function parseLocale(value: string | undefined | null): Locale {
  return localeTag(value) ?? "en";
}

/** Best supported locale from an Accept-Language header, or null. */
export function parseAcceptLanguage(value: string | undefined | null): Locale | null {
  if (!value) return null;
  const ranked = value
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const q = qParam ? Number(qParam.slice(2)) : 1;
      return { tag: tag?.trim(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const entry of ranked) {
    const locale = localeTag(entry.tag);
    if (locale) return locale;
  }
  return null;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const entry of Object.values(value)) deepFreeze(entry);
    Object.freeze(value);
  }
  return value;
}

let cachedNe: Dict | null = null;

/** Full dictionary for the locale, with English underneath every gap. */
export function pickDict(locale: string | undefined | null): Dict {
  if (parseLocale(locale) !== "ne") return en;
  if (!cachedNe) cachedNe = deepFreeze(mergeDict(ne, en) as Dict);
  return cachedNe;
}
