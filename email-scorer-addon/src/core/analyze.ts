// MessageInput -> Result: parse once, run every signal, score.
import { buildContext, type Context, type Signal } from './context';
import { aiSignal } from './signals/ai';
import { attachmentsSignal } from './signals/attachments';
import { authSignal } from './signals/auth';
import { domainAgeSignal } from './signals/domainAge';
import { hiddenTextSignal } from './signals/hiddenText';
import { impersonationSignal } from './signals/impersonation';
import { linksSignal } from './signals/links';
import { replyToSignal } from './signals/replyTo';
import { reputationSignal } from './signals/reputation';
import { textSignal } from './signals/text';
import { score } from './scoring';
import { applyUserLists } from './user/apply';
import type { Finding, Info, MessageInput, Result } from './types';

/** Spec 1's local signals, spec 4's AI findings beside the keyword rules, then spec 2's lookup signals (reputation first, so its "sent" line leads). */
export const SIGNALS: Signal[] = [
  authSignal,
  impersonationSignal,
  replyToSignal,
  linksSignal,
  attachmentsSignal,
  hiddenTextSignal,
  textSignal,
  aiSignal,
  reputationSignal,
  domainAgeSignal,
];

/**
 * `parsed` lets the caller reuse a context it already built from the same message (main.ts builds
 * one to prepare the AI text); only `input` is replaced, because the fetched results live there.
 */
export function analyze(input: MessageInput, signals: Signal[] = SIGNALS, parsed?: Context): Result {
  const ctx = parsed ? { ...parsed, input } : buildContext(input);
  const findings: Finding[] = [];
  const info: Info[] = [];
  for (const signal of signals) {
    const out = signal(ctx);
    findings.push(...out.findings);
    info.push(...out.info);
  }
  if (input.htmlTruncated) info.push({ rule: 'body.partial', evidence: [], source: 'builtin' });
  // The user's lists run last, on the signals' output (D-36, D-37).
  const out = applyUserLists(ctx, input.user, { findings, info });
  return score(out.findings, out.info);
}
