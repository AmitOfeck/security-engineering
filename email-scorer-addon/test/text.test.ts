import { describe, expect, it } from 'vitest';
import { buildContext } from '../src/core/context';
import { textSignal } from '../src/core/signals/text';
import { loadEml } from './eml';
import { input, rules } from './input';

describe('text rules', () => {
  it('finds requests and urgency with the sentence as evidence, also when split by zero-width characters (AC-28, AC-29)', async () => {
    const out = textSignal(buildContext(await loadEml('text-request-urgency.eml')));
    expect(out.findings.map((f) => [f.rule, f.points, f.evidence[0]?.value])).toEqual([
      ['text.sensitiveRequest', 10, 'please confirm your password here to keep access.'],
      ['text.urgency', 5, 'your mailbox will be suspended within 24 hours.'],
    ]);
  });

  it('does not treat a password-change notice as a request (AC-29)', async () => {
    expect(rules(textSignal, await loadEml('clean-newsletter.eml'))).toEqual([]);
    expect(rules(textSignal, input({ plain: 'Your password was changed. If this was not you, reset your password.' }))).toEqual([]);
  });

  it('ignores hidden text', () => {
    expect(rules(textSignal, input({ html: '<p>Hello</p><span style="display:none">verify your password immediately</span>' }))).toEqual([]);
  });
});
