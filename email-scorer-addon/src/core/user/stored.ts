// Stored values are untrusted input (security standard, D-40). Each key is parsed on its own, so a
// corrupt history cannot hide the blocklist. Nothing here throws.
import { MAX_ENTRIES, normalizeEntry } from './lists';
import { MAX_SCANS, type Scan } from './history';
import type { Verdict } from '../types';

/** Apps Script allows 9 KB per stored value; anything larger did not come from this add-on. */
export const MAX_STORED_CHARS = 9 * 1024;

export const KEYS = { block: 'blocklist', allow: 'allowlist', history: 'history', ai: 'ai' } as const;

/** Raw strings as the storage adapter read them; null when the key is absent. */
export type StoredRaw = { blocklist: string | null; allowlist: string | null; history: string | null; ai: string | null };

/** The stored values of the AI switch (spec 4, D-57). */
export const AI_ON = 'on';
export const AI_OFF = 'off';

export type UserData = {
  blocklist: string[];
  allowlist: string[];
  history: Scan[];
  /** The user turned AI analysis on. Off unless the stored value is exactly "on" (D-10, D-57). */
  aiEnabled: boolean;
  /** Some stored value could not be read; the card says the lists were not applied (D-40). */
  unavailable: boolean;
};

export const EMPTY_USER_DATA: UserData = { blocklist: [], allowlist: [], history: [], aiEnabled: false, unavailable: false };

type Parsed<T> = { value: T[]; ok: boolean };

function parseArray(raw: string | null): Parsed<unknown> {
  if (raw === null || raw === '') return { value: [], ok: true };
  if (raw.length > MAX_STORED_CHARS) return { value: [], ok: false };
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? { value, ok: true } : { value: [], ok: false };
  } catch {
    return { value: [], ok: false };
  }
}

/** Valid, canonical, distinct entries only; anything else is dropped (D-38). */
export function parseList(raw: string | null): Parsed<string> {
  const { value, ok } = parseArray(raw);
  const entries: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeEntry(item);
    if (normalized.ok && normalized.entry === item && !entries.includes(item)) entries.push(item);
  }
  return { value: entries.slice(0, MAX_ENTRIES), ok };
}

const VERDICTS: ReadonlySet<string> = new Set<Verdict>(['none', 'suspicious', 'malicious']);
const DOMAIN = /^([a-z0-9-]{1,63}\.)+[a-z0-9-]{1,63}$/;

function isScan(item: unknown): item is Scan {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) return false;
  const keys = Object.keys(item).sort().join(',');
  if (keys !== 'd,s,t,v') return false; // exactly the four fields of D-39, no more
  const { t, d, s, v } = item as Record<string, unknown>;
  return (
    typeof t === 'number' && Number.isFinite(t) && t > 0 &&
    typeof d === 'string' && (d === '' || (d.length <= 253 && DOMAIN.test(d))) &&
    typeof s === 'number' && Number.isInteger(s) && s >= 0 && s <= 100 &&
    typeof v === 'string' && VERDICTS.has(v)
  );
}

export function parseHistory(raw: string | null): Parsed<Scan> {
  const { value, ok } = parseArray(raw);
  const scans = value.filter(isScan).map(({ t, d, s, v }) => ({ t, d, s, v }));
  return { value: scans.slice(0, MAX_SCANS), ok };
}

/** All three keys; `null` means the storage adapter itself failed. */
export function parseUserData(raw: StoredRaw | null): UserData {
  if (raw === null) return { ...EMPTY_USER_DATA, unavailable: true };
  const blocklist = parseList(raw.blocklist);
  const allowlist = parseList(raw.allowlist);
  const history = parseHistory(raw.history);
  return {
    blocklist: blocklist.value,
    allowlist: allowlist.value,
    history: history.value,
    // Anything but exactly "on" (absent, "off", garbage) is off: the safe default never sends data.
    aiEnabled: raw.ai === AI_ON,
    unavailable: !(blocklist.ok && allowlist.ok && history.ok),
  };
}
