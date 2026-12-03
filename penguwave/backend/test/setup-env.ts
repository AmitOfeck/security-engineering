import { randomBytes } from 'node:crypto';
import pg from 'pg';

// Test-only environment. Real .env values are never used in tests
// (ConfigModule ignores the .env file when NODE_ENV is 'test').
process.env.NODE_ENV = 'test';
process.env.DB_TYPE ??= 'sqlite';
process.env.DB_PATH ??= ':memory:';
process.env.SEED_ADMIN_PASSWORD ??= 'test-only-admin-pw';
process.env.SEED_ANALYST_PASSWORD ??= 'test-only-analyst-pw';
process.env.SEED_VIEWER_PASSWORD ??= 'test-only-viewer-pw';
process.env.SEED_DISABLED_PASSWORD ??= 'test-only-disabled-pw';
// A fresh signing key per run: tests never depend on a stored secret, and CI
// needs no repository secret (D-51).
process.env.JWT_SECRET ??= randomBytes(32).toString('base64');
// supertest connects from loopback, so tests can act as different clients by
// sending X-Forwarded-For, as a browser behind the Vite proxy would (D-69).
process.env.TRUST_PROXY ??= 'loopback';

// On Postgres (npm run test:e2e:postgres), every test file starts from an
// empty schema, as it does with an in-memory SQLite database. Files run one
// at a time in that mode. This lives in test code, never in the app.
if (process.env.DB_TYPE === 'postgres') {
  const client = new pg.Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  await client.connect();
  await client.query('DROP SCHEMA public CASCADE');
  await client.query('CREATE SCHEMA public');
  await client.end();
}
