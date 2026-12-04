import { QueryFailedError } from 'typeorm';

/** The drivers' codes for a unique constraint violation, both measured (D-100). */
const UNIQUE_VIOLATION_CODES = new Set([
  '23505', // Postgres
  'SQLITE_CONSTRAINT_UNIQUE', // better-sqlite3 (extended result codes)
]);

/**
 * Whether a failed write broke a unique constraint. The constraint, not a
 * lookup before the write, decides uniqueness, so two racing writes end in
 * one success and one conflict, never a 500 (D-100). Lives here because only
 * the database module knows driver details (D-1).
 */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const code = (error as QueryFailedError & { code?: unknown }).code;
  return typeof code === 'string' && UNIQUE_VIOLATION_CODES.has(code);
}
