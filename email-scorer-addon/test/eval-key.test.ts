// `npm run eval` without .env.local or without the key prints one clear line instead of a stack trace.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readGeminiKey } from '../eval/key';

const dir = mkdtempSync(join(tmpdir(), 'eval-key-'));
const file = (name: string, text: string) => {
  const path = join(dir, name);
  writeFileSync(path, text);
  return path;
};

describe('eval key', () => {
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('names the missing file and how to fix it', () => {
    const r = readGeminiKey(join(dir, 'absent.env'));
    expect(r).toEqual({ error: expect.stringMatching(/^No .*absent\.env file found\. Put GEMINI_API_KEY=/) });
  });

  it('names any other read error instead of calling the file missing', () => {
    const folder = join(dir, 'a-folder');
    mkdirSync(folder);
    expect(readGeminiKey(folder)).toEqual({ error: expect.stringMatching(/^Could not read .*a-folder \(EISDIR\)\./) });
  });

  it('reports a missing or empty key without a stack trace', () => {
    expect(readGeminiKey(file('other.env', 'URLHAUS_AUTH_KEY=x\n'))).toEqual({ error: expect.stringContaining('GEMINI_API_KEY is missing or empty') });
    expect(readGeminiKey(file('empty.env', 'GEMINI_API_KEY=  \n'))).toEqual({ error: expect.stringContaining('missing or empty') });
  });

  it('reads the key and never puts it in a message', () => {
    expect(readGeminiKey(file('ok.env', 'A=1\nGEMINI_API_KEY= secret-value \n'))).toEqual({ key: 'secret-value' });
  });
});
