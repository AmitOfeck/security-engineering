// Runs the AI step for one email (D-56, D-57). Pure: the network call, the cache, the key and the
// nonce are passed in by src/net/ai.ts, so every failure path is tested in Node without mocking
// Apps Script. It never throws, and it logs nothing.
import type { Context } from '../context';
import type { FetchRequest } from '../lookup/requests';
import type { RawResponse } from '../lookup/responses';
import type { AiResult, AiVerified } from '../types';
import { aiText } from './prepare';
import { AI_MODEL, AI_PROMPT_VERSION, buildAiRequest } from './request';
import { parseAiResponse, validateOutput, verifyOutput } from './response';

/** Cached answers are kept 6 hours, the Apps Script cache maximum (D-56). */
export const AI_CACHE_SECONDS = 6 * 60 * 60;

export type AiDeps = {
  /** Sends one request; may throw (timeout, network, a host the allowlist blocks). */
  fetch(request: FetchRequest): RawResponse;
  cache: { get(key: string): string | null; put(key: string, value: string, seconds: number): void };
  /** The Gemini API key, or null when it is not configured. */
  key: string | null;
  /** A fresh random value for this request's delimiters. */
  nonce: string;
};

/** What to do for this email, decided before any key is read or request built (D-57). */
export type AiPlan = { kind: 'off' } | { kind: 'skippedTrusted' } | { kind: 'send'; text: string; messageId: string | null };

/**
 * Gmail message ids: hex (`1a25b49c1cb57320`) in the API, `msg-f:<decimal>` in add-on events
 * (seen in the Gmail test). Anything else is not used in a cache key.
 */
const MESSAGE_ID = /^[A-Za-z0-9_:-]{1,64}$/;

/**
 * - Off (the default): nothing is built, read or sent.
 * - A trusted sender that Gmail verified: its wording checks are skipped (D-36, D-50), so its text is not sent.
 * - Otherwise: send the cleaned, masked text.
 */
export function planAi(ctx: Context, enabled: boolean, trustedAndVerified: boolean, messageId: string | undefined): AiPlan {
  if (!enabled) return { kind: 'off' };
  if (trustedAndVerified) return { kind: 'skippedTrusted' };
  return { kind: 'send', text: aiText(ctx), messageId: messageId && MESSAGE_ID.test(messageId) ? messageId : null };
}

/** The prompt version and the model are in the key, so a change to either never serves an old answer. */
export const aiCacheKey = (messageId: string): string => `ai:${AI_PROMPT_VERSION}:${AI_MODEL}:${messageId}`;

/** A cached value: the verified answer; it is validated and verified again on read (cache is untrusted). */
function readCached(value: string | null, text: string): AiVerified | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const { requests, pressure, dropped } = parsed as Record<string, unknown>;
    const output = validateOutput({ requests, pressure });
    if (!output || typeof dropped !== 'number' || !Number.isInteger(dropped) || dropped < 0 || dropped > 1000) return null;
    const verified = verifyOutput(output, text);
    return { ...verified, dropped: dropped + verified.dropped };
  } catch {
    return null;
  }
}

export function runAi(plan: AiPlan, deps: AiDeps): AiResult | undefined {
  if (plan.kind === 'off') return undefined;
  if (plan.kind === 'skippedTrusted') return { status: 'skippedTrusted' };
  if (!deps.key) return { status: 'notConfigured' };
  const sentChars = Array.from(plan.text).length;
  // An empty body has nothing to read: no request, and no findings (same as the no-AI result).
  if (sentChars === 0) return { status: 'ok', sentChars: 0, requests: [], pressure: [], dropped: 0 };

  const cacheKey = plan.messageId ? aiCacheKey(plan.messageId) : null;
  if (cacheKey) {
    let cached: AiVerified | null = null;
    try {
      cached = readCached(deps.cache.get(cacheKey), plan.text);
    } catch {
      // A cache failure only costs a repeat request.
    }
    if (cached) return { status: 'ok', sentChars, ...cached };
  }

  let response: RawResponse;
  try {
    response = deps.fetch(buildAiRequest(plan.text, deps.nonce, deps.key));
  } catch {
    return { status: 'unavailable', sentChars };
  }
  const output = parseAiResponse(response);
  if (!output) return { status: 'unavailable', sentChars };
  const verified = verifyOutput(output, plan.text);
  if (cacheKey) {
    try {
      deps.cache.put(cacheKey, JSON.stringify(verified), AI_CACHE_SECONDS);
    } catch {
      // Not cached; the next open asks again.
    }
  }
  return { status: 'ok', sentChars, ...verified };
}
