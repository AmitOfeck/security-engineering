import { IsString, Length } from 'class-validator';

/** `:id` of the user routes: 1-64 characters, like the column, as for event ids. */
export class UserIdParam {
  @IsString()
  @Length(1, 64)
  id: string;
}
