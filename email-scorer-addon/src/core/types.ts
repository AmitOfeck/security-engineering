// Shared types for the pure core (D-19). Nothing here touches Apps Script globals.
import type { UserData } from './user/stored';

/** What the Gmail adapter (or the .eml test loader) hands to the core. All of it is attacker-controlled. */
export type MessageInput = {
  /** The raw header block only (cut at the first blank line), never the body. */
  headerBlock: string;
  /** As returned by GmailMessage.getFrom(), e.g. `"PayPal" <service@paypal.com>`. */
  from: string;
  /** As returned by getReplyTo(); may be empty or a comma-separated list. */
  replyTo: string;
  subject: string;
  /** HTML body, cut to MAX_HTML_CHARS (D-30); empty when the mail has no HTML part. */
  html: string;
  htmlTruncated: boolean;
  /** Plain-text body; used for text rules only when there is no HTML. */
  plain: string;
  /** Names and content types only. Attachment contents are never parsed or sent. */
  attachments: { name: string; contentType: string }[];
  /** The user's lists and history, read from storage by main.ts (D-15, D-40). Absent in spec 1 tests. */
  user?: UserData & { now: number };
  /** Domain age and URLhaus results, fetched before analysis (spec 2). Absent when nothing was looked up. */
  lookups?: Lookups;
  /** The AI layer's outcome (spec 4, D-10). Absent when the user has not turned AI analysis on. */
  ai?: AiResult;
};

/** What the AI may report (D-10, D-51): closed lists, each item with a quote checked against the email. */
export const AI_REQUEST_TYPES = [
  'credential_entry',
  'payment_or_bank_change',
  'gift_card',
  'personal_data',
  'open_attachment',
  'call_or_message_offchannel',
  'install_software',
] as const;
export const AI_PRESSURE_TYPES = ['deadline', 'threat_of_loss', 'secrecy', 'authority'] as const;
export type AiRequestType = (typeof AI_REQUEST_TYPES)[number];
export type AiPressureType = (typeof AI_PRESSURE_TYPES)[number];
/** A finding whose quote was found, verbatim after normalization, in the text that was sent. */
export type AiVerified = {
  requests: { type: AiRequestType; quote: string }[];
  pressure: { type: AiPressureType; quote: string }[];
  /** Items the model returned that failed quote verification or the limits (D-53). */
  dropped: number;
};
/**
 * - `ok`: the call (or the cache) gave a valid answer; `sentChars` is how much cleaned text was sent.
 * - `unavailable`: any failure after the request was built; the result equals the no-AI result.
 * - `notConfigured`: no API key, nothing sent.
 * - `skippedTrusted`: a verified trusted sender, whose wording checks are skipped anyway (D-50); nothing sent.
 */
export type AiResult =
  | ({ status: 'ok'; sentChars: number } & AiVerified)
  | { status: 'unavailable'; sentChars: number }
  | { status: 'notConfigured' }
  | { status: 'skippedTrusted' };

/** RDAP registration date (D-9, D-46). `registered` is an ISO date-time that passed validation. */
export type AgeResult = { status: 'ok'; registered: string } | { status: 'unavailable' };
/** URLhaus host answer (D-13, D-47). */
export type UrlhausResult =
  | { status: 'listed'; firstSeen: string | null }
  | { status: 'notListed' }
  | { status: 'unavailable' };
/** One looked-up registrable domain. `null` means that source was not asked (D-43, D-47). */
export type DomainLookup = { domain: string; age: AgeResult | null; urlhaus: UrlhausResult | null };
export type Lookups = {
  /** When the lookups ran (ISO). Domain age is measured from this moment (D-48). */
  checkedAt: string;
  domains: DomainLookup[];
  /** Candidate domains beyond the cap that were not looked up (D-43). */
  skipped: number;
  urlhausConfigured: boolean;
};

/** Spec 1 categories, spec 2's domainAge and reputation, and spec 3's user. Later specs add their own (see NEVER_STRONG in scoring.ts). */
export type Category =
  | 'auth'
  | 'impersonation'
  | 'replyTo'
  | 'links'
  | 'attachments'
  | 'text'
  | 'hidden'
  | 'domainAge'
  | 'reputation'
  | 'user';

/** Where a reason comes from, shown on the card (D-6 refinement 3). */
export type Source = 'gmail' | 'builtin' | 'rdap' | 'urlhaus' | 'user' | 'ai';

export type RuleId =
  | 'auth.dmarcFailEnforced'
  | 'auth.dmarcFailNone'
  | 'auth.spfSoftfail'
  | 'impersonation.lookalike'
  | 'impersonation.displayName'
  | 'impersonation.punycode'
  | 'replyTo.lookalike'
  | 'replyTo.freemail'
  | 'links.textMismatch'
  | 'links.ipHost'
  | 'links.punycodeHost'
  | 'attachments.disguisedName'
  | 'attachments.htmlOrSvg'
  | 'attachments.macroOrDiskImage'
  | 'text.sensitiveRequest'
  | 'text.urgency'
  | 'hidden.addressesScanner'
  | 'hidden.block'
  | 'hidden.zeroWidthWords'
  | 'user.blocked'
  | 'domainAge.new'
  | 'reputation.urlhaus'
  | 'ai.request'
  | 'ai.pressure';

export type InfoId =
  | 'auth.verified'
  | 'auth.unverified'
  | 'replyTo.otherDomain'
  | 'body.partial'
  | 'user.allowed'
  | 'user.allowNotApplied'
  | 'user.newDomain'
  | 'user.unavailable'
  | 'lookup.sent'
  | 'lookup.skipped'
  | 'lookup.ageUnavailable'
  | 'lookup.urlhausUnavailable'
  | 'lookup.urlhausNotConfigured'
  | 'ai.sent'
  | 'ai.dropped'
  | 'ai.unavailable'
  | 'ai.notConfigured'
  | 'ai.skippedTrusted';

/** Evidence is raw email data. The view-model truncates, makes visible and escapes it (D-28). */
export type Evidence = { kind: 'domain' | 'url' | 'text' | 'name'; value: string };

export type Finding = {
  category: Category;
  rule: RuleId;
  points: number;
  evidence: Evidence[];
  source: Source;
};

/** A 0-point note shown on the card, e.g. "Gmail verified: SPF pass". */
export type Info = { rule: InfoId; evidence: Evidence[]; source: Source };

export type Verdict = 'none' | 'suspicious' | 'malicious';
export type Override = 'twoStrong' | 'oneStrong' | 'noStrong' | null;

export type ScoredFinding = Finding & { strong: boolean };

export type Result = {
  score: number;
  verdict: Verdict;
  override: Override;
  findings: ScoredFinding[];
  info: Info[];
};
