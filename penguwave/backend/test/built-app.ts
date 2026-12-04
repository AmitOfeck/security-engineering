import { spawn } from 'node:child_process';
import { join } from 'node:path';

const mainJs = join(import.meta.dirname, '..', 'dist', 'backend', 'src', 'main.js');

/**
 * Starts the built app (dist/backend/src/main.js, built by pretest:e2e) as a separate
 * process with only the given environment, and collects its output until it
 * exits, the time limit passes, or the given text appears in its output. Used for startup behaviour that cannot be
 * tested inside one process. The limit is generous because the suite starts
 * several of these processes in parallel; an app that fails its
 * configuration exits on its own long before it.
 */
export function runBuiltApp(
  env: Record<string, string>,
  timeoutMs = 15_000,
  stopWhenOutputContains?: string,
): Promise<{ exitCode: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [mainJs], {
      env: {
        PATH: process.env.PATH ?? '',
        NODE_ENV: 'test',
        // The per-run test key from setup-env.ts; a test may override it.
        JWT_SECRET: process.env.JWT_SECRET ?? '',
        ...env,
      },
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      if (stopWhenOutputContains && output.includes(stopWhenOutputContains)) {
        child.kill();
      }
    });
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on('exit', (exitCode) => {
      clearTimeout(timer);
      resolve({ exitCode, output });
    });
  });
}

/**
 * Starts the built app with only the given environment (`PORT` required)
 * and resolves once `GET /api/health` answers, for tests that need a
 * configuration this process cannot switch to (ConfigModule reads the
 * environment once per process).
 */
export async function startBuiltApp(
  env: Record<string, string> & { PORT: string },
  timeoutMs = 15_000,
): Promise<{ url: string; output: () => string; stop: () => void }> {
  const app = await spawnUntilStarted(env, timeoutMs);
  const url = `http://127.0.0.1:${env.PORT}`;
  // "successfully started" is logged before the port is listening.
  for (let tries = 0; tries < 50; tries++) {
    try {
      if ((await fetch(`${url}/api/health`)).ok) {
        return { url, ...app };
      }
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  app.stop();
  throw new Error(`built app did not listen:\n${app.output()}`);
}

function spawnUntilStarted(
  env: Record<string, string>,
  timeoutMs: number,
): Promise<{ output: () => string; stop: () => void }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [mainJs], {
      env: {
        PATH: process.env.PATH ?? '',
        NODE_ENV: 'test',
        JWT_SECRET: process.env.JWT_SECRET ?? '',
        ...env,
      },
    });
    let output = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`built app did not start:\n${output}`));
    }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes('Nest application successfully started')) {
        clearTimeout(timer);
        resolve({ output: () => output, stop: () => child.kill() });
      }
    });
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  });
}
