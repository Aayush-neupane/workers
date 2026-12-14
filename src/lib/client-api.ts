export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string[]> };

const DEFAULT_TIMEOUT_MS = 15_000;

/** Browser-side JSON call. Errors are always shaped by the API contract. */
export async function postJson<T>(
  path: string,
  body: unknown,
  headers?: Record<string, string>,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ApiResult<T>> {
  return request<T>(path, "POST", body, headers, timeoutMs);
}

export async function patchJson<T>(
  path: string,
  body: unknown,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ApiResult<T>> {
  return request<T>(path, "PATCH", body, undefined, timeoutMs);
}

export async function deleteJson<T>(
  path: string,
  body?: unknown,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ApiResult<T>> {
  return request<T>(path, "DELETE", body, undefined, timeoutMs);
}

export async function getJson<T>(
  path: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ApiResult<T>> {
  return request<T>(path, "GET", undefined, undefined, timeoutMs);
}

async function request<T>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body: unknown,
  extraHeaders?: Record<string, string>,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      signal: AbortSignal.timeout(timeoutMs),
    });

    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const error = (payload as { error?: { code?: string; message?: string; fieldErrors?: Record<string, string[]> } })
        ?.error;
      return {
        ok: false,
        code: error?.code ?? "INTERNAL",
        message: error?.message ?? "That did not work. Try again.",
        fieldErrors: error?.fieldErrors,
      };
    }

    // Validate the envelope instead of casting: a 200 without `data` (an
    // HTML error page proxied as JSON, a truncated body) is an error result.
    if (
      payload === null ||
      typeof payload !== "object" ||
      !("data" in (payload as Record<string, unknown>))
    ) {
      return { ok: false, code: "INTERNAL", message: "Unexpected response. Try again." };
    }

    return { ok: true, data: (payload as { data: T }).data };
  } catch {
    return { ok: false, code: "NETWORK", message: "Check your connection and try again." };
  }
}
