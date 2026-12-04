/** Lifetimes, names and claims of the authentication scheme, in one place. */

/** Access token lifetime: 15 minutes (D-3). */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** Refresh cookie (D-66). The prefix makes browsers require `Secure`. */
export const REFRESH_COOKIE = '__Secure-refresh_token';
/** The cookie reaches only refresh and logout (D-3). */
export const REFRESH_COOKIE_PATH = '/api/auth';

/** Access-token identity checks (D-68). */
export const ACCESS_TOKEN_TYPE = 'at+jwt';
export const JWT_ISSUER = 'penguwave';
export const JWT_AUDIENCE = 'penguwave-api';
