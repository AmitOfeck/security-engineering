// The only code that sends the AI request (D-19, D-55). Like adapter.ts, it hands the real network,
// the per-user cache and a fresh nonce to the pure runAi and decides nothing itself. It logs nothing:
// no text, response or key ever reaches a log line. The key comes from src/storage/.
import type { FetchRequest } from '../core/lookup/requests';
import { runAi, type AiPlan } from '../core/ai/run';
import type { AiResult } from '../core/types';

function fetchOne(request: FetchRequest): { status: number; body: string } {
  // The request object is passed as built, so what the tests inspect is what is sent.
  const { url, ...params } = request;
  const response = UrlFetchApp.fetch(url, params as unknown as GoogleAppsScript.URL_Fetch.URLFetchRequestOptions);
  return { status: response.getResponseCode(), body: response.getContentText() };
}

export function askAi(plan: AiPlan, key: string | null): AiResult | undefined {
  const cache = CacheService.getUserCache();
  return runAi(plan, {
    fetch: fetchOne,
    cache: { get: (k) => cache.get(k), put: (k, v, seconds) => cache.put(k, v, seconds) },
    key,
    // 128 random bits from Apps Script's UUID generator, hex only, so it cannot break the tag.
    nonce: Utilities.getUuid().replace(/-/g, ''),
  });
}
