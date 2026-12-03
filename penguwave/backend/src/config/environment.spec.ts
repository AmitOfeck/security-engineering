import { validateEnvironment } from './environment.js';

const sqlite = { DB_TYPE: 'sqlite', DB_PATH: 'data/test.sqlite' };
const postgres = {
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
    expect(env.SEED_EVENTS_FILE).toBe('../frontend/data/mock_events.json');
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

  it('AC-8: rejects seed passwords of 11 and 129 characters without printing them', () => {
    const short = 'a'.repeat(11);
    const long = 'b'.repeat(129);
    for (const value of [short, long]) {
      const message = errorOf({ ...sqlite, SEED_ADMIN_PASSWORD: value });
      expect(message).toContain('SEED_ADMIN_PASSWORD');
      expect(message).not.toContain(value);
    }
  });

  it('AC-8: accepts seed passwords of 12 and 128 characters', () => {
    expect(() =>
      validateEnvironment({ ...sqlite, SEED_VIEWER_PASSWORD: 'c'.repeat(12) }),
    ).not.toThrow();
    expect(() =>
      validateEnvironment({ ...sqlite, SEED_VIEWER_PASSWORD: 'd'.repeat(128) }),
    ).not.toThrow();
  });
});
