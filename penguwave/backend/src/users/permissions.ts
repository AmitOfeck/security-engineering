import type { Role } from './user.entity.js';

/** The fixed list of permissions code may check (D-6). Never role names. */
export const PERMISSIONS = [
  'users:manage',
  'events:read:all',
  'events:read:own',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Whether a stored string is one of the permissions code knows (D-82). */
export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/** Seeded role-to-permission mapping (D-6, D-8). Stored as data in role_permissions. */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: ['users:manage', 'events:read:all'],
  analyst: ['events:read:own'],
  viewer: ['events:read:own'],
};
