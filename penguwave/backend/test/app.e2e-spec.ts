import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { runBuiltApp } from './built-app.js';

const validEnv = {
  DB_TYPE: 'sqlite',
  DB_PATH: ':memory:',
  PORT: '3098',
  SEED_ADMIN_PASSWORD: 'test-only-admin-pw',
  SEED_ANALYST_PASSWORD: 'test-only-analyst-pw',
  SEED_VIEWER_PASSWORD: 'test-only-viewer-pw',
  SEED_DISABLED_PASSWORD: 'test-only-disabled-pw',
};

function expectJsonLines(output: string): void {
  const lines = output.trim().split('\n');
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) {
    expect(() => JSON.parse(line) as unknown).not.toThrow();
  }
}

describe('Application (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('AC-1: boots the root module with a valid configuration', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    expect(app).toBeDefined();
  });

  // ConfigModule validates when the module is loaded, so these start the
  // real built app as a separate process.
  it('AC-2: the built app exits with an invalid configuration, naming the variable but not the value', async () => {
    const { exitCode, output } = await runBuiltApp({
      DB_TYPE: 'mysql-secret-value',
    });
    expect(exitCode).not.toBe(0);
    expect(output).toContain('DB_TYPE');
    expect(output).not.toContain('mysql-secret-value');
  });

  it('AC-1 (spec 2): the built app exits without a JWT_SECRET, naming it', async () => {
    const { exitCode, output } = await runBuiltApp({
      ...validEnv,
      JWT_SECRET: '',
    });
    expect(exitCode).not.toBe(0);
    expect(output).toContain('JWT_SECRET');
  });

  it('AC-1 (spec 2): the built app exits with a short JWT_SECRET, without printing it', async () => {
    const short = Buffer.from('test-only-short-key').toString('base64');
    const { exitCode, output } = await runBuiltApp({
      ...validEnv,
      JWT_SECRET: short,
    });
    expect(exitCode).not.toBe(0);
    expect(output).toContain('JWT_SECRET');
    expect(output).not.toContain(short);
  });

  it('AC-24: application logs are JSON lines on a normal start', async () => {
    const { output } = await runBuiltApp(
      validEnv,
      10_000,
      'Nest application successfully started',
    );
    expect(output).toContain('Nest application successfully started');
    expectJsonLines(output);
  });

  it.each([
    ['invalid configuration', { DB_TYPE: 'mysql' }],
    ['seed failure', { ...validEnv, SEED_ADMIN_PASSWORD: '' }],
  ])(
    'AC-24: a startup failure (%s) is also logged as JSON',
    async (_name, env) => {
      const { exitCode, output } = await runBuiltApp(env);
      expect(exitCode).toBe(1);
      expectJsonLines(output);
      expect(output).toMatch(/"level":"(error|fatal)"/);
    },
  );
});
