// Spec 5 calibration: scores labelled folders of .eml files with the AI off and no lookups, and prints
// the confusion counts. Public corpora are used locally only and are never committed (D-29).
// Run: `npm run calibrate -- phish=<dir> legit=<dir> [--gmail-auth] [--rows <file.json>]`.
//
// --gmail-auth: corpus mail was received by other providers (phishing_pot by Outlook), so the add-on
// sees no Gmail header and the authentication check stays silent. This flag relabels the topmost
// Authentication-Results header, when it has no server id of its own (Outlook writes none), as if
// mx.google.com had written it. It approximates "what if Gmail had received this mail"; the add-on
// itself never does this (D-20).
//
// Files are read as UTF-8. A body in 8-bit Latin-1 (some 2002 SpamAssassin mail) is decoded with
// replacement characters; base64 and quoted-printable parts are decoded correctly by postal-mime.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyze } from '../src/core/analyze';
import type { Result } from '../src/core/types';
import { emlToInput } from '../test/eml';

type Row = { file: string; label: string; score: number; verdict: Result['verdict']; override: Result['override']; rules: string[] };

const args = process.argv.slice(2);
const gmailAuth = args.includes('--gmail-auth');
const rowsAt = args.indexOf('--rows');
const rowsFile = rowsAt >= 0 ? args[rowsAt + 1] : undefined;
const sets = args
  .filter((a, i) => a.includes('=') && !a.startsWith('--') && !(rowsAt >= 0 && i === rowsAt + 1))
  .map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] as [string, string]);

function prepare(raw: string): string {
  // SpamAssassin files start with an mbox "From " separator line, which is not a header.
  let text = raw.startsWith('From ') ? raw.slice(raw.indexOf('\n') + 1) : raw;
  if (gmailAuth) text = text.replace(/^Authentication-Results:[ \t]*(?=(spf|dkim|dmarc)=)/im, 'Authentication-Results: mx.google.com; ');
  return text;
}

const rows: Row[] = [];
for (const [label, dir] of sets) {
  for (const file of readdirSync(dir).filter((f) => !f.startsWith('.') && !f.endsWith('.md') && statSync(join(dir, f)).isFile()).sort()) {
    const result = analyze(await emlToInput(prepare(readFileSync(join(dir, file), 'utf8'))));
    rows.push({
      file,
      label,
      score: result.score,
      verdict: result.verdict,
      override: result.override,
      rules: result.findings.map((f) => `${f.rule}:${f.points}${f.strong ? '!' : ''}`),
    });
  }
}

const flagged = (r: Row) => r.verdict !== 'none';
for (const [label] of sets) {
  const mine = rows.filter((r) => r.label === label);
  const count = (v: Result['verdict']) => mine.filter((r) => r.verdict === v).length;
  console.log(`${label}: ${mine.length} emails | none ${count('none')} | suspicious ${count('suspicious')} | malicious ${count('malicious')}`);
  const hits = new Map<string, number>();
  for (const r of mine) for (const rule of new Set(r.rules.map((x) => x.split(':')[0] as string))) hits.set(rule, (hits.get(rule) ?? 0) + 1);
  console.log('  rule hits:', [...hits].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '-');
}
const phish = rows.filter((r) => r.label === 'phish');
const legit = rows.filter((r) => r.label === 'legit');
if (phish.length && legit.length) {
  const tp = phish.filter(flagged).length;
  const fp = legit.filter(flagged).length;
  console.log(`flagged (Suspicious or worse): recall ${tp}/${phish.length}, false positives ${fp}/${legit.length}, precision ${tp}/${tp + fp}`);
}
if (rowsFile) writeFileSync(rowsFile, JSON.stringify(rows, null, 2) + '\n');
