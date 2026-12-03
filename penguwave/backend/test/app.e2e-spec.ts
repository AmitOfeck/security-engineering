import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { runBuiltApp } from './built-app.js';

const validEnv = { DB_TYPE: 'sqlite', DB_PATH: ':memory:', PORT: '3098' };

describe('Application (e2e)', () => {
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

  it('AC-24: application logs are JSON lines', async () => {
    const { output } = await runBuiltApp(validEnv, 1500);
    const lines = output.trim().split('\n');
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(() => JSON.parse(line) as unknown).not.toThrow();
    }
  });
});
