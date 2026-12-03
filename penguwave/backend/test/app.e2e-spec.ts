import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

const run = promisify(execFile);
const mainJs = join(import.meta.dirname, '..', 'dist', 'main.js');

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

  // ConfigModule validates when the module is loaded, so the real built app
  // is started as a separate process with a bad value (pretest:e2e builds it).
  it('AC-2: the built app exits with an invalid configuration, naming the variable but not the value', async () => {
    const result = await run(process.execPath, [mainJs], {
      env: {
        PATH: process.env.PATH,
        DB_TYPE: 'mysql-secret-value',
        NODE_ENV: 'test',
      },
      timeout: 10_000,
    }).then(
      () => ({ failed: false, output: '' }),
      (error: { stdout: string; stderr: string }) => ({
        failed: true,
        output: error.stdout + error.stderr,
      }),
    );
    expect(result.failed).toBe(true);
    expect(result.output).toContain('DB_TYPE');
    expect(result.output).not.toContain('mysql-secret-value');
  });
});
