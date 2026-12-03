import { argon2id, hash } from 'argon2';

/**
 * Hashes a password with argon2id (D-17). The library defaults (64 MiB
 * memory, 3 passes, 4 lanes) exceed the OWASP Password Storage Cheat Sheet
 * minimum. Verification and the dummy hash arrive with login (spec 2).
 */
export function hashPassword(password: string): Promise<string> {
  return hash(password, { type: argon2id });
}
