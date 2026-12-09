// AC-1 to AC-6, AC-16, AC-18: how the lists change one analysis (D-36, D-37, D-39, D-40).
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import type { MessageInput, Result } from '../src/core/types';
import { EMPTY_USER_DATA, type UserData } from '../src/core/user/stored';
import { toViewModel } from '../src/core/view/viewModel';
import { loadEml } from './eml';
import { GMAIL_PASS, input } from './input';

const NOW = 1_765_000_000_000;
const withUser = (msg: MessageInput, user: Partial<UserData>): MessageInput => ({ ...msg, user: { ...EMPTY_USER_DATA, ...user, now: NOW } });
const infoRules = (r: Result) => r.info.map((i) => i.rule);
const categories = (r: Result) => r.findings.map((f) => f.category);

describe('blocklist (D-37)', () => {
  it('forces Likely malicious with "You blocked this sender", even with no other finding (AC-1)', () => {
    const clean = input({ from: 'News <news@example.com>', headerBlock: GMAIL_PASS('example.com') });
    expect(analyze(clean).verdict).toBe('none');
    for (const entry of ['example.com', 'news@example.com']) {
      const result = analyze(withUser(clean, { blocklist: [entry] }));
      expect(result.verdict).toBe('malicious');
      expect(result.score).toBe(70);
      expect(result.findings[0]).toMatchObject({ rule: 'user.blocked', points: 70, strong: true, source: 'user' });
      const vm = toViewModel(result);
      expect(vm.reasons[0]?.text).toContain('You blocked this sender.');
      expect(vm.reasons[0]?.label).toBe('+70 · Your blocklist · strong');
    }
  });

  it('blocks whatever the DMARC result, and wins over the allowlist (AC-2)', async () => {
    const spoof = await loadEml('spoof-dmarc-none.eml');
    expect(analyze(withUser(spoof, { blocklist: ['paypal.com'] })).verdict).toBe('malicious');
    const clean = input({ from: 'news@example.com', headerBlock: GMAIL_PASS('example.com') });
    const both = analyze(withUser(clean, { blocklist: ['example.com'], allowlist: ['news@example.com'] }));
    expect(both.verdict).toBe('malicious');
    expect(infoRules(both)).not.toContain('user.allowed');
  });

  it('only adds: other findings still count, capped at 100', async () => {
    const msg = await loadEml('deceptive-links.eml');
    const plain = analyze(msg);
    const blocked = analyze(withUser(msg, { blocklist: ['example.org'] }));
    expect(blocked.score).toBe(Math.min(100, plain.score + 70));
  });
});

