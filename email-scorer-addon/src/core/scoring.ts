// The scoring engine (D-4, D-5, D-8, D-12, D-26, D-27, D-60): additive points, per-category caps,
// strong or weak findings, and three override rules. Points are never negative (D-5).
import type { Category, Finding, Info, Override, Result, ScoredFinding, Verdict } from './types';

type Mode = 'highest' | 'links' | 'sum';

export const CATEGORIES: Record<Category, { cap: number; mode: Mode }> = {
  auth: { cap: 40, mode: 'highest' },
  impersonation: { cap: 40, mode: 'highest' },
  replyTo: { cap: 30, mode: 'highest' },
  links: { cap: 30, mode: 'links' },
  attachments: { cap: 35, mode: 'highest' },
  text: { cap: 25, mode: 'sum' },
  hidden: { cap: 30, mode: 'highest' },
  // The user's blocklist (D-37): one 70-point strong finding.
  user: { cap: 70, mode: 'highest' },
  // Spec 2: domain age (D-12 category 7) and URLhaus reputation (D-13, D-47).
  domainAge: { cap: 20, mode: 'highest' },
  reputation: { cap: 35, mode: 'highest' },
};

/** A finding worth this much or more is strong (D-4)... */
export const STRONG_POINTS = 25;

/**
 * ...unless its category is listed here. Text cues (D-1 signal 6) and domain age (D-9) can be
 * manipulated or are estimates, so they never count as strong (D-12). AI findings (D-10) are in
 * category `text`, so this rule covers them too (D-54).
 * `reputation` (URLhaus) is deliberately absent: D-13 makes a listing strong, the one declared
 * exception to "external findings are never strong".
 */
export const NEVER_STRONG: ReadonlySet<Category> = new Set<Category>(['text', 'domainAge']);

/** Links add this much per extra distinct finding, up to the cap (D-8). */
export const LINK_EXTRA_POINTS = 5;

export const SUSPICIOUS_FROM = 30;
export const MALICIOUS_FROM = 70;

export function isStrong(finding: Finding): boolean {
  return finding.points >= STRONG_POINTS && !NEVER_STRONG.has(finding.category);
}

export function categoryTotal(category: Category, findings: Finding[]): number {
  if (findings.length === 0) return 0;
  const { cap, mode } = CATEGORIES[category];
  const points = findings.map((f) => f.points);
  const highest = Math.max(...points);
  let total: number;
  if (mode === 'sum') total = points.reduce((a, b) => a + b, 0);
  else if (mode === 'links') total = highest + LINK_EXTRA_POINTS * (findings.length - 1);
  else total = highest;
  return Math.min(cap, total);
}

function verdictFor(score: number): Verdict {
  if (score >= MALICIOUS_FROM) return 'malicious';
  if (score >= SUSPICIOUS_FROM) return 'suspicious';
  return 'none';
}

export function score(findings: Finding[], info: Info[]): Result {
  const scored: ScoredFinding[] = findings
    .filter((f) => f.points > 0)
    .map((f) => ({ ...f, strong: isStrong(f) }))
    .sort((a, b) => b.points - a.points);

  let sum = 0;
  for (const category of Object.keys(CATEGORIES) as Category[]) {
    sum += categoryTotal(category, scored.filter((f) => f.category === category));
  }
  const total = Math.min(100, sum);

  let verdict = verdictFor(total);
  let override: Override = null;
  const strongCategories = new Set(scored.filter((f) => f.strong).map((f) => f.category));
  if (strongCategories.size >= 2 && verdict !== 'malicious') {
    // Two strong findings from different categories (D-4).
    verdict = 'malicious';
    override = 'twoStrong';
  } else if (strongCategories.size === 1 && verdict === 'none') {
    // One strong finding is at least Suspicious, so "No strong indicators" never sits next to one (D-60).
    verdict = 'suspicious';
    override = 'oneStrong';
  } else if (strongCategories.size === 0 && verdict === 'malicious') {
    // Weak findings alone stop at Suspicious (D-4, D-27).
    verdict = 'suspicious';
    override = 'noStrong';
  }
  return { score: total, verdict, override, findings: scored, info };
}
