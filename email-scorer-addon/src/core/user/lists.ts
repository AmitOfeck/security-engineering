// The personal blocklist and allowlist (D-36, D-37, D-38): entry validation, editing and matching.
// Everything here is pure. Entries are typed by the user, read back from storage, or taken from
// an email's sender, so all three paths go through normalizeEntry().
import { toASCII } from 'punycode/punycode.js';
import { FREEMAIL } from '../data/freemail';
import { hostInfo } from '../domain';
import { parseAddress } from '../parse/address';

export type ListName = 'block' | 'allow';

export const MAX_ENTRY_LENGTH = 128;
export const MAX_ENTRIES = 50;
const MAX_LOCAL_PART = 64;

export type EntryError = 'empty' | 'tooLong' | 'invalid' | 'ip' | 'publicSuffix' | 'freemail' | 'full';

/** Fixed messages; the entry itself is never echoed back. */
export const ENTRY_ERRORS: Record<EntryError, string> = {
  empty: 'Type an email address or a domain, for example name@example.com or example.com.',
  tooLong: `That is too long. An entry can have at most ${MAX_ENTRY_LENGTH} characters.`,
  invalid: 'That is not a valid email address or domain.',
  ip: 'IP addresses cannot be added. Add a domain or an email address.',
  publicSuffix: 'That is a public ending such as "com" or "co.uk", not a domain. Add a domain such as example.com.',
  freemail: 'A free email domain cannot be trusted as a whole. Add the full address instead.',
  full: `The list is full (${MAX_ENTRIES} entries). Remove an entry first.`,
};

type Normalized = { ok: true; entry: string } | { ok: false; error: EntryError };

// Plain dot-atom local part (RFC 5322 atext). Quoted local parts are not accepted (D-38).
const LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
// Characters that never belong in an address or domain: space, controls, markup, bidi, zero-width.
// eslint-disable-next-line no-control-regex -- control characters are rejected on purpose.
const FORBIDDEN = /[\s\u0000-\u001f\u007f<>"(),;:\\[\]\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;

function toAsciiHost(raw: string): string | null {
  try {
    return toASCII(raw.replace(/\.$/, ''));
  } catch {
    return null;
  }
}

function normalizeDomain(raw: string): Normalized {
  // Convert to ASCII first, then require the whole text to be a plain host name: no path, port or
  // user part that a URL parser would silently drop.
  const host = toAsciiHost(raw);
  if (!host || !host.split('.').every((label) => LABEL.test(label))) {
    return { ok: false, error: /^[\d.]+$/.test(raw) ? 'ip' : 'invalid' };
  }
  const info = hostInfo(host);
  if (!info || info.host !== host) return { ok: false, error: 'invalid' };
  if (info.isIp) return { ok: false, error: 'ip' };
  if (!info.knownSuffix) return { ok: false, error: 'invalid' };
  if (!info.domain) return { ok: false, error: 'publicSuffix' };
  if (host.length > MAX_ENTRY_LENGTH) return { ok: false, error: 'tooLong' };
  return { ok: true, entry: host };
}

/** Turns typed or stored text into a canonical entry, or says why it is not one (D-38). */
export function normalizeEntry(input: string): Normalized {
  const raw = input.trim().toLowerCase();
  if (raw === '') return { ok: false, error: 'empty' };
  if (Array.from(raw).length > MAX_ENTRY_LENGTH) return { ok: false, error: 'tooLong' };
  if (FORBIDDEN.test(raw)) return { ok: false, error: 'invalid' };
  const at = raw.lastIndexOf('@');
  if (at < 0) return normalizeDomain(raw);
  const local = raw.slice(0, at);
  if (local.length === 0 || local.length > MAX_LOCAL_PART || !LOCAL.test(local)) return { ok: false, error: 'invalid' };
  const domain = normalizeDomain(raw.slice(at + 1));
  if (!domain.ok) return domain.error === 'publicSuffix' ? { ok: false, error: 'invalid' } : domain;
  const entry = `${local}@${domain.entry}`;
  if (entry.length > MAX_ENTRY_LENGTH) return { ok: false, error: 'tooLong' };
  return { ok: true, entry };
}

export type AddResult =
  | { ok: true; entries: string[]; other: string[]; duplicate: boolean }
  | { ok: false; error: EntryError };

/**
 * Adds an entry to `entries` and removes it from the other list (D-38). A free-mail domain cannot
 * be trusted as a whole (D-36). Returns new arrays; the inputs are not changed.
 */
export function addEntry(list: ListName, entries: string[], other: string[], input: string): AddResult {
  const normalized = normalizeEntry(input);
  if (!normalized.ok) return normalized;
  const entry = normalized.entry;
  if (list === 'allow' && FREEMAIL.has(entry)) return { ok: false, error: 'freemail' };
  const otherWithout = other.filter((e) => e !== entry);
  if (entries.includes(entry)) return { ok: true, entries: [...entries], other: otherWithout, duplicate: true };
  if (entries.length >= MAX_ENTRIES) return { ok: false, error: 'full' };
  return { ok: true, entries: [...entries, entry], other: otherWithout, duplicate: false };
}

/** A short fingerprint of a list's exact contents (32-bit FNV-1a), so a stale card can be detected. */
export function listVersion(entries: string[]): string {
  let hash = 0x811c9dc5;
  for (const ch of entries.join('\n')) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16);
}

/**
 * Removes the entry at `index`, but only if the list is still exactly the one the card showed
 * (same version), so a stale card cannot remove the wrong entry (D-41). Null when it does not fit.
 */
export function removeAt(entries: string[], index: number, version: string): string[] | null {
  if (!Number.isInteger(index) || index < 0 || index >= entries.length) return null;
  if (version !== listVersion(entries)) return null;
  return entries.filter((_, i) => i !== index);
}

export type Sender = { address: string; host: string };

/**
 * The From address with its domain in the same canonical form as entries, or null for an IP or
 * unparsable domain. Only the domain is validated: the local part is attacker-chosen, and rejecting
 * an unusual one (quoted, very long) would let that sender slip past a blocked domain.
 */
export function senderOf(from: string): Sender | null {
  const parsed = parseAddress(from);
  if (!parsed) return null;
  const at = parsed.address.lastIndexOf('@');
  const domain = normalizeEntry(parsed.address.slice(at + 1));
  if (!domain.ok || domain.entry.includes('@')) return null;
  const local = parsed.address.slice(0, at).trim().toLowerCase();
  return { address: `${local}@${domain.entry}`, host: domain.entry };
}

/** The first entry that matches: an exact address, or the host or a parent domain of it (D-38). */
export function matchEntry(entries: string[], sender: Sender): string | null {
  for (const entry of entries) {
    if (entry.includes('@')) {
      if (entry === sender.address) return entry;
    } else if (sender.host === entry || sender.host.endsWith(`.${entry}`)) {
      return entry;
    }
  }
  return null;
}

/** What "Block sender" and "Trust sender" add: the registrable domain, or the address for free mail (D-41). */
export function senderEntry(from: string): string | null {
  const sender = senderOf(from);
  if (!sender) return null;
  const domain = hostInfo(sender.host)?.domain ?? null;
  if (!domain) return null;
  if (!FREEMAIL.has(domain)) return domain;
  const address = normalizeEntry(sender.address);
  return address.ok ? address.entry : null;
}
