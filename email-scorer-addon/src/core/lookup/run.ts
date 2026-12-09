// Runs the lookups for one email: cache first, then one batch for the misses, then cache the
// successes (D-44, D-45). Pure: the network, the cache, the key and the clock are passed in by
// src/net/adapter.ts, so this logic is tested in Node without mocking Apps Script.
import type { AgeResult, DomainLookup, Lookups, UrlhausResult } from '../types';
import type { LookupPlan } from './plan';
import { rdapRequest, urlhausRequest, type FetchRequest } from './requests';
import { parseRdap, parseUrlhaus, validRegistrationDate, type RawResponse } from './responses';

export const RDAP_CACHE_SECONDS = 6 * 60 * 60;
export const URLHAUS_CACHE_SECONDS = 60 * 60;

export type LookupCache = {
  getAll(keys: string[]): Record<string, string>;
  putAll(values: Record<string, string>, expirationSeconds: number): void;
};

export type LookupDeps = {
  /** Sends every request in one batch; throws if the batch fails (for example a timeout). */
  fetchAll(requests: FetchRequest[]): RawResponse[];
  cache: LookupCache;
  /** The URLhaus Auth-Key, or null when it is not configured. */
  urlhausKey: string | null;
  now: number;
};

const rdapKey = (domain: string): string => `rdap:${domain}`;
const urlhausKey = (domain: string): string => `urlhaus:${domain}`;

/** The Apps Script cache rejects keys over 250 characters, and one bad key fails the whole call. */
export const MAX_CACHE_KEY = 250;
const cacheable = (key: string): boolean => key.length <= MAX_CACHE_KEY;
const onlyCacheable = (values: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(values).filter(([key]) => cacheable(key)));

function cachedAge(value: string | undefined, now: number): AgeResult | null {
  if (!value) return null;
  const registered = validRegistrationDate(value, now);
  return registered ? { status: 'ok', registered } : null;
}

function cachedUrlhaus(value: string | undefined): UrlhausResult | null {
  if (value === 'notListed') return { status: 'notListed' };
  const listed = value?.startsWith('listed:') ? value.slice('listed:'.length) : null;
  if (listed === null) return null;
  return { status: 'listed', firstSeen: /^\d{4}-\d{2}-\d{2}$/.test(listed) ? listed : null };
}

/** Returns undefined when there is nothing to look up, so the card shows no lookup lines. */
export function runLookups(plan: LookupPlan, deps: LookupDeps): Lookups | undefined {
  if (plan.domains.length === 0 && plan.skipped === 0) return undefined;
  const { now, urlhausKey: key } = deps;

  let cached: Record<string, string> = {};
  try {
    // A very long domain would make its key too long; it is looked up uncached, never letting
    // it switch off the cache for the other domains (code review).
    cached = deps.cache.getAll(plan.domains.flatMap((d) => [rdapKey(d.domain), urlhausKey(d.domain)]).filter(cacheable));
  } catch {
    // A cache failure only costs a repeat request.
  }

  const results: DomainLookup[] = plan.domains.map((d) => ({
    domain: d.domain,
    age: d.privateSuffix ? null : d.rdapBase ? cachedAge(cached[rdapKey(d.domain)], now) : { status: 'unavailable' },
    urlhaus: key ? cachedUrlhaus(cached[urlhausKey(d.domain)]) : null,
  }));

  // Build one batch for everything the cache did not answer. Only fresh successes are cached,
  // so a cached answer never has its lifetime extended, and a failure is retried next time (D-45).
  const ages: Record<string, string> = {};
  const listings: Record<string, string> = {};
  const requests: FetchRequest[] = [];
  const apply: ((response: RawResponse | null) => void)[] = [];
  plan.domains.forEach((d, i) => {
    const result = results[i] as DomainLookup;
    const rdap = d.privateSuffix ? null : rdapRequest(d);
    if (rdap && result.age === null) {
      requests.push(rdap);
      apply.push((r) => {
        result.age = r ? parseRdap(r, now) : { status: 'unavailable' };
        if (result.age.status === 'ok') ages[rdapKey(d.domain)] = result.age.registered;
      });
    }
    if (key && result.urlhaus === null) {
      requests.push(urlhausRequest(d.domain, key));
      apply.push((r) => {
        result.urlhaus = r ? parseUrlhaus(r) : { status: 'unavailable' };
        if (result.urlhaus.status === 'notListed') listings[urlhausKey(d.domain)] = 'notListed';
        if (result.urlhaus.status === 'listed') listings[urlhausKey(d.domain)] = `listed:${result.urlhaus.firstSeen ?? ''}`;
      });
    }
  });

  if (requests.length > 0) {
    let responses: (RawResponse | null)[];
    try {
      responses = deps.fetchAll(requests);
    } catch {
      responses = [];
    }
    apply.forEach((fn, i) => fn(responses[i] ?? null));

    try {
      const freshAges = onlyCacheable(ages);
      const freshListings = onlyCacheable(listings);
      if (Object.keys(freshAges).length > 0) deps.cache.putAll(freshAges, RDAP_CACHE_SECONDS);
      if (Object.keys(freshListings).length > 0) deps.cache.putAll(freshListings, URLHAUS_CACHE_SECONDS);
    } catch {
      // Not cached; the next open asks again.
    }
  }

  return { checkedAt: new Date(now).toISOString(), domains: results, skipped: plan.skipped, urlhausConfigured: key !== null };
}

/** Every planned lookup marked "unavailable": used when the lookup step itself fails. */
export function failedLookups(plan: LookupPlan, now: number): Lookups | undefined {
  if (plan.domains.length === 0 && plan.skipped === 0) return undefined;
  const unavailable = { status: 'unavailable' } as const;
  return {
    checkedAt: new Date(now).toISOString(),
    domains: plan.domains.map((d) => ({ domain: d.domain, age: d.privateSuffix ? null : unavailable, urlhaus: unavailable })),
    skipped: plan.skipped,
    urlhausConfigured: true,
  };
}
