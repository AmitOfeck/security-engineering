// Bundles eval/run.ts (or the .ts file given first, e.g. eval/calibrate.ts) with esbuild (the same bundler as the add-on) and runs it in Node.
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'email-scorer-eval-'));
const outfile = join(dir, 'run.mjs');
const entry = process.argv[2]?.endsWith('.ts') ? process.argv.splice(2, 1)[0] : 'eval/run.ts';
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile, logLevel: 'warning' });
await import(pathToFileURL(outfile).href);
