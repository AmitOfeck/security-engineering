// Test-only environment. Real .env values are never used in tests
// (ConfigModule ignores the .env file when NODE_ENV is 'test').
process.env.NODE_ENV = 'test';
process.env.DB_TYPE ??= 'sqlite';
process.env.DB_PATH ??= ':memory:';
