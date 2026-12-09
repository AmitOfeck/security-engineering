// Scan history (D-15, D-39): the last 20 scans, each with exactly four fields. No subject, body,
// address or message id is ever stored.
import type { Verdict } from '../types';

export const MAX_SCANS = 20;
/** A scan with the same domain, score and verdict this soon after the newest one is a repeat open. */
export const REPEAT_WINDOW_MS = 10 * 60 * 1000;

/** t: time in ms, d: registrable sender domain ("" when unknown), s: score, v: verdict. */
export type Scan = { t: number; d: string; s: number; v: Verdict };

export function sameScan(previous: Scan | undefined, scan: Scan): boolean {
  return (
    previous !== undefined &&
    previous.d === scan.d &&
    previous.s === scan.s &&
    previous.v === scan.v &&
    scan.t - previous.t >= 0 &&
    scan.t - previous.t < REPEAT_WINDOW_MS
  );
}

/** Adds `scan` at the front, or replaces the newest entry when it is a repeat; keeps 20. */
export function recordScan(history: Scan[], scan: Scan): Scan[] {
  const rest = sameScan(history[0], scan) ? history.slice(1) : history;
  return [scan, ...rest].slice(0, MAX_SCANS);
}

/**
 * True when the history has scans and none of them is from `domain`. A scan from the same domain
 * in the last 10 minutes at the front is ignored, because it is most likely this message opened
 * before (D-39).
 */
export function isNewDomain(history: Scan[], domain: string, now: number): boolean {
  if (domain === '') return false;
  const newest = history[0];
  const repeat = newest !== undefined && newest.d === domain && now - newest.t >= 0 && now - newest.t < REPEAT_WINDOW_MS;
  const others = repeat ? history.slice(1) : history;
  return others.length > 0 && !others.some((h) => h.d === domain);
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". Relative time needs no time zone. */
export function timeAgo(t: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - t) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
