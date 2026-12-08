// Parses the strings GmailMessage.getFrom() and getReplyTo() return.

export type Address = { name: string; address: string; domain: string };

/** `"Name" <a@b.com>`, `Name <a@b.com>`, `<a@b.com>` or `a@b.com`. The real address is in the last <...>. */
export function parseAddress(input: string): Address | null {
  const text = input.trim();
  if (text === '') return null;
  let name = '';
  let address = text;
  const open = text.lastIndexOf('<');
  const close = text.indexOf('>', open);
  if (open >= 0 && close > open) {
    address = text.slice(open + 1, close).trim();
    name = text.slice(0, open).trim().replace(/^"(.*)"$/s, '$1').trim();
  }
  const at = address.lastIndexOf('@');
  if (at <= 0 || at === address.length - 1) return null;
  const domain = address.slice(at + 1).toLowerCase().replace(/\.$/, '');
  return { name, address, domain };
}

/** Splits a comma-separated address list, ignoring commas inside quotes or angle brackets. */
export function parseAddressList(input: string): Address[] {
  const parts: string[] = [];
  let current = '';
  let quoted = false;
  let angle = false;
  for (const ch of input) {
    if (ch === '"') quoted = !quoted;
    else if (ch === '<' && !quoted) angle = true;
    else if (ch === '>' && !quoted) angle = false;
    if (ch === ',' && !quoted && !angle) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts.map(parseAddress).filter((a): a is Address => a !== null);
}
