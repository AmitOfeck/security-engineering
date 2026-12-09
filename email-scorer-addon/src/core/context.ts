// Parses the message once; every signal reads from this context.
import { FREEMAIL } from './data/freemail';
import { hostInfo, registrableDomain, type HostInfo } from './domain';
import { readGmailAuth, type GmailAuth } from './parse/authResults';
import { parseAddress, type Address } from './parse/address';
import { parseHeaders, topmost, type Header } from './parse/headers';
import { parseHtml, type ParsedHtml } from './parse/html';
import type { Finding, Info, MessageInput } from './types';

/** HTML longer than this is cut before parsing (D-30). */
export const MAX_HTML_CHARS = 1_000_000;

export type Context = {
  input: MessageInput;
  headers: Header[];
  from: Address | null;
  fromHost: HostInfo | null;
  html: ParsedHtml | null;
  /** Subject plus the text a reader can see (hidden text removed), or the plain body when there is no HTML. */
  visibleText: string;
  /** Gmail's own authentication result, or null when it cannot be trusted or is missing (D-20). */
  gmailAuth: GmailAuth | null;
  /** The user's organization domain from the topmost Delivered-To; null for free mail or when missing (D-21). */
  ownDomain: string | null;
};

export type SignalOutput = { findings: Finding[]; info: Info[] };
export type Signal = (ctx: Context) => SignalOutput;

export function buildContext(input: MessageInput): Context {
  const headers = parseHeaders(input.headerBlock);
  const from = parseAddress(input.from);
  const html = input.html ? parseHtml(input.html.slice(0, MAX_HTML_CHARS)) : null;
  const body = html ? html.visibleText : input.plain;
  return {
    input,
    headers,
    from,
    fromHost: from ? hostInfo(from.domain) : null,
    html,
    visibleText: `${input.subject}\n${body}`,
    gmailAuth: readGmailAuth(headers),
    ownDomain: ownDomain(headers),
  };
}

function ownDomain(headers: Header[]): string | null {
  const deliveredTo = topmost(headers, 'Delivered-To');
  const address = deliveredTo ? parseAddress(deliveredTo.value) : null;
  const domain = address ? registrableDomain(address.domain) : null;
  return domain && !FREEMAIL.has(domain) ? domain : null;
}
