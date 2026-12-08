import { describe, expect, it } from 'vitest';
import { score } from '../src/core/scoring';
import { defang, displayText } from '../src/core/view/text';
import { MAX_REASONS, NEXT_STEPS, NOT_CHECKED, toViewModel } from '../src/core/view/viewModel';
import type { Finding } from '../src/core/types';
import { finding } from './helpers';

describe('displayText (AC-37, AC-38)', () => {
  it('escapes markup from the email', () => {
    const out = displayText('<a href="https://evil.test">PayPal</a><b>Safe</b>', 200);
    expect(out).not.toMatch(/[<>]/);
    expect(out).toContain('&lt;a href=&quot;https://evil.test&quot;&gt;');
    expect(displayText("it's & ok", 50)).toBe('it&#x27;s &amp; ok');
  });

  it('truncates before escaping, so an entity is never cut', () => {
    const value = 'a'.repeat(78) + '&&';
    const out = displayText(value, 79);
    expect(out).toBe('a'.repeat(78) + '\u2026');
    const kept = displayText('a'.repeat(77) + '&', 79);
    expect(kept.endsWith('&amp;')).toBe(true);
  });

  it('makes bidi and zero-width characters visible', () => {
    expect(displayText('invoice\u202elmth.pdf', 80)).toBe('invoice[U+202E]lmth.pdf');
    expect(displayText('pass\u200bword', 80)).toBe('pass[U+200B]word');
  });

  it('defangs domains and URLs', () => {
    expect(defang('https://www.paypal.com/x')).toBe('hxxps://www[.]paypal[.]com/x');
    expect(defang('evil.test')).toBe('evil[.]test');
    expect(defang('http://1.2.3.4/login')).toBe('hxxp://1[.]2[.]3[.]4/login');
    expect(defang('203.0.113.5')).toBe('203[.]0[.]113[.]5');
  });
});

describe('toViewModel (AC-36)', () => {
  it('shows the top reasons by points with source labels, then "and N more"', () => {
    const many: Finding[] = Array.from({ length: 12 }, (_, i) => finding('links', 10 + i));
    const vm = toViewModel(score(many, []));
    expect(vm.reasons).toHaveLength(MAX_REASONS);
    expect(vm.reasons[0]?.label).toBe('+21 \u00b7 Built-in check \u00b7 weak');
    expect(vm.moreText).toBe('and 4 more findings with fewer points');
  });

  it('includes the override line, next steps and the not-checked line', () => {
    const vm = toViewModel(score([finding('auth', 25, 'auth.dmarcFailNone'), finding('links', 25)], []));
    expect(vm.verdictText).toBe('Likely malicious');
    expect(vm.overrideText).toContain('two different categories');
    expect(vm.nextSteps).toEqual(NEXT_STEPS);
    expect(vm.notChecked).toBe(NOT_CHECKED);
  });

  it('shows no next steps for a clean result, and never promises safety', () => {
    const vm = toViewModel(score([], []));
    expect(vm.verdictText).toBe('No strong indicators');
    expect(vm.nextSteps).toEqual([]);
    expect(vm.footer).toContain('does not mean the email is safe');
  });

  it('escapes and defangs evidence inside the reason text', () => {
    const f: Finding = {
      category: 'impersonation',
      rule: 'impersonation.displayName',
      points: 35,
      evidence: [
        { kind: 'name', value: '<b>PayPal</b>' },
        { kind: 'domain', value: 'evil.test' },
      ],
      source: 'builtin',
    };
    const vm = toViewModel(score([f], []));
    expect(vm.reasons[0]?.text).toContain('&lt;b&gt;PayPal&lt;/b&gt;, evil[.]test');
  });
});
