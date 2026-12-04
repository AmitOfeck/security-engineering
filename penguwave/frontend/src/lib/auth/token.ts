/**
 * The access token, in memory only (D-3, K9). Never written to Web Storage,
 * a cookie, the query cache or the URL. A reload drops it, and the refresh
 * cookie restores the session (D-106).
 */
let accessToken: string | null = null;

export const getAccessToken = (): string | null => {
  return accessToken;
};

export const setAccessToken = (token: string): void => {
  accessToken = token;
};

export const clearAccessToken = (): void => {
  accessToken = null;
};
