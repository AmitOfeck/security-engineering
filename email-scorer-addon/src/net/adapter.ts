// The only code that calls UrlFetchApp and CacheService (D-19, D-44, D-45). It hands the real
// network, cache and clock to the pure runLookups and decides nothing itself. It logs nothing:
// no domain, response or key ever reaches a log line. The key comes from src/storage/ (D-47).
import type { LookupPlan } from '../core/lookup/plan';
import type { FetchRequest } from '../core/lookup/requests';
import { runLookups } from '../core/lookup/run';
import type { Lookups } from '../core/types';

function fetchAll(requests: FetchRequest[]): { status: number; body: string }[] {
  // The request objects are passed as built, so what the tests inspect is what is sent.
  const params = requests as unknown as GoogleAppsScript.URL_Fetch.URLFetchRequest[];
  return UrlFetchApp.fetchAll(params).map((r) => ({ status: r.getResponseCode(), body: r.getContentText() }));
}

export function lookUp(plan: LookupPlan, urlhausKey: string | null): Lookups | undefined {
  const cache = CacheService.getUserCache();
  return runLookups(plan, {
    fetchAll,
    cache: {
      getAll: (keys) => cache.getAll(keys),
      putAll: (values, seconds) => cache.putAll(values, seconds),
    },
    urlhausKey,
    now: Date.now(),
  });
}
