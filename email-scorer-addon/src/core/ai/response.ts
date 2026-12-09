// Reads the model's answer (D-10 safeguards 3, 4 and 10; D-53, D-56). The answer is untrusted:
// it is shaped by an email the attacker wrote. Anything that is not exactly the expected shape makes
// the whole answer "unavailable"; an item whose quote is not in the sent text is dropped.
import { ZERO_WIDTH } from '../normalize';
import type { RawResponse } from '../lookup/responses';
import { AI_PRESSURE_TYPES, AI_REQUEST_TYPES, type AiPressureType, type AiRequestType, type AiVerified } from '../types';
import { BIDI_CONTROLS } from './prepare';

/** A parse cap: a normal answer is under 5 KB (D-56). */
export const MAX_AI_RESPONSE_CHARS = 64 * 1024;
/** Longer quotes are dropped. The prompt asks for 150; the extra room absorbs counting differences (D-53). */
export const MAX_QUOTE_CHARS = 200;
/** Shorter quotes ("pay", "now") match almost any email, so they prove nothing (D-53). */
export const MIN_QUOTE_CHARS = 8;
/** Items kept per list; the rest are dropped (D-53). */
export const MAX_ITEMS = 5;

/** The model's output after the shape check, before quote verification. */
export type AiOutput = {
  requests: { type: AiRequestType; quote: string }[];
  pressure: { type: AiPressureType; quote: string }[];
};

const REQUEST_SET: ReadonlySet<string> = new Set(AI_REQUEST_TYPES);
const PRESSURE_SET: ReadonlySet<string> = new Set(AI_PRESSURE_TYPES);

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasExactKeys = (v: Record<string, unknown>, keys: string): boolean => Object.keys(v).sort().join(',') === keys;

function items<T extends string>(value: unknown, allowed: ReadonlySet<string>): { type: T; quote: string }[] | null {
  if (!Array.isArray(value)) return null;
  const out: { type: T; quote: string }[] = [];
  for (const item of value) {
    if (!isObject(item) || !hasExactKeys(item, 'quote,type')) return null;
    if (typeof item.type !== 'string' || !allowed.has(item.type) || typeof item.quote !== 'string') return null;
    out.push({ type: item.type as T, quote: item.quote });
  }
  return out;
}

/** Exactly `{requests, pressure}` with closed enums and string quotes; null for anything else. */
export function validateOutput(value: unknown): AiOutput | null {
  if (!isObject(value) || !hasExactKeys(value, 'pressure,requests')) return null;
  const requests = items<AiRequestType>(value.requests, REQUEST_SET);
  const pressure = items<AiPressureType>(value.pressure, PRESSURE_SET);
  return requests && pressure ? { requests, pressure } : null;
}

/**
 * A generateContent response: HTTP 200, within the size cap, no blocked prompt, exactly one
 * candidate that finished normally (`STOP`; a safety stop or a cut-off answer is not used). Its
 * text parts that are not thoughts are joined and must hold the JSON.
 */
export function parseAiResponse(response: RawResponse): AiOutput | null {
  if (response.status !== 200 || response.body.length > MAX_AI_RESPONSE_CHARS) return null;
  let message: unknown;
  try {
    message = JSON.parse(response.body);
  } catch {
    return null;
  }
  if (!isObject(message) || !Array.isArray(message.candidates) || message.candidates.length !== 1) return null;
  if (isObject(message.promptFeedback) && message.promptFeedback.blockReason !== undefined) return null;
  const candidate: unknown = message.candidates[0];
  if (!isObject(candidate) || candidate.finishReason !== 'STOP' || !isObject(candidate.content)) return null;
  const parts = candidate.content.parts;
  if (!Array.isArray(parts)) return null;
  const texts = parts.filter((p): p is Record<string, unknown> => isObject(p) && p.thought !== true && typeof p.text === 'string');
  if (texts.length === 0) return null;
  try {
    return validateOutput(JSON.parse(texts.map((p) => p.text as string).join('')));
  } catch {
    return null;
  }
}

/** The form both sides are compared in: NFKC, no invisible characters, lowercase, single spaces (D-53). */
export function matchForm(text: string): string {
  return text.normalize('NFKC').replace(ZERO_WIDTH, '').replace(BIDI_CONTROLS, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** What the card shows of a quote: the model's text without invisible or control characters. */
function shownQuote(quote: string): string {
  // eslint-disable-next-line no-control-regex -- control characters are removed on purpose.
  return quote.replace(ZERO_WIDTH, '').replace(BIDI_CONTROLS, '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Keeps an item only if its quote, in match form, is between the length limits and appears in the
 * sent text in match form. Duplicates are merged; at most MAX_ITEMS per list; everything else
 * counts as dropped (D-53). The sent text has no hidden text in it, so a quote taken from hidden
 * content can never verify.
 */
export function verifyOutput(output: AiOutput, sentText: string): AiVerified {
  const haystack = matchForm(sentText);
  let dropped = 0;
  function keep<T extends string>(list: { type: T; quote: string }[]): { type: T; quote: string }[] {
    const kept: { type: T; quote: string }[] = [];
    const seen = new Set<string>();
    for (const item of list) {
      const needle = matchForm(item.quote);
      const ok = needle.length >= MIN_QUOTE_CHARS && Array.from(item.quote).length <= MAX_QUOTE_CHARS && haystack.includes(needle);
      const key = `${item.type}\u0000${needle}`;
      if (!ok || kept.length >= MAX_ITEMS) dropped += 1;
      else if (!seen.has(key)) {
        seen.add(key);
        kept.push({ type: item.type, quote: shownQuote(item.quote) });
      }
    }
    return kept;
  }
  const requests = keep(output.requests);
  const pressure = keep(output.pressure);
  return { requests, pressure, dropped };
}
