/** Lifetimes, names and claims of the authentication scheme, in one place. */
import type { Permission } from '../../../shared/types/index.js';

/** Access token lifetime: 15 minutes. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** Refresh cookie. The prefix makes browsers require `Secure`. */
export const REFRESH_COOKIE = '__Secure-refresh_token';
/** The cookie reaches only refresh and logout. */
export const REFRESH_COOKIE_PATH = '/api/auth';

/** Access-token identity checks. */
export const ACCESS_TOKEN_TYPE = 'at+jwt';
export const JWT_ISSUER = 'penguwave';
export const JWT_AUDIENCE = 'penguwave-api';

/**
 * Routes that need one of these permissions are checked against the
 * database on every request, not only against the token: a
 * disabled or demoted admin, or a logged-out session, is refused at once.
 * Every other route trusts the token until it expires, at most 15 minutes
 * (see D-150).
 */
export const FRESH_CHECK_PERMISSIONS: readonly Permission[] = ['users:manage'];
