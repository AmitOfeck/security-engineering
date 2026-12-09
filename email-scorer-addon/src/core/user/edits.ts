// What a settings callback changes (D-40, D-41), as a pure function: the callback hands in the
// freshly read UserData and the untrusted event values, and gets back the keys to write and a
// fixed notification. Nothing here trusts a parameter because our own card produced it.
import { NOTICES } from '../view/settingsView';
import { ENTRY_ERRORS, addEntry, removeAt, type ListName } from './lists';
import { AI_OFF, AI_ON, type StoredRaw, type UserData } from './stored';

export type Edit =
  | { kind: 'add'; list: ListName; text: string }
  | { kind: 'remove'; list: ListName; index: number; version: string }
  | { kind: 'clearHistory' }
  | { kind: 'setAi'; on: boolean };

/** `refresh`: the list screen must be drawn again (it changed, or the card was stale). */
export type EditOutcome = { write: Partial<StoredRaw> | null; notice: string; refresh: boolean };

export function parseListName(value: unknown): ListName | null {
  return value === 'block' || value === 'allow' ? value : null;
}

/** A list version written by our card (see listVersion), or "" for anything else. */
export function parseVersion(value: unknown): string {
  return typeof value === 'string' && /^[0-9a-f]{1,8}$/.test(value) ? value : '';
}

/** A small non-negative integer written by our card, or NaN for anything else. */
export function parseIndex(value: unknown): number {
  return typeof value === 'string' && /^\d{1,3}$/.test(value) ? Number(value) : Number.NaN;
}

const keyOf = (list: ListName) => (list === 'block' ? 'blocklist' : 'allowlist');
const otherOf = (list: ListName): ListName => (list === 'block' ? 'allow' : 'block');
const entriesOf = (user: UserData, list: ListName) => (list === 'block' ? user.blocklist : user.allowlist);

export function applyEdit(user: UserData, edit: Edit): EditOutcome {
  if (edit.kind === 'setAi') return { write: { ai: edit.on ? AI_ON : AI_OFF }, notice: edit.on ? NOTICES.aiOn : NOTICES.aiOff, refresh: true };
  if (edit.kind === 'clearHistory') return { write: { history: '[]' }, notice: NOTICES.historyCleared, refresh: true };

  if (edit.kind === 'remove') {
    const next = removeAt(entriesOf(user, edit.list), edit.index, edit.version);
    if (!next) return { write: null, notice: NOTICES.stale, refresh: true };
    return { write: { [keyOf(edit.list)]: JSON.stringify(next) }, notice: NOTICES.removed, refresh: true };
  }

  const other = otherOf(edit.list);
  const before = entriesOf(user, other);
  const added = addEntry(edit.list, entriesOf(user, edit.list), before, edit.text);
  // A rejected or duplicate entry changes nothing, so the card (and the typed text) stays.
  if (!added.ok) return { write: null, notice: ENTRY_ERRORS[added.error], refresh: false };
  const moved = added.other.length !== before.length;
  if (added.duplicate && !moved) return { write: null, notice: NOTICES.duplicate, refresh: false };
  // The other list is written only when the entry moved out of it.
  const write: Partial<StoredRaw> = { [keyOf(edit.list)]: JSON.stringify(added.entries) };
  if (moved) write[keyOf(other)] = JSON.stringify(added.other);
  return {
    write,
    notice: moved ? NOTICES.moved[edit.list] : NOTICES.added[edit.list],
    refresh: true,
  };
}
