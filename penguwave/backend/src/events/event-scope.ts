import type { AuthenticatedUser } from '../auth/decorators/auth.decorators.js';

/**
 * Which events a caller may see (D-84):
 * - `all`: every event (`events:read:all`);
 * - `own`: only events assigned to `userId` (`events:read:own`, D-5);
 * - `none`: nothing.
 */
export type EventScope =
  { kind: 'all' } | { kind: 'own'; userId: string } | { kind: 'none' };

/**
 * The one scope function of D-6. A pure function of the caller's
 * permissions, so every combination is unit-tested; `EventsService` turns
 * the result into a condition inside the SQL query.
 */
export function eventScope(
  user: Pick<AuthenticatedUser, 'id' | 'permissions'>,
): EventScope {
  if (user.permissions.includes('events:read:all')) {
    return { kind: 'all' };
  }
  if (user.permissions.includes('events:read:own')) {
    return { kind: 'own', userId: user.id };
  }
  return { kind: 'none' };
}
