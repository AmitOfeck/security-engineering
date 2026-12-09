// The only code that touches PropertiesService and LockService (D-15, D-40). It moves raw strings
// in and out of UserProperties and holds no logic: parsing and validation live in core/user.
// Nothing here logs, and reads never throw.
import { KEYS, type StoredRaw } from '../core/user/stored';

const LOCK_WAIT_MS = 3000;

/** Reads all four keys in one call; null when the store itself cannot be read. */
export function readStored(): StoredRaw | null {
  try {
    const all = PropertiesService.getUserProperties().getProperties();
    return {
      blocklist: all[KEYS.block] ?? null,
      allowlist: all[KEYS.allow] ?? null,
      history: all[KEYS.history] ?? null,
      ai: all[KEYS.ai] ?? null,
    };
  } catch {
    return null;
  }
}

/** Writes several keys at once. May throw (quota or size); callers decide what that means. */
export function writeStored(values: Partial<StoredRaw>): void {
  const props: Record<string, string> = {};
  if (values.blocklist !== undefined && values.blocklist !== null) props[KEYS.block] = values.blocklist;
  if (values.allowlist !== undefined && values.allowlist !== null) props[KEYS.allow] = values.allowlist;
  if (values.history !== undefined && values.history !== null) props[KEYS.history] = values.history;
  if (values.ai !== undefined && values.ai !== null) props[KEYS.ai] = values.ai;
  PropertiesService.getUserProperties().setProperties(props, false);
}

/**
 * Runs a read-change-write under the user lock, so two Gmail tabs cannot overwrite each other's
 * edit (D-40). Returns null when the lock is busy.
 */
export function withUserLock<T>(work: () => T, waitMs = LOCK_WAIT_MS): { value: T } | null {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(waitMs)) return null;
  try {
    return { value: work() };
  } finally {
    lock.releaseLock();
  }
}

/** Script Properties key for the URLhaus Auth-Key (D-47). Set by hand in the Apps Script editor. */
export const URLHAUS_KEY_PROPERTY = 'URLHAUS_AUTH_KEY';

/**
 * The URLhaus key, or null when it is not set (spec 2). Unlike readStored, a failure throws, so the
 * caller shows "unavailable" rather than "not configured". The key is never logged or returned
 * anywhere except to the network adapter.
 */
export function readUrlhausKey(): string | null {
  const value = PropertiesService.getScriptProperties().getProperty(URLHAUS_KEY_PROPERTY);
  return value && value.trim() ? value.trim() : null;
}

/** Script Properties key for the Anthropic API key (D-55). Set by hand in the Apps Script editor. */
export const ANTHROPIC_KEY_PROPERTY = 'ANTHROPIC_API_KEY';

/**
 * The Anthropic API key, or null when it is not set (spec 4). Like readUrlhausKey, a failure throws,
 * so the caller shows "unavailable" rather than "not configured". Never logged or shown.
 */
export function readAnthropicKey(): string | null {
  const value = PropertiesService.getScriptProperties().getProperty(ANTHROPIC_KEY_PROPERTY);
  return value && value.trim() ? value.trim() : null;
}
