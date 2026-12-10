export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string[]> };

/** Browser-side JSON call. Errors are always shaped by the API contract. */
export async function postJson<T>(
  path: string,
  body: unknown,
  headers?: Record<string, string>,
): Promise<ApiResult<T>> {
  return request<T>(path, "POST", body, headers);
}

export async function patchJson<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return request<T>(path, "PATCH", body);
}

export async function deleteJson<T>(path: string, body?: unknown): Promise<ApiResult<T>> {
  return request<T>(path, "DELETE", body);
}

export async function getJson<T>(path: string): Promise<ApiResult<T>> {
  return request<T>(path, "GET", undefined);
}

async function request<T>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body: unknown,
  extraHeaders?: Record<string, string>,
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

    return { ok: true, data: (payload as { data: T }).data };
  } catch {
    return { ok: false, code: "NETWORK", message: "Check your connection and try again." };
  }
}
