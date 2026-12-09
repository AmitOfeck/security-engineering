// What the AI layer may send (D-10 safeguards 7 and 8, D-51). Pure: the text is built from the
// already-parsed context, so hidden text is gone before this runs (D-11), and every rule here is
// tested on the exact string that leaves Google.
import type { Context } from '../context';
import { ZERO_WIDTH } from '../normalize';

/** At most this many characters are sent. Longer mail keeps its start and its end (D-51). */
export const AI_MAX_CHARS = 6000;
export const AI_HEAD_CHARS = 4000;
export const AI_CUT_MARKER = '\n[\u2026]\n';
const AI_TAIL_CHARS = AI_MAX_CHARS - AI_HEAD_CHARS - AI_CUT_MARKER.length;

/** Direction controls (bidi) and line/paragraph separators: never sent, never shown (TH-3). */
export const BIDI_CONTROLS = /[\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c\u2028\u2029]/g;
// eslint-disable-next-line no-control-regex -- C0 and C1 controls except tab and newline are dropped on purpose.
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
/** A web address with a scheme, or one starting with `www.`. Everything after the host is dropped. */
const URL = /(?<![\w@.-])(?:https?:\/\/|www\.)[^\s<>"'()[\]{}]+/gi;
/** A link without a scheme or `www.` (`evil.example/reset?t=...`): a host, then a path, query or fragment. */
const BARE_LINK = /(?<![\w@.\-/:])(?:[a-z0-9-]+\.)+[a-z]{2,}[/?#][^\s<>"'()[\]{}]*/gi;
const URL_HOST = /^(?:https?:\/\/)?(?:[^@/?#\s]*@)?([^/:?#\s]+)/i;
/** A word of 6+ letters and digits with at least 2 digits: one-time codes, IBAN parts, reference ids. */
const ALNUM_WORD = /\b[A-Za-z0-9]{6,}\b/g;
/** 4 or more digits, allowing single spaces, dots, dashes or slashes between groups: codes, card and account numbers. */
const DIGIT_RUN = /\d(?:[ .\-/]?\d){3,}/g;

export const MASKS = { email: '[email]', code: '[code]', number: '[number]' } as const;

/** Visible text only, Unicode normalized, invisible and control characters removed, spacing tidied. */
export function cleanText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(ZERO_WIDTH, '')
    .replace(BIDI_CONTROLS, '')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROLS, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function linkHost(url: string): string {
  const host = (URL_HOST.exec(url)?.[1] ?? '').toLowerCase().replace(/\.$/, '');
  return host ? `[link: ${host}]` : '[link]';
}

/**
 * Masks what the provider does not need to judge intent (D-51): addresses, the path and query of
 * every link, with or without a scheme (they can carry tokens), codes and long numbers. Order matters: links before addresses
 * (so a `user:pw@host` link loses its password with its path), codes before digit runs (so
 * `AB123456` is one mask).
 */
export function maskText(text: string): string {
  return text
    .replace(URL, linkHost)
    .replace(EMAIL, MASKS.email)
    .replace(BARE_LINK, linkHost)
    .replace(ALNUM_WORD, (word) => ((word.match(/\d/g) ?? []).length >= 2 && /[A-Za-z]/.test(word) ? MASKS.code : word))
    .replace(DIGIT_RUN, MASKS.number);
}

/** Keeps the start and the end of long mail, cut on code points (D-51). */
export function applyBudget(text: string): string {
  const points = Array.from(text);
  if (points.length <= AI_MAX_CHARS) return text;
  return points.slice(0, AI_HEAD_CHARS).join('') + AI_CUT_MARKER + points.slice(points.length - AI_TAIL_CHARS).join('');
}

/**
 * The text sent to the AI provider: the visible body only. No headers (the subject included), no
 * addresses, no attachments (D-10 safeguard 8). Empty when the body has nothing to read.
 */
export function aiText(ctx: Context): string {
  const body = ctx.html ? ctx.html.visibleText : ctx.input.plain;
  return applyBudget(maskText(cleanText(body)));
}
