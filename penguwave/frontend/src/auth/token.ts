/**
 * The access token, in memory only (D-3, K9). Never written to localStorage,
 * sessionStorage, a cookie, the query cache or the URL. A reload drops it, and
 * the refresh cookie restores the session (D-106).
 */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}
