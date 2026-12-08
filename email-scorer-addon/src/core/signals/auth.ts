// Signal 1, sender authentication (D-1, D-2, D-8, D-12, D-20). Read from Gmail's header only.
import type { Context, SignalOutput } from '../context';
import type { Finding } from '../types';

export function authSignal(ctx: Context): SignalOutput {
  const auth = ctx.gmailAuth;
  if (!auth) return { findings: [], info: [{ rule: 'auth.unverified', evidence: [], source: 'gmail' }] };

  const dkim = auth.dkim.includes('pass') ? 'pass' : (auth.dkim[0] ?? 'none');
  const summary = `SPF ${auth.spf ?? 'none'}, DKIM ${dkim}, DMARC ${auth.dmarc ?? 'none'}${auth.policy ? ` (policy ${auth.policy})` : ''}`;
  const info = [{ rule: 'auth.verified' as const, evidence: [{ kind: 'text' as const, value: summary }], source: 'gmail' as const }];
  const evidence = [{ kind: 'domain' as const, value: auth.headerFrom ?? ctx.from?.domain ?? '' }].filter((e) => e.value);
  const finding = (rule: Finding['rule'], points: number): SignalOutput => ({
    findings: [{ category: 'auth', rule, points, evidence, source: 'gmail' }],
    info,
  });

  const dmarcFailed = auth.dmarc === 'fail';
  if (dmarcFailed && (auth.policy === 'reject' || auth.policy === 'quarantine')) return finding('auth.dmarcFailEnforced', 40);
  const noDmarc = auth.dmarc === null || auth.dmarc === 'none';
  if ((dmarcFailed || noDmarc) && auth.spf !== 'pass' && !auth.dkim.includes('pass')) return finding('auth.dmarcFailNone', 25);
  if (auth.spf === 'softfail') return finding('auth.spfSoftfail', 5);
  return { findings: [], info };
}
