import type { User as UserResponse } from '../../../shared/types/index.js';
import type { User } from './user.entity.js';

/** Field by field, so a new column can never leak by accident (backend.md). */
export const toUserResponse = (user: User): UserResponse => ({
  id: user.id,
  email: user.email,
  role: user.role,
  status: user.status,
});
