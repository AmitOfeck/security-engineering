// Parses RDAP and URLhaus answers (D-46). Every response is untrusted: anything that is not
// exactly the expected shape is "unavailable", never a guess and never a silent "not found".
import type { AgeResult, UrlhausResult } from '../types';

/** A parse cap, not a download cap: the body is already in memory when this is checked (D-46). */
export const MAX_RESPONSE_CHARS = 256 * 1024;

/** The first .com registrations date from 1985; anything earlier is a broken answer. */
const EARLIEST = Date.UTC(1985, 0, 1);
const ONE_DAY = 24 * 60 * 60 * 1000;

/** RFC 3339 date-time, as RDAP requires (RFC 9083 section 4.5). */
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/i;
/** URLhaus `firstseen`: "2019-01-19 01:33:26 UTC". */
const URLHAUS_DATE = /^(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}:\d{2} UTC$/;

export type RawResponse = { status: number; body: string };

const UNAVAILABLE = { status: 'unavailable' } as const;

function readJsonObject(response: RawResponse): Record<string, unknown> | null {
  if (response.status !== 200 || response.body.length > MAX_RESPONSE_CHARS) return null;
  try {
    const value: unknown = JSON.parse(response.body);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A valid registration time as an ISO string, or null. */
export function validRegistrationDate(value: unknown, now: number): string | null {
  if (typeof value !== 'string' || !RFC3339.test(value)) return null;
  const time = Date.parse(value);
  if (Number.isNaN(time) || time < EARLIEST || time > now + ONE_DAY) return null;
  return new Date(time).toISOString();
}

export function parseRdap(response: RawResponse, now: number): AgeResult {
  const json = readJsonObject(response);
  if (!json || !Array.isArray(json.events)) return UNAVAILABLE;
  for (const event of json.events as unknown[]) {
    if (event === null || typeof event !== 'object') continue;
    const { eventAction, eventDate } = event as Record<string, unknown>;
    if (eventAction !== 'registration') continue;
    const registered = validRegistrationDate(eventDate, now);
    return registered ? { status: 'ok', registered } : UNAVAILABLE;
  }
  return UNAVAILABLE;
}

export function parseUrlhaus(response: RawResponse): UrlhausResult {
  const json = readJsonObject(response);
  if (!json || typeof json.query_status !== 'string') return UNAVAILABLE;
  if (json.query_status === 'no_results') return { status: 'notListed' };
  if (json.query_status !== 'ok') return UNAVAILABLE;
  const seen = typeof json.firstseen === 'string' ? URLHAUS_DATE.exec(json.firstseen) : null;
  const day = seen && !Number.isNaN(Date.parse(seen[1] as string)) ? (seen[1] as string) : null;
  return { status: 'listed', firstSeen: day };
}
