import { QueryFailedError } from 'typeorm';
import { isUniqueViolation } from './unique-violation.js';

function failed(code: string | undefined): QueryFailedError {
  const driverError = Object.assign(new Error('driver'), { code });
  return new QueryFailedError('INSERT', [], driverError);
}

describe('isUniqueViolation', () => {
  it('AC-12: recognises the Postgres and SQLite unique codes', () => {
    expect(isUniqueViolation(failed('23505'))).toBe(true);
    expect(isUniqueViolation(failed('SQLITE_CONSTRAINT_UNIQUE'))).toBe(true);
  });

  it('AC-12: anything else is not a conflict', () => {
    expect(isUniqueViolation(failed('SQLITE_CONSTRAINT_PRIMARYKEY'))).toBe(
      false,
    );
    expect(isUniqueViolation(failed('23503'))).toBe(false);
    expect(isUniqueViolation(failed(undefined))).toBe(false);
    expect(isUniqueViolation(new Error('23505'))).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});
