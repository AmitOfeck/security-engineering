// Spec 2: the domain age and URLhaus signals, their scoring, and how the card shows them
// (D-12, D-13, D-46 to D-48). Lookups are given as data; nothing is fetched.
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { guard } from '../src/core/guard';
import { NEVER_STRONG } from '../src/core/scoring';
import type { DomainLookup, Lookups, MessageInput } from '../src/core/types';
import { EMPTY_USER_DATA } from '../src/core/user/stored';
import { toViewModel } from '../src/core/view/viewModel';
import { GMAIL_PASS, input } from './input';

const CHECKED_AT = '2026-12-09T12:00:00.000Z';
const daysAgo = (days: number): string => new Date(Date.parse(CHECKED_AT) - days * 24 * 60 * 60 * 1000).toISOString();
const notListed = { status: 'notListed' } as const;
const unavailable = { status: 'unavailable' } as const;
const aged = (domain: string, days: number): DomainLookup => ({ domain, age: { status: 'ok', registered: daysAgo(days) }, urlhaus: notListed });

function withLookups(domains: DomainLookup[], extra: Partial<Lookups> = {}, base: Partial<MessageInput> = {}): MessageInput {
  return input({ from: 'Shop <news@example.net>', ...base, lookups: { checkedAt: CHECKED_AT, domains, skipped: 0, urlhausConfigured: true, ...extra } });
}
const cardText = (msg: MessageInput): string => JSON.stringify(toViewModel(analyze(msg)));

describe('domain age (AC-1, AC-2)', () => {
  it('a sender domain registered 5 days ago adds 20 weak points from RDAP with the date as evidence', () => {
    const result = analyze(withLookups([aged('example.net', 5)]));
    expect(result.findings).toEqual([
      expect.objectContaining({ category: 'domainAge', rule: 'domainAge.new', points: 20, strong: false, source: 'rdap' }),
    ]);
    expect(result.findings[0]?.evidence).toEqual([{ kind: 'text', value: 'example.net (registered 2026-12-04)' }]);
    expect(result.score).toBe(20);
  });

  it('45 days and exactly 30 days add nothing', () => {
    expect(analyze(withLookups([aged('example.net', 45)])).findings).toEqual([]);
    expect(analyze(withLookups([aged('example.net', 30)])).findings).toEqual([]);
    expect(analyze(withLookups([aged('example.net', 29.9)])).score).toBe(20);
  });

  it('lists every new domain in one capped finding', () => {
    const result = analyze(withLookups([aged('example.net', 2), aged('example.org', 3)]));
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.evidence).toHaveLength(2);
    expect(result.score).toBe(20);
  });

  it('domain age alone never goes above Suspicious, even with other weak findings', () => {
    expect(NEVER_STRONG.has('domainAge')).toBe(true);
    const msg = withLookups([aged('example.net', 1)], {}, {
      // Weak findings only: Reply-To on free mail 15, text 15, hidden block 15, macro file 20, age 20.
      replyTo: 'billing@gmail.com',
      attachments: [{ name: 'invoice.docm', contentType: 'application/vnd.ms-word.document.macroEnabled.12' }],
      html: '<p>Please verify your password within 24 hours.</p><p>Hello</p><div style="display:none">' + 'lorem ipsum dolor sit amet '.repeat(3) + '</div>',
    });
    const result = analyze(msg);
    expect(result.findings.every((f) => !f.strong)).toBe(true);
    expect(result.findings.map((f) => f.category)).toContain('domainAge');
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.verdict).toBe('suspicious');
    expect(result.override).toBe('noStrong');
  });
});

describe('URLhaus (AC-3 to AC-5)', () => {
  const listed = (domain: string): DomainLookup => ({ domain, age: null, urlhaus: { status: 'listed', firstSeen: '2026-11-30' } });

  it('a listed link domain adds 35 strong points from URLhaus', () => {
    const result = analyze(withLookups([aged('example.net', 900), listed('example.org')]));
    expect(result.findings).toEqual([
      expect.objectContaining({ category: 'reputation', rule: 'reputation.urlhaus', points: 35, strong: true, source: 'urlhaus' }),
    ]);
    expect(result.findings[0]?.evidence).toEqual([{ kind: 'text', value: 'example.org (listed since 2026-11-30)' }]);
    expect(result.verdict).toBe('suspicious');
  });

  it('with another strong finding from a different category it gives Likely malicious', () => {
    const html = '<a href="https://example.org/login">https://www.paypal.com</a>';
    const result = analyze(withLookups([listed('example.org')], {}, { html }));
    expect(result.score).toBe(60);
    expect(result.verdict).toBe('malicious');
    expect(result.override).toBe('twoStrong');
  });

  it('a not-listed domain adds nothing and is never called clean or safe', () => {
    const msg = withLookups([aged('example.net', 900)]);
    expect(analyze(msg).findings).toEqual([]);
    const vm = toViewModel(analyze(msg));
    const shown = [...vm.info, ...vm.reasons.map((r) => r.text)].join(' ').toLowerCase();
    for (const word of ['clean', 'safe', 'not listed', 'no results']) expect(shown).not.toContain(word);
  });
});

