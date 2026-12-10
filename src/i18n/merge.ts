/** Deep-merges a partial dictionary over a full fallback. */
export function mergeDict(primary: unknown, fallback: unknown): unknown {
  if (typeof primary === "string" && primary.length > 0) return primary;
  if (Array.isArray(primary) && Array.isArray(fallback)) {
    return fallback.map((item, index) =>
      index < primary.length ? mergeDict(primary[index], item) : item,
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
      out[key] = mergeDict(
        (primary as Record<string, unknown>)[key],
        (fallback as Record<string, unknown>)[key],
      );
    }
    return out;
  }
  return fallback;
}
