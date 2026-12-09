// Lookalike detection (D-22): a simplified UTS #39 "skeleton" plus a small edit distance.
import { CONFUSABLES, MULTI_CHAR } from './data/confusables';

/** Combining marks left after NFKC: "A\u073Fm\u073Fa\u073Fz\u073Fo\u073Fn" reads as "Amazon" (D-61). */
const COMBINING_MARKS = /\p{M}/gu;

/**
 * NFKC, lowercase, drop leftover combining marks, map confusable characters to Latin, then fold rn->m and vv->w.
 * Marks go after lowercasing, because lowercasing can add one ("\u0130" becomes "i\u0307").
 */
export function skeleton(text: string): string {
  let out = '';
  for (const ch of text.normalize('NFKC').toLowerCase().replace(COMBINING_MARKS, '')) out += CONFUSABLES[ch] ?? ch;
  for (const [from, to] of MULTI_CHAR) out = out.split(from).join(to);
  return out;
}

/** Damerau-Levenshtein distance (optimal string alignment): insert, delete, substitute, swap neighbors. */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  const at = (i: number, j: number): number => (d[i] as number[])[j] as number;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, at(i - 2, j - 2) + 1);
      (d[i] as number[])[j] = best;
    }
  }
  return at(a.length, b.length);
}

/** Edit distance is only used for targets this long; shorter names collide too easily. */
export const MIN_FUZZY_LENGTH = 5;

/**
 * True when `label` (the part before the public suffix, possibly Unicode) imitates `target`.
 * The caller first excludes the target's real domains.
 */
export function imitates(label: string, target: string): boolean {
  if (label === '' || target === '') return false;
  const s = skeleton(label);
  const t = skeleton(target);
  if (s === t) return true;
  // One typo, but keep the first letter: "email" or "mail" are not "gmail".
  if (t.length >= MIN_FUZZY_LENGTH && s[0] === t[0] && editDistance(s, t) <= 1) return true;
  // "Brand plus word" registrations: paypal-secure, secure-paypal-login.
  const tokens = s.split('-');
  return tokens.length > 1 && tokens.includes(t);
}
