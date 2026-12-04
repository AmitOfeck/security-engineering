import { IsDefined, IsIn, IsOptional, ValidateIf } from 'class-validator';
import {
  ROLES,
  type Role,
  USER_STATUSES,
  type UserStatus,
} from './user.entity.js';

/**
 * `PATCH /api/users/:id`. Only `role` and `status` may change (D-100);
 * `email`, `password` and anything else are refused by the global pipe.
 * At least one field is required. class-validator has no class-level rule
 * for that, so `role` is validated whenever `status` is missing: then it
 * must be present, and `{}` fails with one message.
 */
export class UpdateUserDto {
  @ValidateIf(
    (body: UpdateUserDto) =>
      body.status === undefined || body.role !== undefined,
  )
  @IsDefined({ message: 'role or status is required' })
  @IsIn(ROLES)
  role?: Role;

  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: UserStatus;
}
