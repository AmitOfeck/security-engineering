// Result -> what the card shows (D-6, D-7, D-28). All ordering, wording, truncation, escaping
// and defanging happen here, so render.ts only maps fields to widgets.
import type { Evidence, Info, InfoId, Override, Result, RuleId, Source, Verdict } from '../types';
import { defang, displayText } from './text';

export const MAX_REASONS = 8;
const MAX_EVIDENCE_ITEMS = 3;
const SHORT = 80;
const LONG = 160;

export type ReasonView = { label: string; text: string };
export type ViewModel = {
  scoreText: string;
  verdictText: string;
  verdict: Verdict;
  overrideText: string | null;
  reasons: ReasonView[];
  moreText: string | null;
  info: string[];
  nextSteps: string[];
  notChecked: string;
  footer: string;
};

export const VERDICTS: Record<Verdict, string> = {
  none: 'No strong indicators',
  suspicious: 'Suspicious',
  malicious: 'Likely malicious',
};

const OVERRIDES: Record<Exclude<Override, null>, string> = {
  twoStrong: 'Verdict set by rule: strong findings in two different categories.',
  oneStrong: 'Verdict raised to Suspicious by rule: one finding is strong on its own.',
  noStrong: 'Verdict capped at Suspicious: no single finding is strong on its own.',
};

const SOURCES: Record<Source, string> = {
  gmail: 'Gmail',
  builtin: 'Built-in check',
  rdap: 'RDAP (domain registry)',
  urlhaus: 'URLhaus (abuse.ch)',
  user: 'Your blocklist',
  ai: 'AI reading (Gemini), quote checked',
};

/** Fixed reason templates. Email data never goes into these strings, only into evidence. */
export const REASONS: Record<RuleId, string> = {
  'auth.dmarcFailEnforced': 'Gmail: the sender failed DMARC, and the domain asks receivers to reject or quarantine such mail.',
  'auth.dmarcFailNone': 'Gmail: the sender could not prove it owns the From domain (DMARC failed, SPF and DKIM did not pass).',
  'auth.spfSoftfail': 'Gmail: the sending server is not fully authorized for this domain (SPF softfail).',
  'impersonation.lookalike': 'The sender domain looks like a well-known brand or your own domain, but is not it.',
  'impersonation.displayName': 'The sender name uses a well-known brand, but the address is not from that brand.',
  'impersonation.punycode': 'The sender domain uses international characters (punycode), a common disguise.',
  'replyTo.lookalike': 'Replies go to a domain that looks like the sender domain, but is not it.',
  'replyTo.freemail': 'Replies go to a free email account, although the sender is an organization.',
  'links.textMismatch': 'A link shows one address but goes to another domain.',
  'links.ipHost': 'A link goes to a raw IP address instead of a domain name.',
  'links.punycodeHost': 'A link goes to a domain written in international characters (punycode).',
  'attachments.disguisedName': 'An attachment name hides its real file type (double extension or reversed text).',
  'attachments.htmlOrSvg': 'An attachment is a web page or SVG file, which can show a fake login form.',
  'attachments.macroOrDiskImage': 'An attachment is a macro-enabled Office file or a disk image.',
  'text.sensitiveRequest': 'The text asks for a password, login details or a payment.',
  'text.urgency': 'The text puts you under time pressure.',
  'hidden.addressesScanner': 'The email contains hidden text addressed to a scanner or AI assistant.',
  'hidden.block': 'The email contains a block of text you cannot see.',
  'hidden.zeroWidthWords': 'Words are split by invisible characters, a trick to evade filters.',
  'user.blocked': 'You blocked this sender.',
  'domainAge.new': 'A domain in this email was registered less than 30 days ago. New domains are common in phishing.',
  'reputation.urlhaus': 'A domain in this email is on URLhaus, a list of confirmed malware sites.',
  'ai.request': 'The AI found a request to do something sensitive. Each quote below was checked word for word against the email.',
  'ai.pressure': 'The AI found pressure on the reader. Each quote below was checked word for word against the email.',
};

