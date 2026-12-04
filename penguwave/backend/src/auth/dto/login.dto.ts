import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

/**
 * Login body. Only the 128-character maximum applies to the password here:
 * it protects the slow hash from huge inputs. The length policy (D-60) is
 * checked when a password is created, not when it is used.
 */
export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Length(1, 128)
  password: string;
}
