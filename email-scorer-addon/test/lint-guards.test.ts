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
  const all = files('src');
  const source = all.map((f) => readFileSync(f, 'utf8')).join('\n');
  it.each(['UrlFetchApp', '.getBytes(', '.getDataAsString(', '.copyBlob(', '.getBlob(', 'setOpenLink'])(
    'never uses %s',
    (api) => {
      expect(source.includes(api)).toBe(false);
    },
  );
});

// Spec 3, AC-19: storage and the user lock are used only by the storage adapter (D-40).
describe('storage access', () => {
  it.each(['PropertiesService', 'LockService'])('only src/storage/ uses %s', (api) => {
    const users = files('src').filter((f) => readFileSync(f, 'utf8').includes(api));
    expect(users.length).toBeGreaterThan(0);
    for (const f of users) expect(f.startsWith(join('src', 'storage'))).toBe(true);
  });
});
