// The settings callbacks' pure part (edits.ts) and the settings screens' view-models (D-40, D-41).
import { describe, expect, it } from 'vitest';
import { applyEdit, parseIndex, parseListName, parseVersion } from '../src/core/user/edits';
import { listVersion } from '../src/core/user/lists';
import { ENTRY_ERRORS } from '../src/core/user/lists';
import { EMPTY_USER_DATA, parseUserData, type UserData } from '../src/core/user/stored';
import { NOTICES, toHistoryView, toListView, toSettingsView } from '../src/core/view/settingsView';

const user = (u: Partial<UserData>): UserData => ({ ...EMPTY_USER_DATA, ...u });

/** Applies an outcome's writes to stored strings, like the adapter would, and reads them back. */
function roundTrip(start: UserData, writes: Record<string, string | null> | null): UserData {
  const stored = { blocklist: JSON.stringify(start.blocklist), allowlist: JSON.stringify(start.allowlist), history: JSON.stringify(start.history), ai: start.aiEnabled ? 'on' : null };
  return parseUserData({ ...stored, ...(writes ?? {}) });
}

describe('callback parameters are untrusted (D-41)', () => {
  it('accepts only known list names and small integers', () => {
    expect(parseListName('block')).toBe('block');
    expect(parseListName('allow')).toBe('allow');
    for (const bad of ['Block', 'history', '', undefined, null, 1]) expect(parseListName(bad)).toBeNull();
    expect(parseIndex('3')).toBe(3);
    for (const bad of ['', '-1', '1.5', '1e2', '0x10', '9999', ' 1', undefined]) expect(parseIndex(bad)).toBeNaN();
    expect(parseVersion('1a2b3c4d')).toBe('1a2b3c4d');
    for (const bad of ['', 'XYZ', '123456789', '<b>', undefined]) expect(parseVersion(bad)).toBe('');
  });
});

describe('edits (AC-8, AC-11, AC-12, AC-15)', () => {
  it('adds a typed entry, normalized, and says so', () => {
    const out = applyEdit(user({}), { kind: 'add', list: 'block', text: ' Evil.Example.COM ' });
    expect(out.notice).toBe(NOTICES.added.block);
    expect(roundTrip(user({}), out.write).blocklist).toEqual(['evil.example.com']);
  });

  it('rejects an invalid entry with its fixed message and writes nothing', () => {
    expect(applyEdit(user({}), { kind: 'add', list: 'allow', text: 'co.uk' })).toEqual({ write: null, notice: ENTRY_ERRORS.publicSuffix, refresh: false });
    expect(applyEdit(user({}), { kind: 'add', list: 'allow', text: '<b>x</b>' })).toEqual({ write: null, notice: ENTRY_ERRORS.invalid, refresh: false });
  });

  it('ignores a duplicate without writing', () => {
    expect(applyEdit(user({ blocklist: ['example.com'] }), { kind: 'add', list: 'block', text: 'EXAMPLE.com' })).toEqual({
      write: null,
      notice: NOTICES.duplicate,
      refresh: false,
    });
  });

  it('writes only the list it changed when nothing moves (code review)', () => {
    const out = applyEdit(user({ allowlist: ['trusted.example.com'] }), { kind: 'add', list: 'block', text: 'evil.example.com' });
    expect(Object.keys(out.write ?? {})).toEqual(['blocklist']);
  });

  it('moves an entry between lists', () => {
    const start = user({ allowlist: ['example.com'] });
    const out = applyEdit(start, { kind: 'add', list: 'block', text: 'example.com' });
    expect(out.notice).toBe(NOTICES.moved.block);
    const after = roundTrip(start, out.write);
    expect(after.blocklist).toEqual(['example.com']);
    expect(after.allowlist).toEqual([]);
  });

  it('removes by position, and refuses a stale position', () => {
    const start = user({ blocklist: ['a.example.com', 'b.example.com'] });
    const version = listVersion(start.blocklist);
    const out = applyEdit(start, { kind: 'remove', list: 'block', index: 0, version });
    expect(roundTrip(start, out.write).blocklist).toEqual(['b.example.com']);
    const stale = { write: null, notice: NOTICES.stale, refresh: true };
    expect(applyEdit(start, { kind: 'remove', list: 'block', index: 0, version: listVersion(['other.example.com']) })).toEqual(stale);
    expect(applyEdit(start, { kind: 'remove', list: 'block', index: Number.NaN, version })).toEqual(stale);
  });

  it('clears the history and keeps the lists', () => {
    const start = user({ blocklist: ['example.com'], history: [{ t: 1, d: 'example.com', s: 0, v: 'none' }] });
    const after = roundTrip(start, applyEdit(start, { kind: 'clearHistory' }).write);
    expect(after.history).toEqual([]);
    expect(after.blocklist).toEqual(['example.com']);
  });
});

