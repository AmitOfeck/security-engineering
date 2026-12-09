// The AI layer's findings (D-10, D-53). It only reads the outcome that main.ts fetched; it decides
// the points itself, in code. Both findings sit in category `text`, which is capped at 25 and never
// strong (D-12), so the AI can never set a verdict on its own or count toward "two strong findings".
import type { Context, SignalOutput } from '../context';
import type { AiPressureType, AiRequestType, Evidence, Finding, Info } from '../types';

/** One finding per group, whatever the number of quotes, like the keyword rules (D-53). */
export const AI_REQUEST_POINTS = 10;
export const AI_PRESSURE_POINTS = 5;

/** Fixed labels for the evidence lines. The quote is the only part that comes from the email. */
export const AI_TYPE_LABELS: Record<AiRequestType | AiPressureType, string> = {
  credential_entry: 'asks to sign in or enter a password or code',
  payment_or_bank_change: 'asks for a payment or a change of bank details',
  gift_card: 'asks for gift cards',
  personal_data: 'asks for personal or financial data',
  open_attachment: 'asks to open an attachment',
  call_or_message_offchannel: 'asks to call, text or write somewhere else',
  install_software: 'asks to install or run software',
  deadline: 'deadline or urgency',
  threat_of_loss: 'threat of a loss',
  secrecy: 'asks for secrecy',
  authority: 'invokes authority',
};

const evidence = (items: { type: AiRequestType | AiPressureType; quote: string }[]): Evidence[] =>
  items.map((i) => ({ kind: 'text', value: `${AI_TYPE_LABELS[i.type]}: \u201c${i.quote}\u201d` }));

export function aiSignal(ctx: Context): SignalOutput {
  const ai = ctx.input.ai;
  const findings: Finding[] = [];
  const info: Info[] = [];
  if (!ai) return { findings, info };

  if (ai.status === 'notConfigured') info.push({ rule: 'ai.notConfigured', evidence: [], source: 'ai' });
  if (ai.status === 'skippedTrusted') info.push({ rule: 'ai.skippedTrusted', evidence: [], source: 'ai' });
  if ((ai.status === 'ok' || ai.status === 'unavailable') && ai.sentChars > 0) {
    info.push({ rule: 'ai.sent', evidence: [{ kind: 'text', value: String(ai.sentChars) }], source: 'ai' });
  }
  if (ai.status === 'unavailable') info.push({ rule: 'ai.unavailable', evidence: [], source: 'ai' });
  if (ai.status !== 'ok') return { findings, info };

  if (ai.requests.length > 0) {
    findings.push({ category: 'text', rule: 'ai.request', points: AI_REQUEST_POINTS, evidence: evidence(ai.requests), source: 'ai' });
  }
  if (ai.pressure.length > 0) {
    findings.push({ category: 'text', rule: 'ai.pressure', points: AI_PRESSURE_POINTS, evidence: evidence(ai.pressure), source: 'ai' });
  }
  if (ai.dropped > 0) info.push({ rule: 'ai.dropped', evidence: [{ kind: 'text', value: String(ai.dropped) }], source: 'ai' });
  return { findings, info };
}