const INFO: Record<InfoId, string> = {
  'auth.verified': 'Gmail checked the sender:',
  'auth.unverified': 'Could not verify sender: Gmail added no authentication result to this email.',
  'replyTo.otherDomain': 'Replies go to another domain:',
  'body.partial': 'The email body is very large; only its first part was checked.',
  'user.allowed':
    'You trust this sender and Gmail verified it (DMARC pass), so the link and wording checks were skipped. Sender, attachment and hidden-text checks still ran. Trusted entry:',
  'user.allowNotApplied': 'This sender is on your trusted list, but Gmail did not verify it, so every check ran. Reason:',
  'user.newDomain': 'This sender domain is not in your scan history (last 20 scans).',
  'user.unavailable': 'Your lists or scan history could not be read, so they were not applied.',
  'lookup.sent': 'Domain names sent for checks (RDAP registries, URLhaus):',
  'lookup.skipped': 'More domains were not looked up (limit reached):',
  'lookup.ageUnavailable': 'Domain age unavailable for:',
  'lookup.urlhausUnavailable': 'URLhaus check unavailable for:',
  'lookup.urlhausNotConfigured': 'URLhaus not configured: domains were not checked against it.',
  'ai.sent':
    'AI analysis is on: the visible text was sent to the Google Gemini API after cleaning. Hidden text removed; links cut to their domain; addresses, codes and long numbers masked; no headers or attachments. Characters sent:',
  'ai.dropped': 'AI answers whose quote is not in the email were ignored:',
  'ai.unavailable': 'AI analysis unavailable. The result uses the built-in checks only.',
  'ai.notConfigured': 'AI analysis is on but not configured (no API key), so nothing was sent. The result uses the built-in checks only.',
  'ai.skippedTrusted': 'AI analysis skipped for a trusted, verified sender, so nothing was sent.',
};

export const NEXT_STEPS = [
  'Do not click links or open attachments in this email.',
  'Check with the sender through a channel you already know, not by replying.',
  'If it is not genuine, use Gmail\u2019s \u201cReport phishing\u201d.',
];

export const NOT_CHECKED =
  'Not checked: QR codes and text in images, attachment contents, links inside attachments, text hidden through CSS classes, reputation lists other than URLhaus.';

const FOOTER = 'The score is a heuristic estimate. \u201cNo strong indicators\u201d does not mean the email is safe.';

/**
 * The "Domain names sent" line lists every name that left Google (at most 8, D-43, D-48), so the
 * user sees exactly what was shared. Other lines keep the usual limit.
 */
const ALL_ITEMS_RULES: ReadonlySet<InfoId> = new Set<InfoId>(['lookup.sent']);
const MAX_SENT_ITEMS = 8;

function evidenceText(evidence: Evidence[], max = MAX_EVIDENCE_ITEMS): string {
  const shown = evidence.slice(0, max).map((e) => {
    if (e.kind === 'domain' || e.kind === 'url') return displayText(defang(e.value), SHORT);
    if (e.kind === 'name') return displayText(e.value, SHORT);
    return displayText(defang(e.value), LONG);
  });
  const extra = evidence.length - shown.length;
  return shown.join(', ') + (extra > 0 ? ` and ${extra} more` : '');
}

function infoText(info: Info): string {
  const evidence = evidenceText(info.evidence, ALL_ITEMS_RULES.has(info.rule) ? MAX_SENT_ITEMS : MAX_EVIDENCE_ITEMS);
  return evidence ? `${INFO[info.rule]} ${evidence}` : INFO[info.rule];
}

export function toViewModel(result: Result): ViewModel {
  const reasons = result.findings.slice(0, MAX_REASONS).map((f) => {
    const evidence = evidenceText(f.evidence);
    return {
      label: `+${f.points} \u00b7 ${SOURCES[f.source]} \u00b7 ${f.strong ? 'strong' : 'weak'}`,
      text: evidence ? `${REASONS[f.rule]}<br><i>${evidence}</i>` : REASONS[f.rule],
    };
  });
  const hidden = result.findings.length - reasons.length;
  return {
    scoreText: `<b>${result.score} / 100</b>`,
    verdictText: VERDICTS[result.verdict],
    verdict: result.verdict,
    overrideText: result.override ? OVERRIDES[result.override] : null,
    reasons,
    moreText: hidden > 0 ? `and ${hidden} more finding${hidden === 1 ? '' : 's'} with fewer points` : null,
    info: result.info.map(infoText),
    nextSteps: result.verdict === 'none' ? [] : NEXT_STEPS,
    notChecked: NOT_CHECKED,
    footer: FOOTER,
  };
}
