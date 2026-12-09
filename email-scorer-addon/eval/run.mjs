// Bundles eval/run.ts with esbuild (the same bundler as the add-on) and runs it in Node.
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'email-scorer-eval-'));
const outfile = join(dir, 'run.mjs');
await build({ entryPoints: ['eval/run.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile, logLevel: 'warning' });
await import(pathToFileURL(outfile).href);
