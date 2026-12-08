import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { loadEml } from './eml';
import { input } from './input';

describe('whole messages', () => {
  it('scores the clean newsletter at 0 with no strong indicators', async () => {
    const result = analyze(await loadEml('clean-newsletter.eml'));
    expect(result.score).toBe(0);
    expect(result.verdict).toBe('none');
    expect(result.findings).toEqual([]);
  });

  it('scores the lookalike phishing mail as likely malicious', async () => {
    const result = analyze(await loadEml('lookalike-paypa1.eml'));
    expect(result.verdict).toBe('malicious');
    expect(result.findings.map((f) => f.rule)).toEqual(
      expect.arrayContaining(['impersonation.lookalike', 'links.ipHost', 'links.textMismatch', 'replyTo.freemail', 'text.sensitiveRequest', 'text.urgency']),
    );
  });

  it('two strong findings from auth and impersonation override the sum (AC-32)', async () => {
    const result = analyze(await loadEml('spoof-dmarc-none.eml'));
    expect(result.score).toBe(60);
    expect(result.verdict).toBe('malicious');
    expect(result.override).toBe('twoStrong');
  });

  it('notes a partly checked body', () => {
    expect(analyze(input({ htmlTruncated: true, html: '<p>x</p>' })).info.map((i) => i.rule)).toContain('body.partial');
  });
});
