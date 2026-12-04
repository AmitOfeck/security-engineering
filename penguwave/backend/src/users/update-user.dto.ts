import { IsDefined, IsIn, ValidateIf } from 'class-validator';
import {
  ROLES,
  type Role,
  USER_STATUSES,
  type UserStatus,
} from '../../../shared/types/index.js';

/**
 * `PATCH /api/users/:id`. Only `role` and `status` may change (D-101);
 * `email`, `password` and anything else are refused by the global pipe.
 * At least one field is required. class-validator has no class-level rule
 * for that, so `role` is validated whenever `status` is missing: then it
 * must be present, and `{}` fails with one message. `status` is validated
 * whenever it is sent: `@IsOptional` would also skip `null`, and a null
 * status would pass as if absent (QA F-3).
 */
export class UpdateUserDto {
  @ValidateIf(
    (body: UpdateUserDto) =>
      body.status === undefined || body.role !== undefined,
  )
  @IsDefined({ message: 'role or status is required' })
  @IsIn(ROLES)
  role?: Role;

  @ValidateIf((body: UpdateUserDto) => body.status !== undefined)
  @IsIn(USER_STATUSES)
  status?: UserStatus;
}