describe('failures are info lines, never points (AC-6 to AC-10)', () => {
  it('shows unavailable lines with 0 points and keeps the local findings', () => {
    const html = '<a href="http://203.0.113.5/login">here</a>';
    const msg = withLookups([{ domain: 'example.net', age: unavailable, urlhaus: unavailable }], {}, { html });
    const result = analyze(msg);
    expect(result.findings.map((f) => f.rule)).toEqual(['links.ipHost']);
    expect(result.score).toBe(25);
    const vm = toViewModel(result);
    expect(vm.info).toContain('Domain age unavailable for: example[.]net');
    expect(vm.info).toContain('URLhaus check unavailable for: example[.]net');
  });

  it('a private-suffix domain shows domain age unavailable', () => {
    const vm = toViewModel(analyze(withLookups([{ domain: 'evil.github.io', age: null, urlhaus: notListed }])));
    expect(vm.info).toContain('Domain age unavailable for: evil[.]github[.]io');
  });

  it('a missing key shows "URLhaus not configured"', () => {
    const vm = toViewModel(analyze(withLookups([{ domain: 'example.net', age: unavailable, urlhaus: null }], { urlhausConfigured: false })));
    expect(vm.info).toContain('URLhaus not configured: domains were not checked against it.');
    expect(vm.info.some((l) => l.startsWith('URLhaus check unavailable'))).toBe(false);
  });

  it('names the domains that were sent, and how many were skipped', () => {
    const vm = toViewModel(analyze(withLookups([aged('example.net', 900), aged('example.org', 900)], { skipped: 3 })));
    expect(vm.info).toContain('Domain names sent for checks (RDAP registries, URLhaus): example[.]net, example[.]org');
    expect(vm.info).toContain('More domains were not looked up (limit reached): 3');
  });

  it('lists all 8 sent domain names, not only the first 3 (code review)', () => {
    const eight = Array.from({ length: 8 }, (_, i) => aged(`site${i}.example.net`, 900));
    const sent = toViewModel(analyze(withLookups(eight))).info.find((l) => l.startsWith('Domain names sent')) ?? '';
    for (let i = 0; i < 8; i += 1) expect(sent).toContain(`site${i}[.]example[.]net`);
    expect(sent).not.toContain('more');
  });

  it('shows no lookup lines when nothing was looked up', () => {
    expect(toViewModel(analyze(input())).info.some((l) => /URLhaus|Domain/.test(l))).toBe(false);
  });
});

describe('card safety for lookup values (AC-17, AC-18)', () => {
  it('escapes and defangs domains and response-derived text', () => {
    const msg = withLookups([{ domain: 'example.net', age: { status: 'ok', registered: daysAgo(1) }, urlhaus: { status: 'listed', firstSeen: null } }]);
    const text = cardText(msg);
    expect(text).toContain('example[.]net (registered 2026-12-08)');
    expect(text).not.toMatch(/example\.net/);
    const hostile = withLookups([{ domain: '<a href=x>example.net', age: unavailable, urlhaus: unavailable }]);
    expect(cardText(hostile)).not.toContain('<a href');
  });

  it('labels the sources', () => {
    const vm = toViewModel(analyze(withLookups([{ domain: 'example.net', age: { status: 'ok', registered: daysAgo(1) }, urlhaus: { status: 'listed', firstSeen: null } }])));
    expect(vm.reasons.map((r) => r.label)).toEqual(['+35 · URLhaus (abuse.ch) · strong', '+20 · RDAP (domain registry) · weak']);
  });

  it('a failed lookup logs the stage and error class only', () => {
    const lines: string[] = [];
    guard(
      (stage) => {
        stage.current = 'lookup';
        throw new TypeError('Auth-Key SECRET-KEY rejected for example.net');
      },
      () => null,
      (l) => lines.push(l),
    );
    expect(lines).toEqual(['{"stage":"lookup","error":"TypeError"}']);
  });
});

describe('with spec 3 lists (D-49, AC-21)', () => {
  it('a trusted, DMARC-verified sender still gets domain age and URLhaus findings; content checks are skipped', () => {
    const msg = withLookups(
      [{ domain: 'example.net', age: { status: 'ok', registered: daysAgo(2) }, urlhaus: { status: 'listed', firstSeen: null } }],
      {},
      { headerBlock: GMAIL_PASS('example.net'), html: '<a href="http://203.0.113.5/x">here</a>' },
    );
    const result = analyze({ ...msg, user: { ...EMPTY_USER_DATA, allowlist: ['example.net'], now: Date.parse(CHECKED_AT) } });
    expect(result.info.map((i) => i.rule)).toContain('user.allowed');
    expect(result.findings.map((f) => f.rule).sort()).toEqual(['domainAge.new', 'reputation.urlhaus']);
    expect(result.score).toBe(55);
  });
});
