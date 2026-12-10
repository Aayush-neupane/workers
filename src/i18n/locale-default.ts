/** Pros get Nepali on /worker until they pick a language themselves. */
export function defaultWorkerLocale(
  pathname: string,
  cookie: string | undefined,
): "ne" | null {
  if (cookie === "en" || cookie === "ne") return null;
  if (pathname === "/worker" || pathname.startsWith("/worker/")) return "ne";
  return null;
}
