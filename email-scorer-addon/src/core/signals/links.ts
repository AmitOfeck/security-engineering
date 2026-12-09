// Signal 4, deceptive links (D-1, D-8, D-23). Links are parsed from the HTML only, never fetched.
import type { Context, SignalOutput } from '../context';
import { brandsOwning } from '../data/brands';
import { isTrackerHost } from '../data/trackers';
import { hostInfo, type HostInfo } from '../domain';
import type { Finding, RuleId } from '../types';

/** One token: optional scheme, a host with a known public suffix, optional path. */
const URL_LIKE = /^(https?:\/\/)?[^\s/@]+\.[^\s/@.]+(\/\S*)?$/i;

/**
 * Public suffixes that are also common file extensions. Text such as `invoice.zip` is a file
 * name unless it starts with a scheme or `www.` (D-34).
 */
const FILE_LIKE_SUFFIXES = new Set(['zip', 'mov', 'md', 'sh', 'py', 'rs', 'pl', 'ps', 'cs']);

export function urlLikeText(text: string): HostInfo | null {
  const trimmed = text.trim().replace(/[.,;:]+$/, '');
  if (!URL_LIKE.test(trimmed)) return null;
  const explicit = /^(https?:\/\/|www\.)/i.test(trimmed);
  const suffix = /\.([^./\s]+)(?:\/|$)/.exec(trimmed)?.[1]?.toLowerCase() ?? '';
  if (!explicit && FILE_LIKE_SUFFIXES.has(suffix)) return null;
  const host = hostInfo(trimmed);
  return host && !host.isIp && host.knownSuffix && host.domain ? host : null;
}

/**
 * Gmail rewrites links in message bodies to Google's redirector,
 * `https://www.google.com/url?q=<real target>&...`, and getBody() returns that form (D-32).
 * The real target is read from the query string as text; nothing is fetched. Only the exact
 * hosts google.com and www.google.com are unwrapped: any other host (google.evil.com) is the
 * real target itself.
 */
export function unwrapGoogleRedirect(href: string): string {
  let current = href;
  for (let i = 0; i < 3; i += 1) {
    const match = /^https?:\/\/(?:www\.)?google\.com\/url\?(?:[^#]*&)?(?:q|url)=([^&#]+)/i.exec(current);
    if (!match) break;
    try {
      current = decodeURIComponent((match[1] as string).replace(/\+/g, ' '));
    } catch {
      break;
    }
  }
  return current;
}

export function linksSignal(ctx: Context): SignalOutput {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const senderDomain = ctx.fromHost?.domain ?? null;
  const add = (rule: RuleId, points: number, key: string, evidence: Finding['evidence']): void => {
    if (seen.has(`${rule}|${key}`)) return;
    seen.add(`${rule}|${key}`);
    findings.push({ category: 'links', rule, points, evidence, source: 'builtin' });
  };

  for (const link of ctx.html?.links ?? []) {
    const href = unwrapGoogleRedirect(link.href);
    if (!/^https?:\/\//i.test(href)) continue;
    const target = hostInfo(href);
    if (!target) continue;

    if (target.isIp) add('links.ipHost', 25, target.host, [{ kind: 'url', value: href }]);
    if (target.isPunycode) add('links.punycodeHost', 15, target.host, [{ kind: 'domain', value: target.host }]);

    const shown = urlLikeText(link.text);
    const targetDomain = target.domain ?? target.host;
    if (!shown || shown.domain === targetDomain) continue;
    // The sender's own domain is excluded (its own tracking links), but not when the text shows a
    // listed brand's domain the target does not belong to: the attacker controls the From domain (D-33).
    const shownBrands = brandsOwning(shown.domain);
    const showsOtherBrand = shownBrands.length > 0 && !shownBrands.some((b) => b.official.includes(targetDomain));
    if ((targetDomain === senderDomain && !showsOtherBrand) || isTrackerHost(target.host)) continue;
    add('links.textMismatch', 25, `${shown.domain}>${targetDomain}`, [
      { kind: 'url', value: link.text },
      { kind: 'domain', value: target.host },
    ]);
  }
  return { findings, info: [] };
}