describe('settings screens show stored values as text (AC-9)', () => {
  it('escapes and defangs entries even if storage held markup or bidi characters', () => {
    // parseList() drops such entries; this checks the second line of defense on its own.
    const hostile = user({ blocklist: ['<a href="https://evil.test">x</a>', 'exa‮mple.com'] });
    const view = toListView('block', hostile);
    expect(view.entries[0]).toBe('&lt;a href=&quot;hxxps://evil[.]test&quot;&gt;x&lt;/a&gt;');
    expect(view.entries[1]).toBe('exa[U+202E]mple[.]com');
  });

  it('drops hostile entries when they come from storage', () => {
    const data = parseUserData({ blocklist: JSON.stringify(['<b>x</b>.com', 'example.com']), allowlist: null, history: null, ai: null });
    expect(toListView('block', data).entries).toEqual(['example[.]com']);
  });

  it('shows long entries in full, so two of them never look the same (code review)', () => {
    const a = `${'a'.repeat(100)}.example.com`;
    const view = toListView('block', user({ blocklist: [a, `${'a'.repeat(99)}b.example.com`] }));
    expect(view.entries[0]).not.toBe(view.entries[1]);
    expect(view.entries[0]).not.toContain('\u2026');
  });

  it('shows counts, the full state and the unavailable note', () => {
    expect(toSettingsView(user({ blocklist: ['a.com'] })).block).toBe('Blocklist (1)');
    expect(toListView('allow', user({})).emptyText).toBe('The list is empty.');
    expect(toListView('allow', user({ unavailable: true })).unavailable).toMatch(/could not be read/);
  });

  it('shows history rows with only the time, domain, score and verdict', () => {
    const now = 1_765_000_000_000;
    const view = toHistoryView(user({ history: [{ t: now - 5 * 60_000, d: 'example.com', s: 70, v: 'malicious' }, { t: now, d: '', s: 0, v: 'none' }] }), now);
    expect(view.rows).toEqual([
      { label: '5 min ago', text: 'example[.]com — 70 / 100, Likely malicious' },
      { label: 'just now', text: '(unknown sender) — 0 / 100, No strong indicators' },
    ]);
  });
});

// Spec 4: the AI switch (D-10 safeguard 1, D-57).
describe('AI switch (spec 4 AC-1)', () => {
  it('is off unless the stored value is exactly "on"', () => {
    const raw = { blocklist: null, allowlist: null, history: null };
    expect(parseUserData({ ...raw, ai: null }).aiEnabled).toBe(false);
    expect(parseUserData({ ...raw, ai: 'off' }).aiEnabled).toBe(false);
    for (const bad of ['ON', 'true', '1', ' on', '{"on":true}']) expect(parseUserData({ ...raw, ai: bad }).aiEnabled).toBe(false);
    expect(parseUserData({ ...raw, ai: 'on' }).aiEnabled).toBe(true);
    expect(parseUserData(null).aiEnabled).toBe(false);
  });

  it('writes "on" or "off" and says so with a fixed notice', () => {
    expect(applyEdit(user({}), { kind: 'setAi', on: true })).toEqual({ write: { ai: 'on' }, notice: NOTICES.aiOn, refresh: true });
    expect(applyEdit(user({ aiEnabled: true }), { kind: 'setAi', on: false })).toEqual({ write: { ai: 'off' }, notice: NOTICES.aiOff, refresh: true });
    expect(roundTrip(user({}), { ai: 'on' }).aiEnabled).toBe(true);
  });

  it('the settings screen shows the switch state and says what is sent, and to whom', () => {
    expect(toSettingsView(user({})).aiOn).toBe(false);
    expect(toSettingsView(user({ aiEnabled: true })).aiOn).toBe(true);
    const help = toSettingsView(user({})).aiHelp;
    expect(help).toContain('Gemini');
    expect(help).toContain('test mail');
    expect(help).toContain('never sent');
  });
});
