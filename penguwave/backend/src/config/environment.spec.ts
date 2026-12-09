import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KNOWN_VARIABLES, validateEnvironment } from './environment.js';

// 32 bytes, base64. A test-only value, never used to sign anything real.
const secret = Buffer.alloc(32, 7).toString('base64');
const sqlite = {
  DB_TYPE: 'sqlite',
  DB_PATH: 'data/test.sqlite',
  JWT_SECRET: secret,
};
const postgres = {
  JWT_SECRET: secret,
  DB_TYPE: 'postgres',
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_USER: 'penguwave',
  DB_PASSWORD: 'not-a-real-secret',
  DB_NAME: 'penguwave',
};

function errorOf(raw: Record<string, unknown>): string {
  try {
    validateEnvironment(raw);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('expected validation to fail');
}

describe('validateEnvironment', () => {
  it('AC-2: accepts a valid SQLite configuration and applies defaults', () => {
    const env = validateEnvironment(sqlite);
    expect(env.PORT).toBe(3001);
    expect(env.SEED_EVENTS_FILE).toBe('data/mock_events.json');
  });

  it('AC-2: accepts a valid Postgres configuration and converts numbers', () => {
    expect(validateEnvironment(postgres).DB_PORT).toBe(5432);
  });

  it('AC-2: ignores variables it does not know', () => {
    const env = validateEnvironment({ ...sqlite, HOME: '/home/x' });
    expect(env).not.toHaveProperty('HOME');
  });

  it('AC-2: rejects an unknown DB_TYPE without printing the value', () => {
    const message = errorOf({ DB_TYPE: 'mysql-secret-value' });
    expect(message).toContain('DB_TYPE');
    expect(message).not.toContain('mysql-secret-value');
  });

  it('AC-2: rejects a missing DB_TYPE', () => {
    expect(errorOf({})).toContain('DB_TYPE');
  });

  it('AC-2: requires DB_PATH for SQLite', () => {
    expect(errorOf({ DB_TYPE: 'sqlite' })).toContain('DB_PATH');
  });

  it('AC-2: requires every connection setting for Postgres', () => {
    const message = errorOf({ DB_TYPE: 'postgres' });
    for (const name of [
      'DB_HOST',
      'DB_PORT',
      'DB_USER',
      'DB_PASSWORD',
      'DB_NAME',
    ]) {
      expect(message).toContain(name);
    }
  });

  it('AC-2: rejects an invalid PORT', () => {
    expect(errorOf({ ...sqlite, PORT: 'abc' })).toContain('PORT');
    expect(errorOf({ ...sqlite, PORT: '70000' })).toContain('PORT');
  });

  it('AC-2: treats an empty value as missing', () => {
    expect(errorOf({ DB_TYPE: 'sqlite', DB_PATH: '' })).toContain('DB_PATH');
  });

  it('AC-3: rejects seed passwords of 14 and 129 characters without printing them', () => {
    const short = 'a'.repeat(14);
    const long = 'b'.repeat(129);
    for (const value of [short, long]) {
      const message = errorOf({ ...sqlite, SEED_ADMIN_PASSWORD: value });
      expect(message).toContain('SEED_ADMIN_PASSWORD');
      expect(message).not.toContain(value);
    }
  });

  it('AC-3: accepts seed passwords of 15 and 128 characters', () => {
    expect(() =>
      validateEnvironment({ ...sqlite, SEED_VIEWER_PASSWORD: 'c'.repeat(15) }),
    ).not.toThrow();
    expect(() =>
      validateEnvironment({ ...sqlite, SEED_VIEWER_PASSWORD: 'd'.repeat(128) }),
    ).not.toThrow();
  });

  describe('JWT_SECRET', () => {
    it('AC-1: is required', () => {
      const { JWT_SECRET: _omitted, ...rest } = sqlite;
      expect(errorOf(rest)).toContain('JWT_SECRET');
      expect(errorOf({ ...rest, JWT_SECRET: '' })).toContain('JWT_SECRET');
    });

    it('AC-1: rejects a value that is not base64, without printing it', () => {
      const value = 'not base64 at all, a passphrase!';
      const message = errorOf({ ...sqlite, JWT_SECRET: value });
      expect(message).toContain('JWT_SECRET');
      expect(message).not.toContain(value);
    });

    it('AC-1: rejects a key shorter than 32 bytes, without printing it', () => {
      const value = Buffer.alloc(31, 1).toString('base64');
      const message = errorOf({ ...sqlite, JWT_SECRET: value });
      expect(message).toContain('JWT_SECRET');
      expect(message).not.toContain(value);
    });

    it('AC-1: accepts a 32-byte key', () => {
      expect(validateEnvironment(sqlite).JWT_SECRET).toBe(secret);
    });
  });

  describe('TRUST_PROXY', () => {
    it.each(['true', '*', '0', '6', 'yes', '10.0.0.1'])(
      'AC-2: rejects %s',
      (value) => {
        expect(errorOf({ ...sqlite, TRUST_PROXY: value })).toContain(
          'TRUST_PROXY',
        );
      },
    );

    it.each(['loopback', '1', '5'])('AC-2: accepts %s', (value) => {
      expect(
        validateEnvironment({ ...sqlite, TRUST_PROXY: value }).TRUST_PROXY,
      ).toBe(value);
    });

    it('AC-2: is optional', () => {
      expect(validateEnvironment(sqlite).TRUST_PROXY).toBeUndefined();
    });
  });

  describe('DB_SSL', () => {
    it.each(['true', 'false'])('accepts %s', (value) => {
      expect(validateEnvironment({ ...postgres, DB_SSL: value }).DB_SSL).toBe(
        value,
      );
    });

    it.each(['yes', '1', 'TRUE', 'require'])('rejects %s', (value) => {
      expect(errorOf({ ...postgres, DB_SSL: value })).toContain('DB_SSL');
    });

    it('is optional', () => {
      expect(validateEnvironment(postgres).DB_SSL).toBeUndefined();
    });
  });

  it('AC-4: .env.example lists every variable the backend reads', () => {
    const example = readFileSync(
      join(import.meta.dirname, '..', '..', '.env.example'),
      'utf8',
    );
    for (const name of KNOWN_VARIABLES) {
      expect(example).toMatch(new RegExp(`^#? ?${name}=`, 'm'));
    }
  });
});

describe('.env.example (D-23, D-146)', () => {
  // Every NAME= line, including commented ones such as "# TRUST_PROXY=loopback".
  const text = readFileSync(
    join(import.meta.dirname, '../../.env.example'),
    'utf8',
  );
  const documented = new Set(
    [...text.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]),
  );

  it('AC-6: names no variable the backend does not read, and misses none', () => {
    expect([...documented].sort()).toEqual([...KNOWN_VARIABLES].sort());
  });
});
