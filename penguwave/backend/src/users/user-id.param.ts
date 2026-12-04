import { IsString, Length } from 'class-validator';

/** `:id` of the user routes: 1-64 characters, like the column (as D-86 for events). */
export class UserIdParam {
  @IsString()
  @Length(1, 64)
  id: string;
}
