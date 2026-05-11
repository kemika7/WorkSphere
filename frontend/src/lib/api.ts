const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

const TOKEN_KEY = "ws.access_token";
const REFRESH_KEY = "ws.refresh_token";

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

export const tokenStore = {
  get: () => safeGet(TOKEN_KEY),
  set: (token: string) => safeSet(TOKEN_KEY, token),
  getRefresh: () => safeGet(REFRESH_KEY),
  setRefresh: (token: string) => safeSet(REFRESH_KEY, token),
  clear: () => {
    safeSet(TOKEN_KEY, null);
    safeSet(REFRESH_KEY, null);
  },
};

export class ApiError extends Error {
  constructor(public status: number, public detail: string) {
    super(detail);
  }
}

async function request<T>(
  path: string,
  init: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const { auth = true, headers, ...rest } = init;
  const finalHeaders = new Headers(headers);
  finalHeaders.set("Content-Type", "application/json");
  if (auth) {
    const token = tokenStore.get();
    if (token) finalHeaders.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...rest, headers: finalHeaders });
  } catch (err) {
    throw new ApiError(0, `Network error: could not reach ${BASE}`);
  }
  if (!res.ok) {
    let detail: unknown = res.statusText;
    try {
      const data = await res.json();
      detail = data.detail ?? detail;
    } catch {
      /* ignore */
    }
    // 422 validation errors arrive as an array — surface the first message.
    if (Array.isArray(detail)) {
      const first = detail[0] as { msg?: string } | undefined;
      detail = first?.msg ?? "Invalid request";
    }
    throw new ApiError(
      res.status,
      typeof detail === "string" ? detail : "Request failed",
    );
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string, init: RequestInit & { auth?: boolean } = {}) =>
    request<T>(path, { ...init, method: "GET" }),
  post: <T>(path: string, body?: unknown, init: RequestInit & { auth?: boolean } = {}) =>
    request<T>(path, { ...init, method: "POST", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown, init: RequestInit & { auth?: boolean } = {}) =>
    request<T>(path, { ...init, method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  del: <T>(path: string, init: RequestInit & { auth?: boolean } = {}) =>
    request<T>(path, { ...init, method: "DELETE" }),
};
