import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { guard } from '../src/core/guard';
import type { MessageInput } from '../src/core/types';

const input: MessageInput = {
  headerBlock: 'From: a@b.test',
  from: 'a@b.test',
  replyTo: '',
  subject: 'Secret subject',
  html: '',
  htmlTruncated: false,
  plain: 'secret body',
  attachments: [],
};

describe('top-level error handling (AC-39)', () => {
  it('returns the error card and logs only the stage and error class', () => {
    const lines: string[] = [];
    const out = guard<unknown>(
      (stage) => {
        stage.current = 'analyze';
        return analyze(input, [
          () => {
            throw new TypeError(`cannot read ${input.subject} ${input.plain}`);
          },
        ]);
      },
      () => 'ERROR_CARD',
      (line) => lines.push(line),
    );
    expect(out).toBe('ERROR_CARD');
    expect(lines).toEqual(['{"stage":"analyze","error":"TypeError"}']);
    expect(lines.join()).not.toContain('Secret');
  });

  it('passes the result through when nothing throws', () => {
    expect(guard(() => 42, () => 0, () => undefined)).toBe(42);
  });
});
