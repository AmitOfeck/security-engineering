import { describe, expect, it } from 'vitest';
import { NEVER_STRONG, categoryTotal, isStrong, score } from '../src/core/scoring';
import { finding } from './helpers';

describe('scoring', () => {
  it('caps each category and the total (AC-30)', () => {
    expect(categoryTotal('links', [finding('links', 25), finding('links', 25), finding('links', 15)])).toBe(30);
    expect(categoryTotal('auth', [finding('auth', 40), finding('auth', 5)])).toBe(40);
    expect(categoryTotal('text', [finding('text', 10), finding('text', 5)])).toBe(15);
    expect(categoryTotal('text', [finding('text', 10), finding('text', 10), finding('text', 10)])).toBe(25);
    const all = score(
      [finding('auth', 40), finding('impersonation', 40), finding('attachments', 35), finding('links', 30), finding('hidden', 30)],
      [],
    );
    expect(all.score).toBe(100);
  });

  it('adds 5 per extra distinct link finding (AC-21)', () => {
    expect(categoryTotal('links', [finding('links', 25), finding('links', 15)])).toBe(30);
    expect(categoryTotal('links', [finding('links', 15), finding('links', 15)])).toBe(20);
  });

  it('marks 25+ as strong except never-strong categories (AC-31)', () => {
    expect([...NEVER_STRONG]).toEqual(['text', 'domainAge', 'ai']);
    expect(isStrong(finding('links', 25))).toBe(true);
    expect(isStrong(finding('hidden', 15))).toBe(false);
    expect(isStrong(finding('text', 25))).toBe(false);
  });

  it('two strong findings in different categories give Likely malicious (AC-32)', () => {
    const result = score([finding('auth', 25, 'auth.dmarcFailNone'), finding('links', 25, 'links.textMismatch')], []);
    expect(result.score).toBe(50);
    expect(result.verdict).toBe('malicious');
    expect(result.override).toBe('twoStrong');
  });

  it('weak findings only stop at Suspicious (AC-33)', () => {
    const result = score(
      [finding('impersonation', 15), finding('replyTo', 15), finding('attachments', 20), finding('hidden', 15), finding('text', 10), finding('text', 5)],
      [],
    );
    expect(result.score).toBe(80);
    expect(result.verdict).toBe('suspicious');
    expect(result.override).toBe('noStrong');
  });

  it('two strong findings in the same category do not trigger the override (AC-34)', () => {
    const result = score([finding('links', 25), finding('links', 25, 'links.textMismatch')], []);
    expect(result.score).toBe(30);
    expect(result.verdict).toBe('suspicious');
    expect(result.override).toBeNull();
  });

  it('applies the thresholds (AC-35)', () => {
    expect(score([finding('text', 10), finding('text', 5), finding('hidden', 14)], []).verdict).toBe('none');
    expect(score([finding('attachments', 30)], []).verdict).toBe('suspicious');
    const seventy = score([finding('auth', 40), finding('hidden', 30)], []);
    expect(seventy.score).toBe(70);
    expect(seventy.verdict).toBe('malicious');
    expect(seventy.override).toBeNull();
    expect(score([], []).verdict).toBe('none');
  });

  it('sorts findings by points and drops zero-point findings', () => {
    const result = score([finding('text', 5), finding('links', 25), finding('replyTo', 0)], []);
    expect(result.findings.map((f) => f.points)).toEqual([25, 5]);
  });
});
