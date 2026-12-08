// Signal 4, deceptive links (D-1, D-8, D-23). Links are parsed from the HTML only, never fetched.
import type { Context, SignalOutput } from '../context';
import { isTrackerHost } from '../data/trackers';
import { hostInfo, type HostInfo } from '../domain';
import type { Finding, RuleId } from '../types';

/** One token: optional scheme, a host with a known public suffix, optional path. */
const URL_LIKE = /^(https?:\/\/)?[^\s/@]+\.[^\s/@.]+(\/\S*)?$/i;

export function urlLikeText(text: string): HostInfo | null {
  const trimmed = text.trim().replace(/[.,;:]+$/, '');
  if (!URL_LIKE.test(trimmed)) return null;
  const host = hostInfo(trimmed);
  return host && !host.isIp && host.knownSuffix && host.domain ? host : null;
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
    if (!/^https?:\/\//i.test(link.href)) continue;
    const target = hostInfo(link.href);
    if (!target) continue;

    if (target.isIp) add('links.ipHost', 25, target.host, [{ kind: 'url', value: link.href }]);
    if (target.isPunycode) add('links.punycodeHost', 15, target.host, [{ kind: 'domain', value: target.host }]);

    const shown = urlLikeText(link.text);
    const targetDomain = target.domain ?? target.host;
    if (!shown || shown.domain === targetDomain) continue;
    if (targetDomain === senderDomain || isTrackerHost(target.host)) continue;
    add('links.textMismatch', 25, `${shown.domain}>${targetDomain}`, [
      { kind: 'url', value: link.text },
      { kind: 'domain', value: target.host },
    ]);
  }
  return { findings, info: [] };
}
