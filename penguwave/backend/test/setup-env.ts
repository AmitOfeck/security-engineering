// Test-only environment. Real .env values are never used in tests
// (ConfigModule ignores the .env file when NODE_ENV is 'test').
process.env.NODE_ENV = 'test';
process.env.DB_TYPE ??= 'sqlite';
process.env.DB_PATH ??= ':memory:';
process.env.SEED_ADMIN_PASSWORD ??= 'test-only-admin-pw';
process.env.SEED_ANALYST_PASSWORD ??= 'test-only-analyst-pw';
process.env.SEED_VIEWER_PASSWORD ??= 'test-only-viewer-pw';
process.env.SEED_DISABLED_PASSWORD ??= 'test-only-disabled-pw';
