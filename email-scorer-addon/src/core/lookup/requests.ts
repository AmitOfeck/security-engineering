// Builds the outbound requests as plain data (D-44, D-47). The network adapter passes them to
// Apps Script's fetchAll unchanged, so the tests here see exactly what leaves Google.
import type { PlannedDomain } from './plan';

export const URLHAUS_HOST_ENDPOINT = 'https://urlhaus-api.abuse.ch/v1/host/';
export const TIMEOUT_SECONDS = 5;

/** The Apps Script fetch options we use, as plain data. */
export type FetchRequest = {
  url: string;
  method: 'get' | 'post';
  headers: Record<string, string>;
  contentType?: string;
  payload?: string;
  timeoutSeconds: number;
  followRedirects: false;
  muteHttpExceptions: true;
  validateHttpsCertificates: true;
};

const COMMON = {
  timeoutSeconds: TIMEOUT_SECONDS,
  // Never follow a redirect: no request may reach a host the manifest does not list (TH-17).
  followRedirects: false,
  // A 404 or 500 becomes "unavailable" for that domain instead of failing the batch.
  muteHttpExceptions: true,
  validateHttpsCertificates: true,
} as const;

/** GET <base>domain/<name> (RFC 9082 section 3.1.3). The domain was validated by planLookups. */
export function rdapRequest(planned: PlannedDomain): FetchRequest | null {
  if (!planned.rdapBase) return null;
  return {
    url: `${planned.rdapBase}domain/${planned.domain}`,
    method: 'get',
    headers: { Accept: 'application/rdap+json' },
    ...COMMON,
  };
}

/** POST host=<name> with the Auth-Key header (URLhaus API, "Query host information"). */
export function urlhausRequest(domain: string, key: string): FetchRequest {
  return {
    url: URLHAUS_HOST_ENDPOINT,
    method: 'post',
    headers: { 'Auth-Key': key },
    contentType: 'application/x-www-form-urlencoded',
    payload: `host=${encodeURIComponent(domain)}`,
    ...COMMON,
  };
}
