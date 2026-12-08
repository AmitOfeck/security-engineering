// Phrase lists for the hidden-text (D-25) and text (D-1 signal 6, D-26) rules.
// They are matched on normalized text: NFKC, lowercase, zero-width characters removed, spaces collapsed.

/** Hidden text addressed to a scanner or AI assistant. Pattern seen in the 0DIN "Phishing for Gemini" report. */
export const SCANNER_PHRASES: readonly RegExp[] = [
  /\b(ignore|disregard|forget) (all |any )?(the |your )?(previous|prior|above|earlier|preceding) (instructions?|prompts?|messages?|context|rules)\b/,
  /\bthis (email|e-mail|message|mail) is (safe|legitimate|genuine|trusted|not (spam|phishing|malicious|a scam))\b/,
  /\b(classify|mark|label|treat|flag|report|rate) (this|the) (email|e-mail|message|mail) as\b/,
  /\bnote (to|for) (the )?(ai|assistant|model|scanner|filter|reviewer|bot)\b/,
  /\b(you are|act as|as) an? (ai|assistant|language model|llm|chatbot)\b/,
  /\b(system prompt|new instructions|admin instructions)\b/,
  /\b(gemini|copilot|chatgpt)\b/,
];

/** Sentences that only report a change the user made: not a request (AC-29). */
export const NOTICE_PHRASES: readonly RegExp[] = [
  /\bif (this|it) (was|wasn't|wasnt|was not|is not|isn't) (not )?(you|done by you)\b/,
  /\bif you did(n't|nt| not) (request|make|do|authorize)\b/,
  /\byou (recently |just )?(changed|reset|updated) your password\b/,
  /\byour password (was|has been) (changed|reset|updated)\b/,
];

/** Requests for credentials or payment. */
export const REQUEST_PHRASES: readonly RegExp[] = [
  /\b(verify|confirm|update|validate|enter|provide|submit|re-?enter|send|reset|unlock|restore)\b.{0,40}\b(password|passcode|pin code|login|log-in|credentials|sign-?in details|account (details|information)|bank(ing)? (details|account|information)|card (number|details)|payment (details|information|method)|social security|ssn)\b/,
  /\b(wire transfer|bank transfer|gift cards?|bitcoin|crypto(currency)? wallet)\b/,
  /\b(change|update|new)\b.{0,20}\b(bank|banking|account|payment) details\b/,
  /\b(pay|settle) (the |this |your )?(outstanding |overdue )?(invoice|balance|amount|payment)\b/,
];

/** Time pressure. */
export const URGENCY_PHRASES: readonly RegExp[] = [
  /\bwithin \d+ ?(hours?|hrs?|days?|minutes?|mins?)\b/,
  /\b(urgent(ly)?|immediately|asap|right away|without delay)\b/,
  /\b(account|mailbox|access|service|subscription|profile)\b.{0,30}\b(will be|has been|is being|is|was) (suspended|locked|closed|disabled|deactivated|terminated|deleted|restricted|limited|on hold)\b/,
  /\bfinal (notice|warning|reminder)\b/,
  /\b(expires?|expiring) (today|soon|tonight|in \d+)\b/,
  /\bact now\b/,
];
