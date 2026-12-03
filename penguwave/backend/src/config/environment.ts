import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

const DB_TYPES = ['sqlite', 'postgres'] as const;
export type DbType = (typeof DB_TYPES)[number];

const KNOWN_VARIABLES = new Set([
  'PORT',
  'DB_TYPE',
  'DB_PATH',
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
  'SEED_EVENTS_FILE',
  'SEED_ADMIN_PASSWORD',
  'SEED_ANALYST_PASSWORD',
  'SEED_VIEWER_PASSWORD',
  'SEED_DISABLED_PASSWORD',
]);

const isSqlite = (env: Environment) => env.DB_TYPE === 'sqlite';
const isPostgres = (env: Environment) => env.DB_TYPE === 'postgres';

/**
 * Every environment variable the backend reads. Validated once at startup;
 * an invalid or missing value stops the app (fail fast). Secrets have no
 * defaults. See backend/.env.example.
 */
export class Environment {
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3001;

  @IsIn(DB_TYPES)
  DB_TYPE: DbType;

  @ValidateIf(isSqlite)
  @IsString()
  @IsNotEmpty()
  DB_PATH?: string;

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  DB_HOST?: string;

  @ValidateIf(isPostgres)
  @IsInt()
  @Min(1)
  @Max(65535)
  DB_PORT?: number;

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  DB_USER?: string;

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  DB_PASSWORD?: string;

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  DB_NAME?: string;

  @IsString()
  @IsNotEmpty()
  SEED_EVENTS_FILE: string = '../frontend/data/mock_events.json';

  // Seed passwords are optional here: the seed requires one only when it
  // creates that user (D-26). When present they must meet D-17.
  @IsOptional()
  @IsString()
  @Length(12, 128)
  SEED_ADMIN_PASSWORD?: string;

  @IsOptional()
  @IsString()
  @Length(12, 128)
  SEED_ANALYST_PASSWORD?: string;

  @IsOptional()
  @IsString()
  @Length(12, 128)
  SEED_VIEWER_PASSWORD?: string;

  @IsOptional()
  @IsString()
  @Length(12, 128)
  SEED_DISABLED_PASSWORD?: string;
}

/**
 * Validates raw environment variables. Error messages name the variable and
 * the rule, never the value, so secrets cannot end up in startup logs.
 */
export function validateEnvironment(raw: Record<string, unknown>): Environment {
  // Only our variables are validated and served; the rest of process.env is ignored.
  const input = Object.fromEntries(
    Object.entries(raw).filter(
      ([key, value]) => KNOWN_VARIABLES.has(key) && value !== '',
    ),
  );
  const env = plainToInstance(Environment, input, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(env);
  if (errors.length > 0) {
    const messages = errors.flatMap((e) => Object.values(e.constraints ?? {}));
    throw new Error(`Invalid configuration: ${messages.join('; ')}`);
  }
  return env;
}
