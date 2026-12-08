// Signal 6, requests and pressure in the text (D-1, D-8, D-26). Keyword rules only; always weak.
// Runs on the visible text (hidden text removed) after normalization, so "pass\u200bword" matches.
import type { Context, SignalOutput } from '../context';
import { NOTICE_PHRASES, REQUEST_PHRASES, URGENCY_PHRASES } from '../data/phrases';
import { normalizeText, sentences } from '../normalize';
import type { Finding } from '../types';

export function textSignal(ctx: Context): SignalOutput {
  const findings: Finding[] = [];
  const all = sentences(normalizeText(ctx.visibleText));
  const actionable = all.filter((s) => !NOTICE_PHRASES.some((p) => p.test(s)));

  const request = actionable.find((s) => REQUEST_PHRASES.some((p) => p.test(s)));
  if (request) findings.push({ category: 'text', rule: 'text.sensitiveRequest', points: 10, evidence: [{ kind: 'text', value: request }], source: 'builtin' });

  const urgency = all.find((s) => URGENCY_PHRASES.some((p) => p.test(s)));
  if (urgency) findings.push({ category: 'text', rule: 'text.urgency', points: 5, evidence: [{ kind: 'text', value: urgency }], source: 'builtin' });

  return { findings, info: [] };
}
