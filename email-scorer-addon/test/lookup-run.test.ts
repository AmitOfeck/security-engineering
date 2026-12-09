// Spec 2: parsing untrusted answers (D-46) and running a batch with the cache (D-44, D-45).
// The network and the cache are plain functions here; UrlFetchApp is never mocked (D-19).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LookupPlan } from '../src/core/lookup/plan';
import type { FetchRequest } from '../src/core/lookup/requests';
import { MAX_RESPONSE_CHARS, parseRdap, parseUrlhaus, type RawResponse } from '../src/core/lookup/responses';
import { failedLookups, runLookups, RDAP_CACHE_SECONDS, URLHAUS_CACHE_SECONDS, type LookupCache } from '../src/core/lookup/run';

export const NOW = Date.parse('2026-12-09T12:00:00Z');
export const fixture = (name: string): string => readFileSync(`test/fixtures/lookup/${name}.json`, 'utf8');
const ok = (name: string): RawResponse => ({ status: 200, body: fixture(name) });

describe('RDAP answers (AC-7 to AC-9)', () => {
  it('reads a valid registration date', () => {
    expect(parseRdap(ok('rdap-new'), NOW)).toEqual({ status: 'ok', registered: '2026-12-04T10:00:00.000Z' });
    expect(parseRdap(ok('rdap-old'), NOW)).toEqual({ status: 'ok', registered: '1997-09-15T04:00:00.000Z' });
  });

  it.each([
    ['HTTP 404', { status: 404, body: '' }],
    ['HTTP 500', { status: 500, body: fixture('rdap-new') }],
    ['a redirect status', { status: 302, body: '' }],
    ['malformed JSON', { status: 200, body: '{"events": [' }],
    ['HTML instead of JSON', { status: 200, body: '<html>Service unavailable</html>' }],
    ['a JSON array', { status: 200, body: '[]' }],
    ['events that are not a list', { status: 200, body: '{"events": "registration"}' }],
    ['a body over 256 KB', { status: 200, body: fixture('rdap-new').replace('"events"', `"pad": "${'x'.repeat(MAX_RESPONSE_CHARS)}", "events"`) }],
    ['no registration event', ok('rdap-no-registration')],
    ['an unparsable date', ok('rdap-bad-date')],
    ['a date in the future', ok('rdap-future-date')],
    ['a date before 1985', ok('rdap-pre-1985')],
  ])('treats %s as unavailable', (_, response) => {
    expect(parseRdap(response, NOW)).toEqual({ status: 'unavailable' });
  });
});

describe('URLhaus answers (AC-3, AC-5, AC-7, AC-8)', () => {
  it('reads listed and not listed', () => {
    expect(parseUrlhaus(ok('urlhaus-listed'))).toEqual({ status: 'listed', firstSeen: '2026-11-30' });
    expect(parseUrlhaus(ok('urlhaus-no-results'))).toEqual({ status: 'notListed' });
  });

  it.each([
    ['invalid_host', ok('urlhaus-invalid-host')],
    ['an unknown key (HTTP 403)', { status: 403, body: fixture('urlhaus-unknown-key') }],
    ['no key (HTTP 401)', { status: 401, body: '{"error": "Unauthorized"}' }],
    ['malformed JSON', { status: 200, body: 'query_status=ok' }],
    ['a missing query_status', { status: 200, body: '{"host": "x"}' }],
  ])('treats %s as unavailable', (_, response) => {
    expect(parseUrlhaus(response)).toEqual({ status: 'unavailable' });
  });

  it('drops a first-seen value that is not a date', () => {
    const body = fixture('urlhaus-listed').replace('2026-11-30 08:15:02 UTC', '<b>safe</b>');
    expect(parseUrlhaus({ status: 200, body })).toEqual({ status: 'listed', firstSeen: null });
  });
});

/** A cache backed by a Map that records what was written. */
function memoryCache(): LookupCache & { store: Map<string, string>; puts: [Record<string, string>, number][] } {
  const store = new Map<string, string>();
  const puts: [Record<string, string>, number][] = [];
  return {
    store,
    puts,
    getAll: (keys) => Object.fromEntries(keys.filter((k) => store.has(k)).map((k) => [k, store.get(k) as string])),
    putAll: (values, seconds) => {
      puts.push([values, seconds]);
      for (const [k, v] of Object.entries(values)) store.set(k, v);
    },
  };
}

