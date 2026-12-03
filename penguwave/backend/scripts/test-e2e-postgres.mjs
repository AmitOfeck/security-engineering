// Runs the e2e suite against Postgres to check database portability (D-1).
// Starts a throwaway Postgres container bound to localhost, runs the suite
// with DB_TYPE=postgres, and always removes the container. Needs Docker.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const IMAGE =
  'postgres:18-alpine@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71';
const CONTAINER = 'penguwave-pg-test';
const PORT = '55432';
const USER = 'penguwave';
const DATABASE = 'penguwave_test';
// A fresh random password per run; nothing secret is stored in the repository.
const PASSWORD = randomBytes(18).toString('base64url');

function docker(args, options = {}) {
  return spawnSync('docker', args, { encoding: 'utf8', ...options });
}

function waitUntilReady() {
  for (let attempt = 0; attempt < 60; attempt++) {
    // Checking over TCP succeeds only after the image's init step has finished.
    const ready = docker(['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', USER]);
    if (ready.status === 0) return;
    spawnSync('sleep', ['0.5']);
  }
  throw new Error('Postgres did not become ready in 30 seconds');
}

let exitCode = 1;
docker(['rm', '-f', CONTAINER]);
try {
  const run = docker([
    'run', '-d', '--rm', '--name', CONTAINER,
    '-e', `POSTGRES_USER=${USER}`,
    '-e', `POSTGRES_PASSWORD=${PASSWORD}`,
    '-e', `POSTGRES_DB=${DATABASE}`,
    '-p', `127.0.0.1:${PORT}:5432`,
    IMAGE,
  ]);
  if (run.status !== 0) throw new Error(`docker run failed: ${run.stderr}`);
  waitUntilReady();

  const tests = spawnSync(
    'npx',
    ['vitest', 'run', '--config', './vitest.config.e2e.ts', '--no-file-parallelism'],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        DB_TYPE: 'postgres',
        DB_HOST: '127.0.0.1',
        DB_PORT: PORT,
        DB_USER: USER,
        DB_PASSWORD: PASSWORD,
        DB_NAME: DATABASE,
      },
    },
  );
  exitCode = tests.status ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  docker(['rm', '-f', CONTAINER]);
}
process.exit(exitCode);
