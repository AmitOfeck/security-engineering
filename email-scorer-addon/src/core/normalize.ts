// Text normalization for phrase matching (D-25, D-26, TH-8): words split by invisible characters
// are rejoined, compatibility forms folded, case and spacing made uniform.

export const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff\u00ad]|\u034f/g;

export function normalizeText(text: string): string {
  return text.normalize('NFKC').replace(ZERO_WIDTH, '').toLowerCase().replace(/[ \t\u00a0]+/g, ' ');
}

/** Splits text into sentences on end punctuation and line breaks. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s !== '');
}
