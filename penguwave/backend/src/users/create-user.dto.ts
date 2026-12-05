import { IsEmail, IsIn, IsString, Length, MaxLength } from 'class-validator';
import { ROLES, type Role } from '../../../shared/types/index.js';

/**
 * `POST /api/users`. Exactly the fields an admin may set on a new user
 * (D-101); `status`, `id`, `passwordHash` and anything else are refused by
 * the global pipe, so nothing can be smuggled in (mass assignment).
 */
export class CreateUserDto {
  /** Normalised by the service before it is stored (D-4, D-139). */
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** 15-128 characters, no composition rules (D-60, D-96). */
  @IsString()
  @Length(15, 128)
  password: string;

  @IsIn(ROLES)
  role: Role;
}
