// The user shapes of the API, shared by the frontend and the backend (D-121).

export const ROLES = ['admin', 'analyst', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const isRole = (value: string): value is Role =>
  (ROLES as readonly string[]).includes(value);

export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** The fixed list of permissions code may check (D-6). Never role names. */
export const PERMISSIONS = [
  'users:manage',
  'events:read:all',
  'events:read:own',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Whether a stored string is one of the permissions code knows (D-82). */
export const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

/** The contract's user shape. Never a password or hash (C-5.5). */
export interface User {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
}

/** `POST /api/users`. */
export interface NewUser extends Pick<User, 'email' | 'role'> {
  password: string;
}
