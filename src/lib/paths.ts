/** Only same-site absolute paths; never protocol-relative or backslash tricks. */
export function safeInternalPath(
  value: string | null | undefined,
  fallback = "/account",
): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;

  // Control characters, whitespace and backslashes anywhere in the raw value
  // (tabs/newlines get re-interpreted by browsers and proxies).
  if (/[\s\u0000-\u001F\u007F\\]/.test(value)) return fallback;

  // First segment, decoded: "/%09/evil", "/%5cevil" and "/%2f%2fevil" must
  // not smuggle whitespace, a backslash or a protocol-relative host past
  // the checks above.
  const firstSegment = value.slice(1).split("/")[0] ?? "";
  let decodedFirst = firstSegment;
  try {
    decodedFirst = decodeURIComponent(firstSegment);
  } catch {
    return fallback;
  }
  if (/[\s\u0000-\u001F\u007F\\]/.test(decodedFirst) || decodedFirst.startsWith("/")) {
    return fallback;
  }

  try {
    const url = new URL(value, "http://internal.invalid");
    if (url.origin !== "http://internal.invalid") return fallback;
  } catch {
    return fallback;
  }
  return value;
}
