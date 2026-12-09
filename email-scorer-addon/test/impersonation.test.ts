import { describe, expect, it } from 'vitest';
import { buildContext } from '../src/core/context';
import { editDistance, imitates, skeleton } from '../src/core/lookalike';
import { impersonationSignal } from '../src/core/signals/impersonation';
import { replyToSignal } from '../src/core/signals/replyTo';
import { loadEml } from './eml';
import { GMAIL_PASS, input, points, rules } from './input';

describe('lookalike helpers', () => {
  it('folds confusables and letter pairs', () => {
    expect(skeleton('p\u0430yp\u0430l')).toBe('paypal');
    expect(skeleton('paypa1')).toBe('paypal');
    expect(skeleton('rnicrosoft')).toBe('microsoft');
    expect(editDistance('paypla', 'paypal')).toBe(1);
  });

  it('matches typos, tokens and skeletons but not unrelated words', () => {
    expect(imitates('paypall', 'paypal')).toBe(true);
    expect(imitates('secure-paypal-login', 'paypal')).toBe(true);
    expect(imitates('applebees', 'apple')).toBe(false);
    expect(imitates('mail', 'gmail')).toBe(false);
    expect(imitates('email', 'gmail')).toBe(false);
    expect(imitates('dhi', 'dhl')).toBe(false);
  });
});

describe('impersonation', () => {
  it('flags digit, Cyrillic (punycode) and brand-plus-word lookalikes (AC-9)', () => {
    for (const from of ['a@paypa1.com', 'a@p\u0430ypal.com', 'a@xn--pypal-4ve.com', 'a@paypal-secure.com']) {
      expect(rules(impersonationSignal, input({ from }))).toContain('impersonation.lookalike');
    }
    expect(Math.max(...points(impersonationSignal, input({ from: 'a@paypa1.com' })))).toBe(40);
  });

  it('sees a brand name split by combining marks, as in phishing_pot sample 10706 (D-61)', () => {
    // U+073F (a Syriac mark) after every letter renders as "Amazon.com" but used to defeat the keyword match.
    const name = 'A\u073Fm\u073Fa\u073Fz\u073Fo\u073Fn\u073F.c\u073Fo\u073Fm';
    expect(skeleton(name)).toBe('amazon.com');
    expect(rules(impersonationSignal, input({ from: `"${name}" <csamz-1@example.net>` }))).toEqual(['impersonation.displayName']);
    // Lowercasing a capital I with a dot adds a combining dot; it must go too (code review).
    expect(skeleton('\u0130nstagram')).toBe('instagram');
    // Precomposed accents are letters after NFKC, so ordinary names are unchanged.
    expect(skeleton('Ren\u00e9e')).toBe('ren\u00e9e');
  });

  it('flags a brand display name on an unrelated address (AC-10)', () => {
    const out = impersonationSignal(buildContext(input({ from: '"PayPal Support" <a@example.com>' })));
    expect(out.findings).toMatchObject([{ rule: 'impersonation.displayName', points: 35 }]);
    expect(rules(impersonationSignal, input({ from: '"P\u0430yP\u0430l" <a@example.com>' }))).toEqual(['impersonation.displayName']);
    expect(rules(impersonationSignal, input({ from: '"service@paypal.com" <a@example.com>' }))).toEqual(['impersonation.displayName']);
  });

  it('does not flag the real brand when Gmail says DMARC passed for its domain (AC-11, D-5)', async () => {
    expect(rules(impersonationSignal, await loadEml('paypal-real.eml'))).toEqual([]);
  });

  it('does flag a brand name on the brand domain when DMARC did not pass (D-5)', async () => {
    expect(rules(impersonationSignal, await loadEml('spoof-dmarc-none.eml'))).toEqual(['impersonation.displayName']);
  });

  it('gives 15 for a punycode sender that is not a lookalike (AC-12)', () => {
    const out = impersonationSignal(buildContext(input({ from: 'a@xn--mnchen-3ya.de' })));
    expect(out.findings.map((f) => [f.rule, f.points])).toEqual([['impersonation.punycode', 15]]);
  });

  it('leaves unrelated domains and brand subdomains alone (AC-13)', () => {
    for (const from of ['"Applebees" <a@applebees.com>', 'a@example.com', 'a@mail.com', 'a@email.paypal.com', 'a@accounts.google.com']) {
      expect(rules(impersonationSignal, input({ from, headerBlock: GMAIL_PASS('paypal.com') }))).toEqual([]);
    }
  });

  it('flags a lookalike of the user\u2019s own domain from Delivered-To, but skips free mail (AC-14)', () => {
    const own = 'Delivered-To: ceo@acmecorp.com\r\n';
    expect(rules(impersonationSignal, input({ headerBlock: own, from: 'cfo@acmecorp-pay.com' }))).toEqual(['impersonation.lookalike']);
    expect(rules(impersonationSignal, input({ headerBlock: own, from: 'cfo@acmecorp.com' }))).toEqual([]);
    expect(buildContext(input({ headerBlock: 'Delivered-To: me@gmail.com' })).ownDomain).toBeNull();
    // Same name under another suffix is a classic company lookalike (acmecorp.co for acmecorp.com).
    expect(rules(impersonationSignal, input({ headerBlock: own, from: 'cfo@acmecorp.co' }))).toEqual(['impersonation.lookalike']);
  });
});

describe('Reply-To', () => {
  it('flags a lookalike of the From domain with 30 (AC-15)', async () => {
    expect(points(replyToSignal, await loadEml('replyto-lookalike.eml'))).toEqual([30]);
  });

  it('flags free mail from a company with 15 (AC-16)', () => {
    expect(points(replyToSignal, input({ from: 'a@acme.example', replyTo: 'acme.billing@gmail.com' }))).toEqual([15]);
    expect(points(replyToSignal, input({ from: 'a@gmail.com', replyTo: 'b@yahoo.com' }))).toEqual([]);
  });

  it('ignores related domains and notes unrelated companies without points (AC-17)', () => {
    expect(replyToSignal(buildContext(input({ from: 'a@example.com', replyTo: 'b@help.example.com' })))).toEqual({ findings: [], info: [] });
    expect(replyToSignal(buildContext(input({ from: 'a@facebookmail.com', replyTo: 'b@facebook.com' }))).findings).toEqual([]);
    const other = replyToSignal(buildContext(input({ from: 'a@example.com', replyTo: 'support@helpdesk.test' })));
    expect(other.findings).toEqual([]);
    expect(other.info).toEqual([{ rule: 'replyTo.otherDomain', evidence: [{ kind: 'domain', value: 'helpdesk.test' }], source: 'builtin' }]);
  });
});
