/**
 * Every failed API call becomes an ApiError (D-112). `status` is 0 when the
 * server could not be reached. `serverMessage` is the API's `{ error }`
 * string, shown only for the statuses where it is meant for the user.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly serverMessage: string | undefined;
  readonly retryAfter: number | undefined;

  constructor(status: number, serverMessage?: string, retryAfter?: number) {
    super(serverMessage ?? `Request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.serverMessage = serverMessage;
    this.retryAfter = retryAfter;
  }
}

export const isApiError = (error: unknown, status?: number): error is ApiError => {
  return error instanceof ApiError && (status === undefined || error.status === status);
};

/** Where the error happened, when that changes what the user should read. */
export type ErrorContext = "login" | "default";

export const GENERIC_MESSAGE = "Something went wrong. Try again later.";
export const NETWORK_MESSAGE = "Cannot reach the server. Check your connection and try again.";
export const NO_ACCESS_MESSAGE = "You do not have access to this page.";
export const SESSION_ENDED_MESSAGE = "Your session has ended. Sign in again.";
export const LOGIN_FAILED_MESSAGE = "Invalid email or password";

/**
 * The one place that turns an error into text for the user (D-112). The result
 * is always rendered as plain text. A 401 at login has one fixed message, so
 * the page never hints whether an account exists (D-15).
 */
export const messageFor = (error: unknown, context: ErrorContext = "default"): string => {
  if (!(error instanceof ApiError)) {
    return GENERIC_MESSAGE;
  }
  switch (error.status) {
    case 0:
      return NETWORK_MESSAGE;
    case 401:
      return context === "login" ? LOGIN_FAILED_MESSAGE : SESSION_ENDED_MESSAGE;
    case 403:
      return NO_ACCESS_MESSAGE;
    case 429:
      return error.retryAfter === undefined
        ? "Too many requests. Try again later."
        : `Too many requests. Try again in ${error.retryAfter} seconds.`;
    case 400:
    case 404:
    case 409:
      return error.serverMessage ?? GENERIC_MESSAGE;
    default:
      return GENERIC_MESSAGE;
  }
};

/** `Retry-After` in whole seconds; the API sends seconds (D-63). */
export const parseRetryAfter = (value: string | null): number | undefined => {
  if (value === null || !/^[0-9]{1,6}$/.test(value)) {
    return undefined;
  }
  return Number(value);
};
