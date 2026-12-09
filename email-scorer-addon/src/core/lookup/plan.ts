// Which domains leave Google for a lookup (D-43). Only registrable domain names, at most
// MAX_LOOKUPS per email, and none that cannot carry signal.
import { buildContext } from '../context';
import { brandsOwning } from '../data/brands';
import { FREEMAIL } from '../data/freemail';
import { isTrackerHost } from '../data/trackers';
import { hostInfo, onPrivateSuffix } from '../domain';
import { unwrapGoogleRedirect } from '../signals/links';
import type { MessageInput } from '../types';
import { rdapBase } from './rdapServers';

export const MAX_LOOKUPS = 8;

/**
 * Large shared platforms: decades old, and URLhaus lists single malicious files on them, so a
 * lookup would only leak which services the user gets mail from (D-43, TH-20).
 */
export const SHARED_PLATFORMS: ReadonlySet<string> = new Set([
  'google.com', 'googleusercontent.com', 'github.com', 'githubusercontent.com', 'microsoft.com',
  'live.com', 'office.com', 'sharepoint.com', 'dropbox.com', 'apple.com', 'amazonaws.com',
  'cloudfront.net', 'discord.com', 'discordapp.com',
]);

/** ASCII registrable domain, safe to put in a URL path or form field as it is. */
const SAFE_DOMAIN = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;

/** `rdapBase` is null when RDAP is not asked: a private suffix, or a TLD outside the map. */
export type PlannedDomain = { domain: string; rdapBase: string | null; privateSuffix: boolean };
export type LookupPlan = { domains: PlannedDomain[]; skipped: number };

export function planLookups(input: MessageInput): LookupPlan {
  const ctx = buildContext(input);
  const candidates: string[] = [];
  const consider = (host: string): void => {
    if (isTrackerHost(host)) return;
    const info = hostInfo(host);
    const domain = info?.domain;
    if (!info || info.isIp || !domain || !SAFE_DOMAIN.test(domain)) return;
    if (domain === ctx.ownDomain || FREEMAIL.has(domain) || SHARED_PLATFORMS.has(domain)) return;
    if (brandsOwning(domain).length > 0 || candidates.includes(domain)) return;
    candidates.push(domain);
  };

  if (ctx.fromHost) consider(ctx.fromHost.host);
  for (const link of ctx.html?.links ?? []) {
    const href = unwrapGoogleRedirect(link.href);
    if (!/^https?:\/\//i.test(href)) continue;
    const host = hostInfo(href)?.host;
    if (host) consider(host);
  }

  const domains = candidates.slice(0, MAX_LOOKUPS).map((domain) => {
    const privateSuffix = onPrivateSuffix(domain);
    return { domain, privateSuffix, rdapBase: privateSuffix ? null : rdapBase(domain) };
  });
  return { domains, skipped: candidates.length - domains.length };
}
