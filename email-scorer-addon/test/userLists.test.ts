import { describe, expect, it } from 'vitest';
import {
  ENTRY_ERRORS,
  MAX_ENTRIES,
  addEntry,
  listVersion,
  matchEntry,
  normalizeEntry,
  removeAt,
  senderEntry,
  senderOf,
} from '../src/core/user/lists';

const error = (input: string) => {
  const out = normalizeEntry(input);
  return out.ok ? null : out.error;
};

describe('list entries (D-38)', () => {
  it('normalizes case and whitespace, and keeps addresses and hosts', () => {
    expect(normalizeEntry('  Example.COM ')).toEqual({ ok: true, entry: 'example.com' });
    expect(normalizeEntry('Boss@Mail.Example.com')).toEqual({ ok: true, entry: 'boss@mail.example.com' });
    expect(normalizeEntry('evil.github.io')).toEqual({ ok: true, entry: 'evil.github.io' });
    expect(normalizeEntry('example.com.')).toEqual({ ok: true, entry: 'example.com' });
  });

  it('stores an internationalized domain in ASCII (AC-10)', () => {
    expect(normalizeEntry('bücher.de')).toEqual({ ok: true, entry: 'xn--bcher-kva.de' });
    expect(normalizeEntry('pаypal.com')).toEqual({ ok: true, entry: 'xn--pypal-4ve.com' });
    const sender = senderOf('Shop <info@bücher.de>');
    expect(sender && matchEntry(['xn--bcher-kva.de'], sender)).toBe('xn--bcher-kva.de');
  });

  it('rejects empty, too long, invalid, IP and public-suffix entries with a clear message (AC-7)', () => {
    expect(error('   ')).toBe('empty');
    expect(error(`${'a'.repeat(120)}.example.com`)).toBe('tooLong');
    expect(error('not a domain')).toBe('invalid');
    expect(error('example')).toBe('invalid');
    expect(error('example.com/login')).toBe('invalid');
    expect(error('example.com:443')).toBe('invalid');
    expect(error('a..b.com')).toBe('invalid');
    expect(error('@example.com')).toBe('invalid');
    expect(error('"john doe"@example.com')).toBe('invalid');
    expect(error('203.0.113.5')).toBe('ip');
    expect(error('com')).toBe('publicSuffix');
    expect(error('co.uk')).toBe('publicSuffix');
    expect(error('github.io')).toBe('publicSuffix');
    for (const id of ['empty', 'tooLong', 'invalid', 'ip', 'publicSuffix'] as const) expect(ENTRY_ERRORS[id]).toMatch(/\.$/);
  });

  it('rejects HTML, bidi and zero-width characters instead of storing them (AC-9)', () => {
    expect(error('<b>evil</b>.com')).toBe('invalid');
    expect(error('<a href="https://evil.test">x</a>')).toBe('invalid');
    expect(error('exa‮mple.com')).toBe('invalid');
    expect(error('pay​pal.com')).toBe('invalid');
    // The message is fixed text and never echoes the input.
    expect(Object.values(ENTRY_ERRORS).join(' ')).not.toContain('<');
  });
});

describe('editing a list (AC-8, AC-11, AC-12)', () => {
  it('ignores exact duplicates and caps the list at 50', () => {
    const once = addEntry('block', [], [], 'Example.com');
    expect(once).toEqual({ ok: true, entries: ['example.com'], other: [], duplicate: false });
    const twice = addEntry('block', ['example.com'], [], 'EXAMPLE.COM');
    expect(twice).toEqual({ ok: true, entries: ['example.com'], other: [], duplicate: true });
    const full = Array.from({ length: MAX_ENTRIES }, (_, i) => `d${i}.example.com`);
    expect(addEntry('block', full, [], 'one-more.example.com')).toEqual({ ok: false, error: 'full' });
  });

  it('refuses to trust a whole free-mail domain, but accepts the address', () => {
    expect(addEntry('allow', [], [], 'gmail.com')).toEqual({ ok: false, error: 'freemail' });
    expect(addEntry('allow', [], [], 'friend@gmail.com')).toMatchObject({ ok: true, entries: ['friend@gmail.com'] });
  });

  it('moves an entry from the other list', () => {
    expect(addEntry('allow', [], ['example.com', 'other.example'], 'example.com')).toMatchObject({
      ok: true,
      entries: ['example.com'],
      other: ['other.example'],
    });
  });

  it('removes by position only when the list is still the one the card showed', () => {
    const list = ['a.com', 'b.com', 'c.com'];
    const v = listVersion(list);
    expect(removeAt(list, 1, v)).toEqual(['a.com', 'c.com']);
    expect(removeAt(['a.com', 'c.com'], 1, v)).toBeNull(); // stale card: an entry was removed
    // Stale card with the same size: another tab removed a.com and added d.com (code review).
    expect(removeAt(['b.com', 'c.com', 'd.com'], 2, v)).toBeNull();
    expect(removeAt(list, 5, v)).toBeNull();
    expect(removeAt(list, -1, v)).toBeNull();
    expect(removeAt(list, 0.5, v)).toBeNull();
    expect(removeAt(list, Number.NaN, v)).toBeNull();
    expect(removeAt(list, 0, '')).toBeNull();
  });
});

describe('matching (D-38, AC-5)', () => {
  const sender = (from: string) => {
    const s = senderOf(from);
    if (!s) throw new Error('no sender');
    return s;
  };

  it('matches an exact address, a domain, and its subdomains', () => {
    expect(matchEntry(['boss@example.com'], sender('"Boss" <BOSS@example.com>'))).toBe('boss@example.com');
    expect(matchEntry(['boss@example.com'], sender('other@example.com'))).toBeNull();
    expect(matchEntry(['example.com'], sender('news@mail.example.com'))).toBe('example.com');
  });

  it('never matches a lookalike or a look-alike suffix', () => {
    for (const from of ['a@examp1e.com', 'a@example.com.evil.net', 'a@evilexample.com', 'a@xn--exmple-cua.com', 'a@exаmple.com']) {
      expect(matchEntry(['example.com'], sender(from))).toBeNull();
    }
  });

  it('matches a blocked domain whatever the local part looks like (code review)', () => {
    for (const from of ['"a b"@evil.example.com', `${'a'.repeat(70)}@evil.example.com`, '<a..b@Evil.Example.com>']) {
      expect(matchEntry(['evil.example.com'], sender(from))).toBe('evil.example.com');
    }
    expect(senderEntry(`${'a'.repeat(70)}@gmail.com`)).toBeNull();
    expect(senderEntry(`${'a'.repeat(70)}@evil.example.com`)).toBe('example.com');
  });

  it('gives no sender for an IP or unparsable From', () => {
    expect(senderOf('a@[203.0.113.5]')).toBeNull();
    expect(senderOf('a@203.0.113.5')).toBeNull();
    expect(senderOf('not an address')).toBeNull();
  });

  it('picks the domain for Block or Trust, or the address for free mail (D-41)', () => {
    expect(senderEntry('"Shop" <news@mail.shop.example.com>')).toBe('example.com');
    expect(senderEntry('Friend <Friend@Gmail.com>')).toBe('friend@gmail.com');
    expect(senderEntry('nobody')).toBeNull();
  });
});