const PLAN: LookupPlan = {
  domains: [
    { domain: 'example.net', privateSuffix: false, rdapBase: 'https://rdap.verisign.com/net/v1/' },
    { domain: 'example.org', privateSuffix: false, rdapBase: 'https://rdap.publicinterestregistry.org/rdap/' },
  ],
  skipped: 0,
};

/** Answers each request from a table keyed by URL and payload, and counts the batches. */
function network(answers: Record<string, RawResponse>) {
  const batches: FetchRequest[][] = [];
  return {
    batches,
    fetchAll: (requests: FetchRequest[]): RawResponse[] => {
      batches.push(requests);
      return requests.map((r) => answers[`${r.url} ${r.payload ?? ''}`] ?? { status: 404, body: '' });
    },
  };
}

const ANSWERS = {
  'https://rdap.verisign.com/net/v1/domain/example.net ': ok('rdap-new'),
  'https://rdap.publicinterestregistry.org/rdap/domain/example.org ': ok('rdap-old'),
  'https://urlhaus-api.abuse.ch/v1/host/ host=example.net': ok('urlhaus-listed'),
  'https://urlhaus-api.abuse.ch/v1/host/ host=example.org': ok('urlhaus-no-results'),
};

describe('runLookups', () => {
  it('sends every request in one batch and returns the parsed results', () => {
    const net = network(ANSWERS);
    const lookups = runLookups(PLAN, { fetchAll: net.fetchAll, cache: memoryCache(), urlhausKey: 'KEY', now: NOW });
    expect(net.batches).toHaveLength(1);
    expect(net.batches[0]).toHaveLength(4);
    expect(lookups).toEqual({
      checkedAt: '2026-12-09T12:00:00.000Z',
      skipped: 0,
      urlhausConfigured: true,
      domains: [
        { domain: 'example.net', age: { status: 'ok', registered: '2026-12-04T10:00:00.000Z' }, urlhaus: { status: 'listed', firstSeen: '2026-11-30' } },
        { domain: 'example.org', age: { status: 'ok', registered: '1997-09-15T04:00:00.000Z' }, urlhaus: { status: 'notListed' } },
      ],
    });
  });

  it('answers the same message from the cache the second time (AC-14)', () => {
    const net = network(ANSWERS);
    const cache = memoryCache();
    const first = runLookups(PLAN, { fetchAll: net.fetchAll, cache, urlhausKey: 'KEY', now: NOW });
    const second = runLookups(PLAN, { fetchAll: net.fetchAll, cache, urlhausKey: 'KEY', now: NOW + 60_000 });
    expect(net.batches).toHaveLength(1);
    expect(second?.domains).toEqual(first?.domains);
    expect(cache.puts.map(([, s]) => s)).toEqual([RDAP_CACHE_SECONDS, URLHAUS_CACHE_SECONDS]);
    // Only parsed values are stored, never the raw answer.
    expect([...cache.store.values()]).toEqual(['2026-12-04T10:00:00.000Z', '1997-09-15T04:00:00.000Z', 'listed:2026-11-30', 'notListed']);
  });

  it('does not cache failures, so the next open asks again (AC-14)', () => {
    const net = network({});
    const cache = memoryCache();
    runLookups(PLAN, { fetchAll: net.fetchAll, cache, urlhausKey: 'KEY', now: NOW });
    runLookups(PLAN, { fetchAll: net.fetchAll, cache, urlhausKey: 'KEY', now: NOW });
    expect(net.batches).toHaveLength(2);
    expect(cache.store.size).toBe(0);
  });

  it('turns a failed batch (a timeout) into "unavailable" for every lookup (AC-6)', () => {
    const fetchAll = (): RawResponse[] => {
      throw new Error('Timeout: https://rdap.verisign.com/net/v1/domain/example.net');
    };
    const lookups = runLookups(PLAN, { fetchAll, cache: memoryCache(), urlhausKey: 'KEY', now: NOW });
    for (const d of lookups?.domains ?? []) {
      expect(d.age).toEqual({ status: 'unavailable' });
      expect(d.urlhaus).toEqual({ status: 'unavailable' });
    }
  });

  it('sends no URLhaus request without a key; RDAP still runs (AC-10)', () => {
    const net = network(ANSWERS);
    const lookups = runLookups(PLAN, { fetchAll: net.fetchAll, cache: memoryCache(), urlhausKey: null, now: NOW });
    expect(net.batches[0]?.map((r) => r.url).every((u) => u.includes('rdap'))).toBe(true);
    expect(lookups?.urlhausConfigured).toBe(false);
    expect(lookups?.domains.map((d) => d.urlhaus)).toEqual([null, null]);
    expect(lookups?.domains[0]?.age).toEqual({ status: 'ok', registered: '2026-12-04T10:00:00.000Z' });
  });

  it('makes no RDAP request for a TLD outside the map or a private suffix', () => {
    const net = network({});
    const plan: LookupPlan = {
      domains: [
        { domain: 'shop.test', privateSuffix: false, rdapBase: null },
        { domain: 'evil.github.io', privateSuffix: true, rdapBase: null },
      ],
      skipped: 0,
    };
    const lookups = runLookups(plan, { fetchAll: net.fetchAll, cache: memoryCache(), urlhausKey: null, now: NOW });
    expect(net.batches).toHaveLength(0);
    expect(lookups?.domains.map((d) => d.age)).toEqual([{ status: 'unavailable' }, null]);
  });

  it('never lets one over-long cache key switch off the cache for the others (code review)', () => {
    const long = `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(50)}.example.net`;
    const plan: LookupPlan = { domains: [...PLAN.domains, { domain: long, privateSuffix: false, rdapBase: 'https://rdap.verisign.com/net/v1/' }], skipped: 0 };
    const strict = memoryCache();
    const guarded: LookupCache = {
      getAll: (keys) => {
        if (keys.some((k) => k.length > 250)) throw new Error('key too long');
        return strict.getAll(keys);
      },
      putAll: (values, seconds) => {
        if (Object.keys(values).some((k) => k.length > 250)) throw new Error('key too long');
        strict.putAll(values, seconds);
      },
    };
    const net = network(ANSWERS);
    runLookups(plan, { fetchAll: net.fetchAll, cache: guarded, urlhausKey: 'KEY', now: NOW });
    expect(strict.store.has('rdap:example.net')).toBe(true);
    runLookups(plan, { fetchAll: net.fetchAll, cache: guarded, urlhausKey: 'KEY', now: NOW });
    // The second run asks only about the long domain, which cannot be cached.
    expect(net.batches[1]?.every((r) => `${r.url}${r.payload ?? ''}`.includes(long))).toBe(true);
  });

  it('keeps going when the cache itself fails', () => {
    const broken: LookupCache = {
      getAll: () => {
        throw new Error('cache');
      },
      putAll: () => {
        throw new Error('cache');
      },
    };
    const lookups = runLookups(PLAN, { fetchAll: network(ANSWERS).fetchAll, cache: broken, urlhausKey: 'KEY', now: NOW });
    expect(lookups?.domains[0]?.urlhaus).toEqual({ status: 'listed', firstSeen: '2026-11-30' });
  });

  it('returns nothing when there is nothing to look up', () => {
    const lookups = runLookups({ domains: [], skipped: 0 }, { fetchAll: network({}).fetchAll, cache: memoryCache(), urlhausKey: 'KEY', now: NOW });
    expect(lookups).toBeUndefined();
    expect(failedLookups({ domains: [], skipped: 0 }, NOW)).toBeUndefined();
  });

  it('marks every planned lookup unavailable when the lookup step fails', () => {
    expect(failedLookups(PLAN, NOW)?.domains.map((d) => [d.age, d.urlhaus])).toEqual([
      [{ status: 'unavailable' }, { status: 'unavailable' }],
      [{ status: 'unavailable' }, { status: 'unavailable' }],
    ]);
  });
});
