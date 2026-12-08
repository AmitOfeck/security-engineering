// Signal 2, sender impersonation (D-1, D-5, D-8, D-21, D-22).
import type { Context, SignalOutput } from '../context';
import { BRANDS, type Brand } from '../data/brands';
import { registrableDomain } from '../domain';
import { imitates, skeleton } from '../lookalike';
import type { Finding } from '../types';

/** D-5: a brand is verified when Gmail says DMARC passed for one of its official domains. */
function verifiedAs(ctx: Context, brand: Brand): boolean {
  const auth = ctx.gmailAuth;
  if (auth?.dmarc !== 'pass' || !auth.headerFrom) return false;
  const domain = registrableDomain(auth.headerFrom);
  return domain !== null && brand.official.includes(domain);
}

/** Whole-word keyword match on the display name, after folding confusable letters. */
function namesBrand(displayName: string, brand: Brand): boolean {
  const words = ` ${skeleton(displayName).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  return brand.keywords.some((k) => words.includes(` ${k} `));
}

export function impersonationSignal(ctx: Context): SignalOutput {
  const findings: Finding[] = [];
  const host = ctx.fromHost;
  const from = ctx.from;
  if (!from || !host || host.isIp) return { findings, info: [] };
  const domain = host.domain ?? host.host;
  const evidenceDomain = { kind: 'domain' as const, value: host.host };

  // Lookalike of a brand, or of the user's own organization domain.
  const targets = BRANDS.map((b) => ({ labels: b.lookalikeLabels, official: b.official }));
  if (ctx.ownDomain) {
    const own = registrableDomain(ctx.ownDomain);
    const ownLabel = own ? own.slice(0, own.indexOf('.')) : '';
    if (own && ownLabel) targets.push({ labels: [ownLabel], official: [own] });
  }
  const lookalike = targets.some((t) => !t.official.includes(domain) && t.labels.some((l) => imitates(host.label, l)));
  if (lookalike) {
    findings.push({ category: 'impersonation', rule: 'impersonation.lookalike', points: 40, evidence: [evidenceDomain], source: 'builtin' });
  }

  // A brand in the display name, from an address that is not verified as that brand.
  for (const brand of BRANDS) {
    if (!namesBrand(from.name, brand)) continue;
    if (brand.official.includes(domain) && verifiedAs(ctx, brand)) continue;
    findings.push({
      category: 'impersonation',
      rule: 'impersonation.displayName',
      points: 35,
      evidence: [{ kind: 'name', value: from.name }, evidenceDomain],
      source: 'builtin',
    });
    break;
  }

  if (host.isPunycode) {
    findings.push({ category: 'impersonation', rule: 'impersonation.punycode', points: 15, evidence: [evidenceDomain], source: 'builtin' });
  }
  return { findings, info: [] };
}
