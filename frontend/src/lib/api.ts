const BASE = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:4001" : (()=>{throw new Error("VITE_API_URL missing")})());

let unauthorizedHook: (() => void) | null = null;
export function onUnauthorized(fn: (() => void) | null) {
  unauthorizedHook = fn;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  // Content-Type for mutations (CSRF layer: API rejects non-JSON writes with
  // 415). GET/HEAD skip it to avoid a needless preflight; DELETE sends it
  // even bodyless so the CSRF check passes.
  const method = (init?.method ?? "GET").toUpperCase();
  const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
  const isGetLike = ["GET", "HEAD", "OPTIONS"].includes(method);
  // 15s timeout so maps/external stalls never hang the UI forever.
  const timeout = typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
    ? AbortSignal.timeout(15000)
    : undefined;
  const signal = init?.signal ?? timeout ?? undefined;
  // One retry for idempotent GETs on network failure only (never on HTTP
  // errors, never for mutations) — smooths flaky mobile connections.
  const attempts = isGetLike && !init?.signal ? 2 : 1;
  let lastErr: unknown = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        credentials: "include",
        ...init,
        signal: i === 0 ? signal : timeout ?? undefined,
        headers: {
          ...(!isGetLike && isMutation ? { "Content-Type": "application/json" } : {}),
          ...((init?.headers as Record<string, string> | undefined) ?? {}),
        },
      });
      if (res.status === 401) {
        unauthorizedHook?.();
        throw new Error("Sign in required");
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
      if (!res.ok) throw new Error(body.error ? body.error + " (#"+res.status+")" : "Request failed (#"+res.status+")");
      return body as T;
    } catch (e) {
      // AbortError (user navigated / component unmounted) and HTTP errors
      // must not retry — only raw network failures get a second chance.
      if (e instanceof Error && (e.name === "AbortError" || /#\d{3}|Sign in required/.test(e.message))) throw e;
      lastErr = e;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 400));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Network failed — check your connection");
}

export async function post<T>(path: string, data: unknown): Promise<T> {
  return api<T>(path, { method: "POST", body: JSON.stringify(data) });
}
