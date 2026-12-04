import type { Role, User, UserStatus } from './user.entity.js';

/** The contract's user shape. Never a password or hash (C-5.5). */
export interface UserResponse {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
}

/** Field by field, so a new column can never leak by accident (backend.md). */
export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
  };
}
