/** Pros get Nepali on /worker until they pick a language themselves. */
export function defaultWorkerLocale(
  pathname: string,
  cookie: string | undefined,
): "ne" | null {
  // Self-contained (no dict import) so unit tests can load this leaf file.
  const chosen = cookie?.trim().toLowerCase().split(/[-_]/)[0];
  if (chosen === "en" || chosen === "ne") return null;
  if (pathname === "/worker" || pathname.startsWith("/worker/")) return "ne";
  return null;
}
