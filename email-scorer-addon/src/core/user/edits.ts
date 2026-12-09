// What a settings callback changes (D-40, D-41), as a pure function: the callback hands in the
// freshly read UserData and the untrusted event values, and gets back the keys to write and a
// fixed notification. Nothing here trusts a parameter because our own card produced it.
import { NOTICES } from '../view/settingsView';
import { ENTRY_ERRORS, addEntry, removeAt, type ListName } from './lists';
import type { StoredRaw, UserData } from './stored';

export type Edit =
  | { kind: 'add'; list: ListName; text: string }
  | { kind: 'remove'; list: ListName; index: number; size: number }
  | { kind: 'clearHistory' };

export type EditOutcome = { write: Partial<StoredRaw> | null; notice: string };

export function parseListName(value: unknown): ListName | null {
  return value === 'block' || value === 'allow' ? value : null;
}

/** A small non-negative integer written by our card, or NaN for anything else. */
export function parseIndex(value: unknown): number {
  return typeof value === 'string' && /^\d{1,3}$/.test(value) ? Number(value) : Number.NaN;
}

const keyOf = (list: ListName) => (list === 'block' ? 'blocklist' : 'allowlist');
const otherOf = (list: ListName): ListName => (list === 'block' ? 'allow' : 'block');
const entriesOf = (user: UserData, list: ListName) => (list === 'block' ? user.blocklist : user.allowlist);

export function applyEdit(user: UserData, edit: Edit): EditOutcome {
  if (edit.kind === 'clearHistory') return { write: { history: '[]' }, notice: NOTICES.historyCleared };

  if (edit.kind === 'remove') {
    const next = removeAt(entriesOf(user, edit.list), edit.index, edit.size);
    if (!next) return { write: null, notice: NOTICES.stale };
    return { write: { [keyOf(edit.list)]: JSON.stringify(next) }, notice: NOTICES.removed };
  }

  const other = otherOf(edit.list);
  const before = entriesOf(user, other);
  const added = addEntry(edit.list, entriesOf(user, edit.list), before, edit.text);
  if (!added.ok) return { write: null, notice: ENTRY_ERRORS[added.error] };
  const moved = added.other.length !== before.length;
  if (added.duplicate && !moved) return { write: null, notice: NOTICES.duplicate };
  return {
    write: { [keyOf(edit.list)]: JSON.stringify(added.entries), [keyOf(other)]: JSON.stringify(added.other) },
    notice: moved ? NOTICES.moved[edit.list] : added.duplicate ? NOTICES.duplicate : NOTICES.added[edit.list],
  };
}
