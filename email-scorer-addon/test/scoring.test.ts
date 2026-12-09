import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze';
import { NEVER_STRONG, categoryTotal, isStrong, score } from '../src/core/scoring';
import { toViewModel } from '../src/core/view/viewModel';
import { emlToInput } from './eml';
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
    expect([...NEVER_STRONG]).toEqual(['text', 'domainAge']);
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

  it('one strong finding alone is at least Suspicious (D-60)', () => {
    for (const rule of ['auth.dmarcFailNone', 'links.textMismatch', 'links.ipHost'] as const) {
      const result = score([finding(rule === 'auth.dmarcFailNone' ? 'auth' : 'links', 25, rule)], []);
      expect(result.score).toBe(25);
      expect(result.verdict).toBe('suspicious');
      expect(result.override).toBe('oneStrong');
    }
    // A strong finding already at 30 or more needs no override, and weak findings below 30 are untouched.
    expect(score([finding('attachments', 30)], []).override).toBeNull();
    expect(score([finding('hidden', 15), finding('text', 10)], []).verdict).toBe('none');
  });

  it('a spoofed sender under DMARC p=none with no other finding is Suspicious, not "No strong indicators" (D-60)', async () => {
    const raw = readFileSync(new URL('./fixtures/spoof-dmarc-none.eml', import.meta.url), 'utf8').replace(/^From: .*$/m, 'From: billing@example.com');
    const result = analyze(await emlToInput(raw));
    expect(result.findings.map((f) => f.rule)).toEqual(['auth.dmarcFailNone']);
    expect(result.verdict).toBe('suspicious');
    expect(toViewModel(result).overrideText).toContain('one finding is strong');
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
