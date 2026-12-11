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
    typeof primary === "object" &&
    !Array.isArray(primary) &&
    (fallback === undefined ||
      (fallback !== null && typeof fallback === "object" && !Array.isArray(fallback)))
  ) {
    const source = primary as Record<string, unknown>;
    const base = (fallback ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(base), ...Object.keys(source)])) {
      out[key] = mergeDict(source[key], base[key]);
    }
    return out;
  }
  if (primary === undefined) return fallback;
  return fallback === undefined ? primary : fallback;
}
