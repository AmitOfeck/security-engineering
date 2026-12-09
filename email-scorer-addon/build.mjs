// Bundles src/main.ts into one Apps Script file (D-17).
// Apps Script has no ES modules and one shared global scope, so everything goes
// into a single IIFE named `App`, and the trigger functions are plain globals.
import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';

// Trigger functions, plus the card callbacks of specs 3 and 4 (src/card/settings.ts CALLBACKS).
const triggers = [
  'onGmailMessage',
  'onHomepage',
  'onSettings',
  'onOpenSettings',
  'onOpenList',
  'onAddEntry',
  'onRemoveEntry',
  'onOpenHistory',
  'onClearHistory',
  'onBlockSender',
  'onTrustSender',
  'onSetAi',
];
const stubs = triggers.map((name) => `function ${name}(e) { return App.${name}(e); }`).join('\n');

await rm('dist', { recursive: true, force: true });
await mkdir('dist');
const result = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'iife',
  globalName: 'App',
  target: 'es2019',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  minify: false,
  legalComments: 'eof',
  footer: { js: stubs },
  outfile: 'dist/Code.js',
  metafile: true,
});
await copyFile('appsscript.json', 'dist/appsscript.json');
const bytes = Object.values(result.metafile.outputs)[0].bytes;
console.log(`dist/Code.js: ${(bytes / 1024).toFixed(0)} KB`);
