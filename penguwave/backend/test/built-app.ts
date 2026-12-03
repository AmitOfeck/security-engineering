import { spawn } from 'node:child_process';
import { join } from 'node:path';

const mainJs = join(import.meta.dirname, '..', 'dist', 'main.js');

/**
 * Starts the built app (dist/main.js, built by pretest:e2e) as a separate
 * process with only the given environment, and collects its output until it
 * exits or the time limit passes. Used for startup behaviour that cannot be
 * tested inside one process.
 */
export function runBuiltApp(
  env: Record<string, string>,
  timeoutMs = 3000,
): Promise<{ exitCode: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [mainJs], {
      env: { PATH: process.env.PATH ?? '', NODE_ENV: 'test', ...env },
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on('exit', (exitCode) => {
      clearTimeout(timer);
      resolve({ exitCode, output });
    });
  });
}
