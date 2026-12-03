/** Lifetimes, names and claims of the authentication scheme, in one place. */

/** Access token lifetime: 15 minutes (D-3). */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
/** A session ends after this long without a refresh (D-61). */
export const SESSION_IDLE_MS = 60 * 60 * 1000;
/** A session ends this long after login, however often it is refreshed (D-61). */
export const SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000;

/** Refresh cookie (D-66). The prefix makes browsers require `Secure`. */
export const REFRESH_COOKIE = '__Secure-refresh_token';
/** The cookie reaches only refresh and logout (D-3). */
export const REFRESH_COOKIE_PATH = '/api/auth';

/** Access-token identity checks (D-68). */
export const ACCESS_TOKEN_TYPE = 'at+jwt';
export const JWT_ISSUER = 'penguwave';
export const JWT_AUDIENCE = 'penguwave-api';
