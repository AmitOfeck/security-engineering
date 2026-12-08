// AC-22 and AC-25: the source never makes outbound calls and never reads attachment bytes.
// The lint rule enforces this on every change; this test double-checks the source text.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe('forbidden APIs', () => {
  const source = files('src').map((f) => readFileSync(f, 'utf8')).join('\n');
  it.each(['UrlFetchApp', '.getBytes(', '.getDataAsString(', '.copyBlob(', '.getBlob(', 'setOpenLink', 'PropertiesService'])(
    'never uses %s',
    (api) => {
      expect(source.includes(api)).toBe(false);
    },
  );
});
