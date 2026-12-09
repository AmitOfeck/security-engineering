// AC-22 and AC-25: the source never reads attachments through the attachment API. Spec 2 AC-16: outbound calls and the
// cache only in src/net/.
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
  it.each(['.getBytes(', '.getDataAsString(', '.copyBlob(', '.getBlob(', 'setOpenLink'])(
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

// Spec 2, AC-16: outbound calls and the lookup cache are used only by the network adapter (D-44, D-45).
describe('network access', () => {
  it.each(['UrlFetchApp', 'CacheService'])('only src/net/ uses %s', (api) => {
    const users = files('src').filter((f) => readFileSync(f, 'utf8').includes(api));
    expect(users.length).toBeGreaterThan(0);
    for (const f of users) expect(f.startsWith(join('src', 'net'))).toBe(true);
  });

  it('src/net/ never touches Gmail, the card or the log', () => {
    const net = files(join('src', 'net')).map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const api of ['GmailApp', 'CardService', 'console', 'Logger']) expect(net.includes(api)).toBe(false);
  });
});
