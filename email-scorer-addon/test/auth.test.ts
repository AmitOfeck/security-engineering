import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { buildContext } from '../src/core/context';
import { authSignal } from '../src/core/signals/auth';
import { loadEml } from './eml';
import { input, points } from './input';

describe('sender authentication', () => {
  it('a pass gives 0 points and Gmail-labelled info (AC-3)', async () => {
    const out = authSignal(buildContext(await loadEml('clean-newsletter.eml')));
    expect(out.findings).toEqual([]);
    expect(out.info).toEqual([
      { rule: 'auth.verified', evidence: [{ kind: 'text', value: 'SPF pass, DKIM pass, DMARC pass (policy reject)' }], source: 'gmail' },
    ]);
  });

  it('ignores a forged header below Gmail\u2019s (AC-4)', async () => {
    const out = authSignal(buildContext(await loadEml('forged-auth-below.eml')));
    expect(out.findings.map((f) => [f.rule, f.points])).toEqual([['auth.dmarcFailEnforced', 40]]);
  });

  it('never searches below a topmost header from another server (AC-5)', async () => {
    const out = authSignal(buildContext(await loadEml('gateway-then-forged.eml')));
    expect(out.findings).toEqual([]);
    expect(out.info.map((i) => i.rule)).toEqual(['auth.unverified']);
  });

  it('no header gives 0 points and "could not verify sender" (AC-6)', async () => {
    const out = authSignal(buildContext(await loadEml('no-auth-header.eml')));
    expect(out.findings).toEqual([]);
    expect(out.info.map((i) => i.rule)).toEqual(['auth.unverified']);
  });

  it('DMARC fail under p=none with SPF and DKIM not passing gives 25, strong (AC-7)', async () => {
    const result = analyze(await loadEml('spoof-dmarc-none.eml'));
    const auth = result.findings.find((f) => f.category === 'auth');
    expect(auth).toMatchObject({ rule: 'auth.dmarcFailNone', points: 25, strong: true, source: 'gmail' });
  });

  it('SPF softfail alone gives 5, weak; ARC headers are never read (AC-8)', async () => {
    expect(points(authSignal, await loadEml('softfail.eml'))).toEqual([5]);
    const arcOnly = input({ headerBlock: 'ARC-Authentication-Results: i=1; mx.google.com; dmarc=fail (p=REJECT) header.from=x.test' });
    expect(authSignal(buildContext(arcOnly)).info.map((i) => i.rule)).toEqual(['auth.unverified']);
  });

  it('a DMARC fail with an unaligned SPF pass scores 0, as D-12 is written', () => {
    const msg = input({ headerBlock: 'Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=list.test; dkim=fail; dmarc=fail (p=NONE) header.from=x.test' });
    expect(points(authSignal, msg)).toEqual([]);
  });
});