describe('allowlist (D-36)', () => {
  it('skips the link and wording checks when Gmail says DMARC passed, and says so (AC-3, D-50)', async () => {
    const msg = await loadEml('deceptive-links.eml'); // From news@example.org, dmarc=pass, deceptive links
    expect(categories(analyze(msg))).toContain('links');
    const result = analyze(withUser(msg, { allowlist: ['example.org'] }));
    expect(categories(result).filter((c) => ['links', 'text'].includes(c))).toEqual([]);
    expect(infoRules(result)).toContain('user.allowed');
    const line = toViewModel(result).info.join(' ');
    expect(line).toContain('the link and wording checks were skipped');
    expect(line).toContain('Sender, attachment and hidden-text checks still ran');
  });

  it('keeps the sender checks: a trusted lookalike is still impersonation', async () => {
    const msg = await loadEml('lookalike-paypa1.eml');
    const domain = msg.from.slice(msg.from.lastIndexOf('@') + 1).replace('>', '');
    const result = analyze(withUser(msg, { allowlist: [domain] }));
    expect(categories(result)).toContain('impersonation');
  });

  it('scores normally and says why when DMARC fails, is none, or is missing (AC-4)', async () => {
    const spoof = await loadEml('spoof-dmarc-none.eml'); // dmarc=fail for paypal.com
    const plain = analyze(spoof);
    const trusted = analyze(withUser(spoof, { allowlist: ['paypal.com'] }));
    expect(trusted.score).toBe(plain.score);
    expect(trusted.verdict).toBe(plain.verdict);
    const line = toViewModel(trusted).info.find((l) => l.includes('trusted list'));
    expect(line).toContain('DMARC result: fail');

    const noHeader = input({ from: 'news@example.com', html: '<a href="http://203.0.113.5/">x</a>' });
    const r2 = analyze(withUser(noHeader, { allowlist: ['example.com'] }));
    expect(categories(r2)).toContain('links');
    expect(toViewModel(r2).info.join(' ')).toContain('Gmail added no authentication result');

    const dmarcNone = input({
      from: 'news@example.com',
      headerBlock: 'Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=example.com; dmarc=none header.from=example.com',
      html: '<a href="http://203.0.113.5/">x</a>',
    });
    const r3 = analyze(withUser(dmarcNone, { allowlist: ['example.com'] }));
    expect(categories(r3)).toContain('links');
    expect(toViewModel(r3).info.join(' ')).toContain('DMARC result: none');
  });

  it('does not apply when DMARC passed for a different domain (AC-6)', () => {
    const msg = input({ from: 'news@example.com', headerBlock: GMAIL_PASS('attacker.example'), html: '<a href="http://203.0.113.5/">x</a>' });
    const result = analyze(withUser(msg, { allowlist: ['example.com'] }));
    expect(categories(result)).toContain('links');
    expect(toViewModel(result).info.join(' ')).toContain('DMARC passed for a different domain');
  });

  it('does not treat a lookalike of a trusted domain as trusted (AC-5)', () => {
    const msg = input({ from: 'news@examp1e.com', headerBlock: GMAIL_PASS('examp1e.com'), html: '<a href="http://203.0.113.5/">x</a>' });
    const result = analyze(withUser(msg, { allowlist: ['example.com'] }));
    expect(categories(result)).toContain('links');
    expect(infoRules(result).filter((r) => r.startsWith('user.allow'))).toEqual([]);
  });
});

