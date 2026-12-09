// Top-level error handling for trigger entry points (D-6, addon-code standard).
// Kept pure so it is tested in Node; main.ts passes the real card and logger.

export type Stage = { current: string };

/**
 * Runs `work`; on any exception returns `fallback()` and logs only the stage name and the
 * error's class. The error message is never logged, because it can quote message content.
 */
export function guard<T>(work: (stage: Stage) => T, fallback: () => T, log: (line: string) => void): T {
  const stage: Stage = { current: 'start' };
  try {
    return work(stage);
  } catch (err) {
    log(JSON.stringify({ stage: stage.current, error: err instanceof Error ? err.name : typeof err }));
    return fallback();
  }
}
