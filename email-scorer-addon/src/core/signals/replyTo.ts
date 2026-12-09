// Signal 3, Reply-To mismatch (D-1, D-8, D-31).
import type { Context, SignalOutput } from '../context';
import { brandsOwning } from '../data/brands';
import { FREEMAIL } from '../data/freemail';
import { hostInfo } from '../domain';
import { imitates } from '../lookalike';
import { parseAddressList } from '../parse/address';
import type { Finding, Info } from '../types';

export function replyToSignal(ctx: Context): SignalOutput {
  const findings: Finding[] = [];
  const info: Info[] = [];
  const fromHost = ctx.fromHost;
  if (!fromHost || !ctx.input.replyTo) return { findings, info };
  const fromDomain = fromHost.domain ?? fromHost.host;
  const fromBrands = brandsOwning(fromDomain);

  const seen = new Set<string>();
  for (const address of parseAddressList(ctx.input.replyTo)) {
    const host = hostInfo(address.domain);
    if (!host) continue;
    const domain = host.domain ?? host.host;
    if (domain === fromDomain || seen.has(domain)) continue;
    seen.add(domain);
    // Related: both domains belong to the same brand (e.g. facebookmail.com and facebook.com).
    if (fromBrands.some((b) => b.official.includes(domain))) continue;

    const evidence = [{ kind: 'domain' as const, value: host.host }];
    if (imitates(host.label, fromHost.label)) {
      findings.push({ category: 'replyTo', rule: 'replyTo.lookalike', points: 30, evidence, source: 'builtin' });
    } else if (FREEMAIL.has(domain) && !FREEMAIL.has(fromDomain)) {
      findings.push({ category: 'replyTo', rule: 'replyTo.freemail', points: 15, evidence, source: 'builtin' });
    } else {
      info.push({ rule: 'replyTo.otherDomain', evidence, source: 'builtin' });
    }
  }
  return { findings, info };
}
