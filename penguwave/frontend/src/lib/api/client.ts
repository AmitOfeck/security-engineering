import { getAccessToken } from "@/lib/auth/token";
import { ApiError, parseRetryAfter } from "./errors";

// Same origin: Vite proxies /api to the backend in development (D-10)
const API_BASE = "/api";

// Login, refresh and logout are authenticated by the refresh cookie, never
// by the access token (D-3), so the token is not sent to them.
const COOKIE_ROUTES = new Set(["/auth/login", "/auth/refresh", "/auth/logout"]);

/**
 * Called when a request gets 401: refreshes the session and says whether to
 * retry. Registered by auth/session.ts, so this file does not import it.
 */
type UnauthorizedHandler = () => Promise<boolean>;
let onUnauthorized: UnauthorizedHandler | null = null;

export const setUnauthorizedHandler = (handler: UnauthorizedHandler): void => {
  onUnauthorized = handler;
};

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
}

/**
 * The only function that calls `fetch` (frontend.md, D-111). It checks every
 * status: a non-2xx response or a network failure becomes an ApiError (K11).
 * A 401 outside the cookie routes waits for one refresh and is retried once.
 */
export const request = async <T>(path: string, options: RequestOptions = {}, isRetry = false): Promise<T> => {
  const { method = "GET", body } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const token = getAccessToken();
  if (token && !COOKIE_ROUTES.has(path)) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0);
  }

  if (res.status === 401 && !isRetry && !COOKIE_ROUTES.has(path) && onUnauthorized && (await onUnauthorized())) {
    return request<T>(path, options, true);
  }
  if (!res.ok) {
    throw new ApiError(res.status, await errorMessageOf(res), parseRetryAfter(res.headers.get("Retry-After")));
  }
  return (await res.json()) as T;
};

/** The API's `{ "error": string }`, or nothing when the body is something else. */
const errorMessageOf = async (res: Response): Promise<string | undefined> => {
  try {
    const data: unknown = await res.json();
    if (typeof data === "object" && data !== null && "error" in data && typeof data.error === "string") {
      return data.error;
    }
  } catch {
    // Not JSON (for example a proxy's HTML error page): show the generic message.
  }
  return undefined;
};
