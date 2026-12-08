/**
 * The one form in which an email is stored and compared (D-4, D-139).
 *
 * - `trim()` drops surrounding spaces.
 * - `normalize('NFKC')` turns look-alike "compatibility" characters into
 *   their plain form, so a fullwidth `ａnalyst@` becomes `analyst@`.
 * - `toLowerCase()` makes the comparison case-insensitive.
 *
 * NFKC does not merge letters from other scripts that only look the same
 * (for example a Cyrillic `а`); that is a known limitation (README).
 */
export function normalizeEmail(email: string): string {
  return email.trim().normalize('NFKC').toLowerCase();
}
