import type { Permission } from '../../../shared/types/index.js';
import { eventScope } from './event-scope.js';

const caller = (permissions: string[]) => ({
  id: 'usr-042',
  // Unknown strings never reach here in the app (D-82); the cast lets the
  // test prove they would not count anyway.
  permissions: permissions as Permission[],
});

describe('eventScope (D-84)', () => {
  it('AC-15: events:read:all sees every event', () => {
    expect(eventScope(caller(['events:read:all']))).toEqual({ kind: 'all' });
  });

  it('AC-15: events:read:own sees only the caller’s events', () => {
    expect(eventScope(caller(['events:read:own']))).toEqual({
      kind: 'own',
      userId: 'usr-042',
    });
  });

  it('AC-15: holding both means all', () => {
    expect(eventScope(caller(['events:read:own', 'events:read:all']))).toEqual({
      kind: 'all',
    });
  });

  it('AC-15: no event permission sees nothing', () => {
    expect(eventScope(caller([]))).toEqual({ kind: 'none' });
    expect(eventScope(caller(['users:manage']))).toEqual({ kind: 'none' });
  });

  it('AC-15: unknown strings grant nothing', () => {
    expect(
      eventScope(caller(['events:read:any', 'EVENTS:READ:ALL', 'events:*'])),
    ).toEqual({ kind: 'none' });
  });
});
