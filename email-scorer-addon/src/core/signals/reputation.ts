// Category 9, URLhaus reputation (D-13, D-47, D-48). Reads the results fetched before analysis.
// A listing is strong (the one declared exception for an external source). "Not listed" adds
// nothing and is never shown, because URLhaus covers malware delivery, not most phishing.
import type { Context, SignalOutput } from '../context';
import type { Evidence, Info } from '../types';

export function reputationSignal(ctx: Context): SignalOutput {
  const lookups = ctx.input.lookups;
  if (!lookups) return { findings: [], info: [] };
  const info: Info[] = [];
  const sent = lookups.domains.map((d): Evidence => ({ kind: 'domain', value: d.domain }));
  if (sent.length > 0) info.push({ rule: 'lookup.sent', evidence: sent, source: 'builtin' });
  if (lookups.skipped > 0) {
    info.push({ rule: 'lookup.skipped', evidence: [{ kind: 'name', value: String(lookups.skipped) }], source: 'builtin' });
  }
  if (!lookups.urlhausConfigured) {
    info.push({ rule: 'lookup.urlhausNotConfigured', evidence: [], source: 'urlhaus' });
    return { findings: [], info };
  }

  const listed: Evidence[] = [];
  const unavailable: Evidence[] = [];
  for (const { domain, urlhaus } of lookups.domains) {
    if (urlhaus?.status === 'listed') {
      const since = urlhaus.firstSeen ? ` (listed since ${urlhaus.firstSeen})` : '';
      listed.push({ kind: 'text', value: `${domain}${since}` });
    } else if (urlhaus?.status === 'unavailable') {
      unavailable.push({ kind: 'domain', value: domain });
    }
  }
  if (unavailable.length > 0) info.push({ rule: 'lookup.urlhausUnavailable', evidence: unavailable, source: 'urlhaus' });
  const findings =
    listed.length > 0
      ? [{ category: 'reputation' as const, rule: 'reputation.urlhaus' as const, points: 35, evidence: listed, source: 'urlhaus' as const }]
      : [];
  return { findings, info };
}
