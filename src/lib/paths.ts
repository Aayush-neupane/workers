/** Only same-site absolute paths; never protocol-relative or backslash tricks. */
export function safeInternalPath(
  value: string | null | undefined,
  fallback = "/account",
): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return fallback;
  }
  return value;
}
