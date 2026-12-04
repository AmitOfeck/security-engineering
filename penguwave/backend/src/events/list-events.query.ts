import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import { SEVERITIES, type Severity } from '../../../shared/types/index.js';

/**
 * Query of `GET /api/events` (D-11, D-86). The list is closed: the global
 * pipe rejects any other name. Every value must be one non-empty string:
 * Express turns a repeated parameter into an array, which each rule below
 * rejects, and an empty value fails every pattern. Numbers stay strings
 * here and must match an exact pattern, because `Number('')` is 0 and
 * `Number('1e2')` is 100.
 */
export class ListEventsQuery {
  @IsOptional()
  @IsIn(SEVERITIES)
  severity?: Severity;

  /** Free text, not trimmed; wildcards in it are escaped by the service (D-85). */
  @IsOptional()
  @IsString()
  @Length(1, 200)
  search?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,50}$/, {
    message: 'tag must be 1-50 lowercase letters, digits or hyphens',
  })
  tag?: string;

  @IsOptional()
  @IsString()
  @Matches(/^(?:[1-9][0-9]{0,3}|10000)$/, {
    message: 'page must be an integer from 1 to 10000',
  })
  page?: string;

  @IsOptional()
  @IsString()
  @Matches(/^(?:[1-9][0-9]?|100)$/, {
    message: 'pageSize must be an integer from 1 to 100',
  })
  pageSize?: string;
}
