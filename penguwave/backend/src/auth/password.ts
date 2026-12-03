import { randomBytes } from 'node:crypto';
import { argon2id, hash, verify } from 'argon2';

/**
 * Hashes a password with argon2id (D-17). The library defaults (64 MiB
 * memory, 3 passes, 4 lanes) exceed the OWASP Password Storage Cheat Sheet
 * minimum and ASVS 5.0 Appendix C.
 */
export function hashPassword(password: string): Promise<string> {
  return hash(password, { type: argon2id });
}

/**
 * Checks a password against a stored hash. A malformed hash counts as a
 * mismatch, so a corrupt row can never let anyone in or crash a login.
 */
export async function verifyPassword(
  storedHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}

/**
 * A hash of random bytes that no password matches. Logins for an unknown
 * email verify against it, so they take as long as a wrong password and the
 * response time does not reveal which emails exist (D-15, D-17). It is made
 * with `hashPassword`, so its parameters always match real hashes.
 */
export function createDummyHash(): Promise<string> {
  return hashPassword(randomBytes(32).toString('base64'));
}
