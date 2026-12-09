import { dataSourceOptions, type DatabaseSettings } from './database.module.js';

const postgres: DatabaseSettings = {
  DB_TYPE: 'postgres',
  DB_HOST: 'db.internal',
  DB_PORT: 5432,
  DB_USER: 'penguwave',
  DB_PASSWORD: 'not-a-real-secret',
  DB_NAME: 'penguwave',
};

function sslOf(env: DatabaseSettings): unknown {
  return (dataSourceOptions(env) as { ssl?: unknown }).ssl;
}

describe('dataSourceOptions: PostgreSQL TLS', () => {
  it('connects without TLS when DB_SSL is unset or "false"', () => {
    expect(sslOf(postgres)).toBe(false);
    expect(sslOf({ ...postgres, DB_SSL: 'false' })).toBe(false);
  });

  it('uses TLS and verifies the certificate when DB_SSL is "true"', () => {
    expect(sslOf({ ...postgres, DB_SSL: 'true' })).toEqual({
      rejectUnauthorized: true,
    });
  });

  it('never applies to SQLite', () => {
    expect(
      sslOf({ DB_TYPE: 'sqlite', DB_PATH: ':memory:', DB_SSL: 'true' }),
    ).toBeUndefined();
  });
});
