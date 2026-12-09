import { describe, expect, it } from 'vitest';
import { MAX_SCANS, REPEAT_WINDOW_MS, isNewDomain, recordScan, timeAgo, type Scan } from '../src/core/user/history';
import { MAX_STORED_CHARS, parseHistory, parseList, parseUserData } from '../src/core/user/stored';

const T = 1_765_000_000_000;
const scan = (d: string, t = T, s = 10, v: Scan['v'] = 'none'): Scan => ({ t, d, s, v });

describe('scan history (D-39)', () => {
  it('keeps exactly the last 20 scans, newest first (AC-13)', () => {
    let history: Scan[] = [];
    for (let i = 0; i < 25; i++) history = recordScan(history, scan(`d${i}.example.com`, T + i * REPEAT_WINDOW_MS));
    expect(history).toHaveLength(MAX_SCANS);
    expect(history[0]?.d).toBe('d24.example.com');
    expect(history[19]?.d).toBe('d5.example.com');
    for (const h of history) expect(Object.keys(h).sort()).toEqual(['d', 's', 't', 'v']);
  });

  it('records the same message opened twice within 10 minutes once (AC-14)', () => {
    const first = recordScan([], scan('example.com', T));
    const again = recordScan(first, scan('example.com', T + 60_000));
    expect(again).toEqual([scan('example.com', T + 60_000)]);
    const later = recordScan(again, scan('example.com', T + 60_000 + REPEAT_WINDOW_MS));
    expect(later).toHaveLength(2);
    const otherScore = recordScan(first, scan('example.com', T + 60_000, 40, 'suspicious'));
    expect(otherScore).toHaveLength(2);
  });

  it('notes a new domain, not a known one, and not with an empty history (AC-16)', () => {
    const history = [scan('a.example', T - 3_600_000), scan('b.example', T - 7_200_000)];
    expect(isNewDomain(history, 'c.example', T)).toBe(true);
    expect(isNewDomain(history, 'b.example', T)).toBe(false);
    expect(isNewDomain([], 'c.example', T)).toBe(false);
    expect(isNewDomain(history, '', T)).toBe(false);
    // Reopening: the newest scan from this domain, minutes ago, is this message itself.
    expect(isNewDomain([scan('c.example', T - 60_000), ...history], 'c.example', T)).toBe(true);
  });

  it('shows relative times', () => {
    expect(timeAgo(T, T + 10_000)).toBe('just now');
    expect(timeAgo(T, T + 5 * 60_000)).toBe('5 min ago');
    expect(timeAgo(T, T + 3 * 3_600_000)).toBe('3 h ago');
    expect(timeAgo(T, T + 49 * 3_600_000)).toBe('2 days ago');
    expect(timeAgo(T + 1000, T)).toBe('just now');
  });
});

describe('stored data is untrusted (D-40, AC-18)', () => {
  it('treats corrupt JSON, a wrong type or an oversized value as unavailable', () => {
    expect(parseList('{not json')).toEqual({ value: [], ok: false });
    expect(parseList('{"a":1}')).toEqual({ value: [], ok: false });
    expect(parseList(JSON.stringify(['a.com']).padEnd(MAX_STORED_CHARS + 1, ' '))).toEqual({ value: [], ok: false });
    expect(parseList(null)).toEqual({ value: [], ok: true });
  });

  it('drops invalid, non-canonical and duplicate list items', () => {
    const raw = JSON.stringify(['example.com', 'example.com', 'EXAMPLE.org', '<b>x</b>.com', 'com', 42, null, 'a@b.example.com']);
    expect(parseList(raw)).toEqual({ value: ['example.com', 'a@b.example.com'], ok: true });
  });

  it('keeps only history items with exactly the four fields and valid values', () => {
    const good = scan('example.com');
    const raw = JSON.stringify([
      good,
      { ...good, subject: 'Your invoice' },
      { ...good, v: 'safe' },
      { ...good, s: 101 },
      { ...good, d: '<b>x</b>' },
      { t: 'yesterday', d: '', s: 0, v: 'none' },
      [1, 2, 3],
      'text',
    ]);
    expect(parseHistory(raw)).toEqual({ value: [good], ok: true });
  });

  it('keeps the good keys when one key is corrupt', () => {
    const data = parseUserData({ blocklist: '["evil.example.com"]', allowlist: null, history: '][', ai: null });
    expect(data).toEqual({ blocklist: ['evil.example.com'], allowlist: [], history: [], aiEnabled: false, unavailable: true });
    expect(parseUserData(null).unavailable).toBe(true);
  });
});
