import { describe, expect, it } from 'vitest';
import { buildContext } from '../src/core/context';
import { attachmentsSignal } from '../src/core/signals/attachments';
import type { MessageInput } from '../src/core/types';
import { loadEml } from './eml';
import { input, points } from './input';

describe('attachments', () => {
  it('flags double extensions, reversed names, SVG and macro files; not a PDF (AC-23, AC-24)', async () => {
    const out = attachmentsSignal(buildContext(await loadEml('attachments-risky.eml')));
    expect(out.findings.map((f) => [f.rule, f.points])).toEqual([
      ['attachments.disguisedName', 35],
      ['attachments.disguisedName', 35],
      ['attachments.htmlOrSvg', 30],
      ['attachments.macroOrDiskImage', 20],
    ]);
    expect(out.findings[1]?.evidence[0]?.value).toBe('invoice\u202elmth.pdf');
  });

  it('uses the declared type too, and ignores plain files', () => {
    const msg = (name: string, contentType: string): MessageInput => input({ attachments: [{ name, contentType }] });
    expect(points(attachmentsSignal, msg('page', 'text/html; charset=utf-8'))).toEqual([30]);
    expect(points(attachmentsSignal, msg('disk.iso', 'application/octet-stream'))).toEqual([20]);
    expect(points(attachmentsSignal, msg('report.pdf', 'application/pdf'))).toEqual([]);
    expect(points(attachmentsSignal, msg('photo.2026.jpg', 'image/jpeg'))).toEqual([]);
  });
});
