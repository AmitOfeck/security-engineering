// The one function every email-derived value passes through before reaching the card (D-28).
// Order matters: truncate, then make invisible characters visible, then escape. Escaping last
// means truncation can never cut an entity such as &amp; in half.

/** Bidi controls, zero-width and other invisible characters that can disguise text (TH-3). */
const INVISIBLE = /[\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c\u200b-\u200d\u2060\ufeff\u00ad\u2028\u2029]|\u034f/g;
// eslint-disable-next-line no-control-regex -- C0 controls are replaced on purpose.
const CONTROL = /[\u0000-\u001f\u007f]+/g;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ESCAPES[c] as string);
}

export function truncate(value: string, max: number): string {
  const codePoints = Array.from(value);
  return codePoints.length <= max ? value : codePoints.slice(0, max - 1).join('') + '\u2026';
}

export function revealInvisible(value: string): string {
  return value
    .replace(CONTROL, ' ')
    .replace(INVISIBLE, (c) => `[U+${(c.codePointAt(0) as number).toString(16).toUpperCase().padStart(4, '0')}]`);
}

/** Truncate, reveal, escape. The result is safe inside CardService formatted text. */
export function displayText(value: string, max: number): string {
  return escapeHtml(revealInvisible(truncate(value.trim(), max)));
}

/** `https://paypal.com` -> `hxxps://paypal[.]com`, so no client turns it into a link. */
export function defang(value: string): string {
  return value
    .replace(/\b(h)tt(ps?):\/\//gi, '$1xx$2://')
    .replace(/([a-z0-9\-\u00a0-\uffff])\.(?=[a-z0-9\-\u00a0-\uffff]{2,})/gi, '$1[.]')
    // IP addresses: every dot between two digits, so 1.2.3.4 becomes 1[.]2[.]3[.]4.
    .replace(/(\d)\.(?=\d)/g, '$1[.]');
}
