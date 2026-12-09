// Reads GEMINI_API_KEY from .env.local for the eval. A missing file or key gives one clear line, not a stack trace.
import { readFileSync } from 'node:fs';

export const KEY_HELP = 'Put GEMINI_API_KEY=<your key> in .env.local (gitignored) in email-scorer-addon/, then run npm run eval again.';

/** The key, or the one-line message to print. The key itself is never part of the message. */
export function readGeminiKey(path = '.env.local'): { key: string } | { error: string } {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? 'unknown error';
    return { error: code === 'ENOENT' ? `No ${path} file found. ${KEY_HELP}` : `Could not read ${path} (${code}). ${KEY_HELP}` };
  }
  const line = text.split('\n').find((l) => l.startsWith('GEMINI_API_KEY='));
  const key = line?.slice('GEMINI_API_KEY='.length).trim();
  return key ? { key } : { error: `GEMINI_API_KEY is missing or empty in ${path}. ${KEY_HELP}` };
}
