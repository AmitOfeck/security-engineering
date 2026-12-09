// The only code that touches PropertiesService and LockService (D-15, D-40). It moves raw strings
// in and out of UserProperties and holds no logic: parsing and validation live in core/user.
// Nothing here logs, and reads never throw.
import { KEYS, type StoredRaw } from '../core/user/stored';

const LOCK_WAIT_MS = 3000;

/** Reads all three keys in one call; null when the store itself cannot be read. */
export function readStored(): StoredRaw | null {
  try {
    const all = PropertiesService.getUserProperties().getProperties();
    return { blocklist: all[KEYS.block] ?? null, allowlist: all[KEYS.allow] ?? null, history: all[KEYS.history] ?? null };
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
