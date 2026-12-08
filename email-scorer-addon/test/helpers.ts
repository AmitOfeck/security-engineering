import type { Category, Finding, RuleId } from '../src/core/types';

export function finding(category: Category, points: number, rule: RuleId = 'links.ipHost', value = 'x'): Finding {
  return { category, rule, points, evidence: [{ kind: 'text', value }], source: 'builtin' };
}
