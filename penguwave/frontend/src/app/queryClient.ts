import { QueryClient, type QueryClientConfig } from "@tanstack/react-query";
import { isApiError } from "@/lib/api/errors";

/**
 * Retry only what can succeed on a second try (D-112): network failures and
 * 5xx, at most twice. A 4xx never changes on retry, and retrying a 429 makes
 * the rate limit worse (D-63, D-80).
 */
export const shouldRetry = (failureCount: number, error: unknown): boolean => {
  if (isApiError(error) && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 2;
};

/**
 * The cache lives in memory only and is never persisted (D-52). The access
 * token is never stored in it (D-3).
 */
export const createQueryClient = (overrides: { retryDelay?: number } = {}): QueryClient => {
  const config: QueryClientConfig = {
    defaultOptions: {
      queries: { retry: shouldRetry, ...overrides },
      mutations: { retry: false },
    },
  };
  return new QueryClient(config);
};

/** The app's one query client. auth/session.ts clears it when a session ends. */
export const queryClient = createQueryClient();
