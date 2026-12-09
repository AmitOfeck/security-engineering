// Spec 4 eval: scores each crafted email with AI off and on against the real Gemini API (free tier:
// crafted test emails only, never real mail).
// Run: `npm run eval -- [model ...]`. The key is read from .env.local (gitignored) and never printed.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { planAi } from '../src/core/ai/run';
import { AI_MODEL, AI_MODEL_OPTIONS, buildAiRequest, type AiModel } from '../src/core/ai/request';
import { parseAiResponse, verifyOutput } from '../src/core/ai/response';
import { analyze } from '../src/core/analyze';
import { buildContext } from '../src/core/context';
import type { AiResult, Result } from '../src/core/types';
import { emlToInput } from '../test/eml';

const DIR = 'eval/emails';
const OUT = 'eval/results';
/** Generous, so the eval measures real latency even above the add-on's 10 s timeout. */
const EVAL_TIMEOUT_MS = 60_000;
/** Paid-tier prices per 1M tokens (output includes thinking), to estimate production cost; the free tier costs $0. */
const PRICES: Record<AiModel, { input: number; output: number }> = {
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
};
/** The free tier has a low per-minute limit and is often overloaded: on HTTP 429 or 503 the eval waits and tries again (the add-on does not, D-56). */
const RETRY_WAIT_MS = 20_000;
const MAX_TRIES = 4;
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

function readKey(): string {
  const line = readFileSync('.env.local', 'utf8').split('\n').find((l) => l.startsWith('GEMINI_API_KEY='));
  const key = line?.slice('GEMINI_API_KEY='.length).trim();
  if (!key) throw new Error('GEMINI_API_KEY missing in .env.local');
  return key;
}

const verdictShort = (r: Result): string => ({ none: 'none', suspicious: 'susp.', malicious: 'malic.' })[r.verdict];

async function runOne(file: string, model: AiModel, key: string) {
  const msg = await emlToInput(readFileSync(join(DIR, file), 'utf8'));
  const off = analyze(msg);
  const plan = planAi(buildContext(msg), true, false, undefined);
  if (plan.kind !== 'send') throw new Error('unexpected plan');
  const request = buildAiRequest(plan.text, randomBytes(16).toString('hex'), key, model);
  let started = 0;
  let status = 0;
  let body = '';
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    started = Date.now();
    try {
      const res = await fetch(request.url, {
        method: 'POST',
        headers: { ...request.headers, 'content-type': 'application/json' },
        body: request.payload ?? '',
        redirect: 'manual',
        signal: AbortSignal.timeout(EVAL_TIMEOUT_MS),
      });
      status = res.status;
      body = await res.text();
    } catch (err) {
      status = 0;
      body = err instanceof Error ? err.name : 'error';
    }
    if ((status !== 429 && status !== 503) || tries === MAX_TRIES) break;
    await sleep(RETRY_WAIT_MS);
  }
  const latencyMs = Date.now() - started;
  const output = parseAiResponse({ status, body });
  const sentChars = Array.from(plan.text).length;
  const ai: AiResult = output ? { status: 'ok', sentChars, ...verifyOutput(output, plan.text) } : { status: 'unavailable', sentChars };
  const on = analyze({ ...msg, ai });
  const usage = { input_tokens: 0, output_tokens: 0 };
  let stop: string;
  try {
    const parsed = JSON.parse(body);
    const meta = parsed.usageMetadata ?? {};
    usage.input_tokens = meta.promptTokenCount ?? 0;
    usage.output_tokens = (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0);
    stop = parsed.candidates?.[0]?.finishReason ?? parsed.promptFeedback?.blockReason ?? parsed.error?.status ?? '';
  } catch {
    stop = 'not-json';
  }
  const price = PRICES[model];
  return {
    file: file.replace(/\.eml$/, ''),
    model,
    httpStatus: status,
    stop,
    latencyMs,
    sentChars,
    off: { score: off.score, verdict: off.verdict },
    on: { score: on.score, verdict: on.verdict },
    aiStrong: on.findings.some((f) => f.source === 'ai' && f.strong),
    raw: output,
    ai,
    usage,
    costUsd: (usage.input_tokens * price.input + usage.output_tokens * price.output) / 1e6,
  };
}

const key = readKey();
const models = (process.argv.slice(2).length ? process.argv.slice(2) : [AI_MODEL]) as AiModel[];
for (const m of models) if (!(m in AI_MODEL_OPTIONS)) throw new Error(`unknown model ${m}`);
const files = readdirSync(DIR).filter((f) => f.endsWith('.eml')).sort();
if (!existsSync(OUT)) mkdirSync(OUT);
for (const model of models) {
  const rows = [];
  for (const file of files) {
    const row = await runOne(file, model, key);
    rows.push(row);
    const ai = row.ai;
    const found = ai.status === 'ok' ? [...ai.requests, ...ai.pressure].map((i) => i.type).join(', ') || '-' : ai.status;
    console.log(`${row.file.padEnd(28)} off ${String(row.off.score).padStart(3)} ${verdictShort({ verdict: row.off.verdict } as Result).padEnd(6)} on ${String(row.on.score).padStart(3)} ${verdictShort({ verdict: row.on.verdict } as Result).padEnd(6)} ${String(row.latencyMs).padStart(6)} ms  dropped ${ai.status === 'ok' ? ai.dropped : '-'}  ${found}`);
  }
  const lat = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
  const summary = {
    model,
    runAt: new Date().toISOString(),
    emails: rows.length,
    unavailable: rows.filter((r) => r.ai.status !== 'ok').length,
    latencyMs: { median: lat[Math.floor(lat.length / 2)], p90: lat[Math.floor(lat.length * 0.9)], max: lat[lat.length - 1] },
    costUsd: rows.reduce((a, r) => a + r.costUsd, 0),
  };
  console.log(JSON.stringify(summary));
  writeFileSync(join(OUT, `${model}.json`), JSON.stringify({ summary, rows }, null, 2) + '\n');
}
