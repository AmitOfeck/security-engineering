import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEMO_USERS,
  createEnv,
  demoPassword,
} from '../../../scripts/create-env.mjs';
import { validateEnvironment } from './environment.js';

// `npm run setup` writes backend/.env with this script (D-152).
const example = join(import.meta.dirname, '..', '..', '.env.example');

/** NAME=value lines, as the backend's dotenv loader reads them. */
function parse(text: string): Record<string, string> {
  return Object.fromEntries(
    [...text.matchAll(/^([A-Z][A-Z0-9_]*)=(.*)$/gm)].map((m) => [m[1], m[2]]),
  );
}

describe('create-env (D-152)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'penguwave-env-'));

  it('AC-1: writes a .env the backend accepts, with every demo password set', () => {
    const target = join(dir, 'first.env');
    const passwords = createEnv(example, target);
    expect(passwords).not.toBeNull();
    const env = parse(readFileSync(target, 'utf8'));
    expect(() => validateEnvironment(env)).not.toThrow();
    expect(env.TRUST_PROXY).toBe('loopback');
    for (const [, name] of DEMO_USERS) {
      expect(env[name]).toBe(passwords?.[name]);
      expect(env[name].length).toBeGreaterThanOrEqual(15);
    }
    // Readable by its owner only.
    expect(statSync(target).mode & 0o077).toBe(0);
  });

  it('AC-2: never overwrites an existing .env', () => {
    const target = join(dir, 'existing.env');
    writeFileSync(target, 'JWT_SECRET=mine\n');
    expect(createEnv(example, target)).toBeNull();
    expect(readFileSync(target, 'utf8')).toBe('JWT_SECRET=mine\n');
  });

  it('AC-3: every run gives new secrets and passwords', () => {
    const a = parse(readFileSync(join(dir, 'first.env'), 'utf8'));
    createEnv(example, join(dir, 'second.env'));
    const b = parse(readFileSync(join(dir, 'second.env'), 'utf8'));
    expect(a.JWT_SECRET).not.toBe(b.JWT_SECRET);
    expect(a.SEED_ADMIN_PASSWORD).not.toBe(b.SEED_ADMIN_PASSWORD);
    expect(demoPassword()).toMatch(/^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$/);
  });
});