describe('allowlist keeps the payload checks of a hijacked trusted account (D-50)', () => {
  const trusted = (overrides: Partial<MessageInput>): MessageInput =>
    withUser(input({ from: 'billing@example.com', headerBlock: GMAIL_PASS('example.com'), ...overrides }), { allowlist: ['example.com'] });
  const ruleIds = (r: Result) => r.findings.map((f) => f.rule);

  it('keeps an HTML attachment finding from a trusted sender with DMARC pass', () => {
    const result = analyze(trusted({ attachments: [{ name: 'invoice.html', contentType: 'text/html' }] }));
    expect(infoRules(result)).toContain('user.allowed');
    expect(ruleIds(result)).toContain('attachments.htmlOrSvg');
    expect(result.score).toBeGreaterThanOrEqual(30);
  });

  it('keeps a right-to-left override in an attachment name (D-24)', () => {
    const result = analyze(trusted({ attachments: [{ name: 'invoice\u202elmth.pdf', contentType: 'application/pdf' }] }));
    expect(infoRules(result)).toContain('user.allowed');
    expect(result.findings.find((f) => f.rule === 'attachments.disguisedName')).toMatchObject({ points: 35, strong: true });
  });

  it('keeps double extensions and macro files', () => {
    const result = analyze(
      trusted({
        attachments: [
          { name: 'statement.pdf.exe', contentType: 'application/octet-stream' },
          { name: 'budget.xlsm', contentType: 'application/vnd.ms-excel.sheet.macroEnabled.12' },
        ],
      }),
    );
    expect(ruleIds(result)).toEqual(expect.arrayContaining(['attachments.disguisedName', 'attachments.macroOrDiskImage']));
  });

  it('keeps hidden instructions to a scanner (D-25)', async () => {
    const msg = await loadEml('hidden-scanner.eml'); // From team@example.net, dmarc=pass
    const result = analyze(withUser(msg, { allowlist: ['example.net'] }));
    expect(infoRules(result)).toContain('user.allowed');
    expect(result.findings.find((f) => f.rule === 'hidden.addressesScanner')).toMatchObject({ points: 30, strong: true });
  });

  it('keeps a hidden text block and zero-width word splits (D-25)', () => {
    const block = analyze(trusted({ html: '<p>Hi</p><div style="display:none">' + 'lorem ipsum dolor sit amet '.repeat(3) + '</div>' }));
    expect(infoRules(block)).toContain('user.allowed');
    expect(ruleIds(block)).toContain('hidden.block');
    const zw = analyze(trusted({ html: '<p>Hello team, see the notes from today.</p><p>ac\u200bco\u200bu\u200bnt</p>' }));
    expect(ruleIds(zw)).toContain('hidden.zeroWidthWords');
  });

  it('still drops the link and wording findings in the same mail', () => {
    const body: Partial<MessageInput> = {
      html: '<p><a href="http://203.0.113.5/a">Click here</a></p><p>Please verify your password immediately.</p>',
      attachments: [{ name: 'invoice.html', contentType: 'text/html' }],
    };
    const plain = analyze(input({ from: 'billing@example.com', headerBlock: GMAIL_PASS('example.com'), ...body }));
    const msg = trusted(body);
    expect(categories(plain)).toEqual(expect.arrayContaining(['links', 'text', 'attachments']));
    const result = analyze(msg);
    expect(categories(result)).not.toContain('links');
    expect(categories(result)).not.toContain('text');
    expect(categories(result)).toContain('attachments');
  });

  it('scores a spoofed allowlisted sender fully, attachments included', async () => {
    const spoof = await loadEml('spoof-dmarc-none.eml'); // dmarc=fail for paypal.com
    const withFile: MessageInput = { ...spoof, attachments: [{ name: 'invoice.html', contentType: 'text/html' }] };
    const plain = analyze(withFile);
    const trustedSpoof = analyze(withUser(withFile, { allowlist: ['paypal.com'] }));
    expect(infoRules(trustedSpoof)).toContain('user.allowNotApplied');
    expect(trustedSpoof.score).toBe(plain.score);
    expect(trustedSpoof.findings.map((f) => f.rule)).toEqual(plain.findings.map((f) => f.rule));
  });
});

describe('history note and storage failure', () => {
  it('adds the "not seen before" note as information, with 0 points (AC-16)', () => {
    const msg = input({ from: 'news@new.example' });
    const result = analyze(withUser(msg, { history: [{ t: NOW - 3_600_000, d: 'old.example', s: 0, v: 'none' }] }));
    expect(infoRules(result)).toContain('user.newDomain');
    expect(result.score).toBe(0);
  });

  it('still analyzes when storage was unreadable, and says so (AC-18)', () => {
    const msg = input({ from: 'news@example.com', html: '<a href="http://203.0.113.5/">x</a>' });
    const result = analyze(withUser(msg, { unavailable: true }));
    expect(result.score).toBe(analyze(msg).score);
    expect(toViewModel(result).info).toContain('Your lists or scan history could not be read, so they were not applied.');
  });
});

describe('history entry for a scan (D-39, AC-13)', () => {
  it('holds exactly time, registrable domain, score and verdict', async () => {
    const { scanFor } = await import('../src/core/user/apply');
    const result = analyze(input({ from: '"Shop" <news@mail.shop.example.com>', subject: 'Your invoice' }));
    expect(scanFor('"Shop" <news@mail.shop.example.com>', result, NOW)).toEqual({ t: NOW, d: 'example.com', s: result.score, v: result.verdict });
    expect(scanFor('not an address', result, NOW).d).toBe('');
  });
});
