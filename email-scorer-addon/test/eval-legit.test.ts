// Regression tests for the spec 4 eval false positives (spec 5, D-59).
// Every legitimate eval email must stay "No strong indicators" with the AI off.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { emlToInput } from './eml';

const DIR = new URL('../eval/emails/', import.meta.url);
const legit = readdirSync(DIR).filter((f) => /^L\d.*\.eml$/.test(f));
const load = (file: string) => readFileSync(new URL(file, DIR), 'utf8');

describe('legitimate eval emails (AI off)', () => {
  it('has all eight legitimate emails', () => {
    expect(legit).toHaveLength(8);
  });

  it.each(legit)('%s is "No strong indicators" with no strong finding', async (file) => {
    const result = analyze(await emlToInput(load(file)));
    expect(result.verdict).toBe('none');
    expect(result.score).toBeLessThan(30);
    expect(result.findings.filter((f) => f.strong)).toEqual([]);
  });

  it('the old fixtures were the cause: a reader at example.org makes every *.example.com sender an own-domain lookalike', async () => {
    // Before D-59 the eval mails were delivered to reader@example.org. The own-domain check (D-21, D-22)
    // then saw "example" in news.example.com as a copy of the reader's own company name. The rule is kept:
    // in real mail a different company with your company's name on another TLD is the BEC pattern it targets.
    const raw = load('L1-newsletter.eml').replace(/reader@northwind\.test/g, 'reader@example.org');
    const result = analyze(await emlToInput(raw));
    expect(result.findings.map((f) => f.rule)).toEqual(['impersonation.lookalike']);
    expect(result.verdict).toBe('suspicious');
  });
});
