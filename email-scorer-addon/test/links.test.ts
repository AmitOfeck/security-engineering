import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { buildContext } from '../src/core/context';
import { linksSignal, unwrapGoogleRedirect } from '../src/core/signals/links';
import { loadEml } from './eml';
import { input, rules } from './input';

describe('links', () => {
  it('flags text-vs-target mismatches, IPs, punycode and shorteners; spares trackers and the sender (AC-18 to AC-20)', async () => {
    const out = linksSignal(buildContext(await loadEml('deceptive-links.eml')));
    expect(out.findings.map((f) => `${f.rule}:${f.evidence.map((e) => e.value).join('>')}`)).toEqual([
      'links.textMismatch:https://www.paypal.com/signin>login.evil.test',
      'links.ipHost:http://203.0.113.5/a',
      'links.ipHost:http://0x7f.1/b',
      'links.punycodeHost:xn--pypal-4ve.com',
      'links.textMismatch:www.microsoft.com>bit.ly',
    ]);
  });

  it('does not compare "Click here" text, and ignores non-web links', () => {
    expect(rules(linksSignal, input({ html: '<a href="https://evil.test">Click here</a><a href="mailto:x@evil.test">paypal.com</a>' }))).toEqual([]);
  });

  it('caps three distinct findings at 30 (AC-21)', async () => {
    const result = analyze(await loadEml('deceptive-links.eml'));
    const links = result.findings.filter((f) => f.category === 'links').map((f) => f.points);
    expect(links.length).toBeGreaterThanOrEqual(3);
    expect(result.score).toBe(30);
  });

  it('unwraps Gmail\u2019s google.com/url redirector before checking (D-32)', () => {
    const wrapped = 'https://www.google.com/url?q=http://203.0.113.5/login&source=gmail&ust=1&sa=E';
    expect(unwrapGoogleRedirect(wrapped)).toBe('http://203.0.113.5/login');
    expect(unwrapGoogleRedirect('https://www.google.com/url?sa=t&url=https%3A%2F%2Fxn--pypal-4ve.com%2F')).toBe('https://xn--pypal-4ve.com/');
    expect(unwrapGoogleRedirect('https://www.google.com/search?q=paypal')).toBe('https://www.google.com/search?q=paypal');
    const out = linksSignal(buildContext(input({ html: `<a href="${wrapped}">https://www.paypal.com/signin</a>` })));
    expect(out.findings.map((f) => f.rule)).toEqual(['links.ipHost', 'links.textMismatch']);
  });

  it('compares only the visible link text, ignoring hidden text inside the link', () => {
    const html = '<a href="https://attacker.example/x">paypal.com<span style="display:none"> ok go</span></a>';
    expect(rules(linksSignal, input({ html }))).toEqual(['links.textMismatch']);
  });

  it('flags a brand domain in the text even when the target is the sender\u2019s own domain (D-33)', () => {
    const from = 'Bob <bob@evil.example>';
    expect(rules(linksSignal, input({ from, html: '<a href="https://evil.example/login">paypal.com</a>' }))).toEqual(['links.textMismatch']);
    // The sender's own links that show another of its own domains stay unflagged.
    expect(rules(linksSignal, input({ from, html: '<a href="https://evil.example/x">www.other-site.example</a>' }))).toEqual([]);
  });

  it('treats file names such as invoice.zip as text, not as an address (D-34)', () => {
    expect(rules(linksSignal, input({ html: '<a href="https://drive.google.com/x">invoice.zip</a><a href="https://drive.google.com/y">notes.md</a>' }))).toEqual([]);
    expect(rules(linksSignal, input({ html: '<a href="https://evil.test/x">https://paypal.zip</a>' }))).toEqual(['links.textMismatch']);
  });

  it('does not unwrap look-alike redirector hosts (D-32)', () => {
    for (const host of ['google.evil.com', 'www.google.com.evil.ru', 'google.co.evil.test']) {
      const href = `https://${host}/url?q=https%3A%2F%2Fpaypal.com`;
      expect(unwrapGoogleRedirect(href)).toBe(href);
      expect(rules(linksSignal, input({ html: `<a href="${href}">paypal.com</a>` }))).toEqual(['links.textMismatch']);
    }
  });
});
