// The session shapes of the API, shared by the frontend and the backend (D-121).
import type { Permission, User } from './user.types.js';

/** The user in the login and refresh responses. */
export type SessionUser = Pick<User, 'id' | 'email' | 'role'>;

export interface SessionResponse {
  token: string;
  user: SessionUser;
}

/** `GET /api/auth/me` (D-104). */
export interface Me extends User {
  permissions: Permission[];
}

export interface MessageResponse {
  message: string;
}
