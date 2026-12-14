/** Deep-merges a partial dictionary over a full fallback. */
export function mergeDict(primary: unknown, fallback: unknown): unknown {
  if (process.env.NODE_ENV === "development") {
    const mismatch =
      primary !== undefined &&
      fallback !== undefined &&
      primary !== null &&
      fallback !== null &&
      (typeof primary !== typeof fallback ||
        Array.isArray(primary) !== Array.isArray(fallback));
    if (mismatch) {
      console.assert(false, "mergeDict type mismatch", typeof primary, typeof fallback);
    }
  }
  if (typeof primary === "string" && primary.trim().length > 0) return primary;
  if (Array.isArray(primary) && Array.isArray(fallback)) {
    const length = Math.max(primary.length, fallback.length);
    return Array.from({ length }, (_unused, index) =>
      index < primary.length && index < fallback.length
        ? mergeDict(primary[index], fallback[index])
        : (primary[index] ?? fallback[index]),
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
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      out[key] = mergeDict(source[key], base[key]);
    }
    return out;
  }
  if (primary === undefined) return fallback;
  return fallback === undefined ? primary : fallback;
}
