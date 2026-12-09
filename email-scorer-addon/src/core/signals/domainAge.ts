// Category 7, domain age (D-9, D-12, D-48). Reads the RDAP results fetched before analysis; never
// fetches anything itself. Always weak: domain age is in NEVER_STRONG.
import type { Context, SignalOutput } from '../context';
import type { Evidence, Info } from '../types';

export const NEW_DOMAIN_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export function domainAgeSignal(ctx: Context): SignalOutput {
  const lookups = ctx.input.lookups;
  if (!lookups) return { findings: [], info: [] };
  const now = Date.parse(lookups.checkedAt);
  const fresh: Evidence[] = [];
  const unavailable: Evidence[] = [];
  for (const { domain, age } of lookups.domains) {
    // null: not asked, because the domain is on a private suffix such as github.io (D-43).
    if (age === null || age.status === 'unavailable') {
      unavailable.push({ kind: 'domain', value: domain });
      continue;
    }
    // Strictly less than 30 days: a domain exactly 30 days old is not new (D-48).
    if (now - Date.parse(age.registered) < NEW_DOMAIN_DAYS * DAY) {
      fresh.push({ kind: 'text', value: `${domain} (registered ${age.registered.slice(0, 10)})` });
    }
  }

  const info: Info[] = [];
  if (unavailable.length > 0) info.push({ rule: 'lookup.ageUnavailable', evidence: unavailable, source: 'rdap' });
  const findings =
    fresh.length > 0 ? [{ category: 'domainAge' as const, rule: 'domainAge.new' as const, points: 20, evidence: fresh, source: 'rdap' as const }] : [];
  return { findings, info };
}
