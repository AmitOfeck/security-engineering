/** Session lifetimes (D-61), in one place. */

/** A session ends after this long without a refresh. */
export const SESSION_IDLE_MS = 60 * 60 * 1000;
/** A session ends this long after login, however often it is refreshed. */
export const SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000;
