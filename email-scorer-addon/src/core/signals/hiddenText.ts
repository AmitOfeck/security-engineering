// Signal for hidden text (D-11, D-12, D-25).
import type { Context, SignalOutput } from '../context';
import { SCANNER_PHRASES } from '../data/phrases';
import { normalizeText, sentences } from '../normalize';
import type { Finding } from '../types';

/** Hidden text before any visible text, up to this many characters, is a preheader. */
export const PREHEADER_MAX = 200;
/** Hidden text shorter than this (spacer cells, tracking labels) is ignored. */
export const HIDDEN_BLOCK_MIN = 30;
/** This many zero-width characters inside words is a finding. */
export const ZERO_WIDTH_WORDS_MIN = 3;

const INVISIBLE_OR_SPACE = /[\s\u200b-\u200d\u2060\ufeff\u00ad\u2007]|\u034f/g;
const ZERO_WIDTH_BETWEEN_LETTERS = /(?<=\p{L})(?:[\u200b-\u200d\u2060\ufeff\u00ad]|\u034f)+(?=\p{L})/gu;

function visibleLength(text: string): number {
  return text.replace(INVISIBLE_OR_SPACE, '').length;
}

export function hiddenTextSignal(ctx: Context): SignalOutput {
  const findings: Finding[] = [];
  const html = ctx.html;
  if (html) {
    const allHidden = `${html.hiddenBeforeVisible}\n${html.hiddenAfterVisible}`;
    const normalized = normalizeText(allHidden);
    const scanner = SCANNER_PHRASES.find((p) => p.test(normalized));
    if (scanner) {
      const sentence = sentences(normalized).find((s) => scanner.test(s)) ?? normalized;
      findings.push({ category: 'hidden', rule: 'hidden.addressesScanner', points: 30, evidence: [{ kind: 'text', value: sentence }], source: 'builtin' });
    }

    const preheaderTooLong = visibleLength(html.hiddenBeforeVisible) > PREHEADER_MAX;
    const block = (preheaderTooLong ? html.hiddenBeforeVisible + ' ' : '') + html.hiddenAfterVisible;
    if (visibleLength(block) >= HIDDEN_BLOCK_MIN) {
      findings.push({ category: 'hidden', rule: 'hidden.block', points: 15, evidence: [{ kind: 'text', value: block.replace(/\s+/g, ' ').trim() }], source: 'builtin' });
    }
  }

  const splits = (ctx.visibleText.match(ZERO_WIDTH_BETWEEN_LETTERS) ?? []).length;
  if (splits >= ZERO_WIDTH_WORDS_MIN) {
    findings.push({
      category: 'hidden',
      rule: 'hidden.zeroWidthWords',
      points: 15,
      evidence: [{ kind: 'text', value: `${splits} invisible characters inside words` }],
      source: 'builtin',
    });
  }
  return { findings, info: [] };
}
