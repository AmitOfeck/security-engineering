import type { Permission, Role } from '../../../shared/types/index.js';

/** Seeded role-to-permission mapping (D-6, D-8). Stored as data in role_permissions. */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: ['users:manage', 'events:read:all'],
  analyst: ['events:read:own'],
  viewer: ['events:read:own'],
};
