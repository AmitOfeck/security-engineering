import { IsString, Length } from 'class-validator';

/** `:id` of `GET /api/events/:id`: 1-64 characters, like the column (D-86). */
export class EventIdParam {
  @IsString()
  @Length(1, 64)
  id: string;
}
