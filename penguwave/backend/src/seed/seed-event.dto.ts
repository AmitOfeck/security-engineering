import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsIP,
  IsISO8601,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { SEVERITIES, type Severity } from '../../../shared/types/index.js';

export const UNKNOWN_IP = 'unknown';

const isKnownIp =
  (field: 'assetIp' | 'sourceIp') =>
  (record: SeedEventDto): boolean =>
    record[field] !== UNKNOWN_IP;

/**
 * One record of the events file. The file is treated as untrusted input
 * (event text often quotes attacker content): every field is checked, and
 * unknown keys are rejected.
 */
export class SeedEventDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  id: string;

  @IsISO8601({ strict: true })
  timestamp: string;

  @IsIn(SEVERITIES)
  severity: Severity;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsString()
  @MaxLength(5000)
  description: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(253)
  assetHostname: string;

  /** A valid IP, or the exact word "unknown" when no host is known (D-44). */
  @ValidateIf(isKnownIp('assetIp'))
  @IsIP()
  assetIp: string;

  @ValidateIf(isKnownIp('sourceIp'))
  @IsIP()
  sourceIp: string;

  @IsArray()
  @ArrayMaxSize(20)
  @Matches(/^[a-z0-9-]{1,50}$/, { each: true })
  tags: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  userId: string;
}
