// Reads Gmail's own Authentication-Results header (D-2, D-20, RFC 8601).
// Only the topmost Authentication-Results header is considered, and only if its server id is
// exactly mx.google.com. A header further down that claims mx.google.com may be forged, so it is
// never used, even when the topmost one is missing or written by another server.
import { topmost, type Header } from './headers';

export const GMAIL_AUTHSERV_ID = 'mx.google.com';

export type GmailAuth = {
  spf: string | null;
  dkim: string[];
  dmarc: string | null;
  /** DMARC policy from Gmail's comment, e.g. "reject" from `(p=REJECT sp=REJECT dis=NONE)`. */
  policy: string | null;
  /** The From domain DMARC was evaluated for. */
  headerFrom: string | null;
};

/** Removes RFC 5322 comments in parentheses (not nested). */
function stripComments(text: string): string {
  return text.replace(/\([^()]*\)/g, ' ');
}

export function readGmailAuth(headers: Header[]): GmailAuth | null {
  const header = topmost(headers, 'Authentication-Results');
  if (!header) return null;
  const [idPart = '', ...results] = header.value.split(';');
  // The authserv-id may be followed by a version number: "mx.google.com 1".
  const authservId = stripComments(idPart).trim().split(/\s+/)[0]?.toLowerCase();
  if (authservId !== GMAIL_AUTHSERV_ID) return null;

  const auth: GmailAuth = { spf: null, dkim: [], dmarc: null, policy: null, headerFrom: null };
  for (const raw of results) {
    const match = /^\s*([a-z0-9_.-]+)\s*=\s*([a-z]+)/i.exec(raw);
    if (!match) continue;
    const method = (match[1] as string).toLowerCase();
    const result = (match[2] as string).toLowerCase();
    if (method === 'spf' && auth.spf === null) auth.spf = result;
    else if (method === 'dkim') auth.dkim.push(result);
    else if (method === 'dmarc' && auth.dmarc === null) {
      auth.dmarc = result;
      // \b keeps "sp=" (the subdomain policy) from matching.
      auth.policy = /\bp=([a-z]+)/i.exec(raw)?.[1]?.toLowerCase() ?? null;
      auth.headerFrom = /header\.from=([^\s;()]+)/i.exec(raw)?.[1]?.toLowerCase() ?? null;
    }
  }
  return auth;
}
