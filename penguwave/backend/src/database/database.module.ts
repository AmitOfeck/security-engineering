import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { DataSourceOptions } from 'typeorm';
import { RefreshToken } from '../sessions/refresh-token.entity.js';
import type { Environment } from '../config/environment.js';
import { EventTag } from '../events/event-tag.entity.js';
import { SecurityEvent } from '../events/event.entity.js';
import { RolePermission } from '../users/role-permission.entity.js';
import { User } from '../users/user.entity.js';
import { InitialSchema1796300000000 } from './migrations/1796300000000-initial-schema.js';
import { AddSessionExpiry1796400000000 } from './migrations/1796400000000-add-session-expiry.js';

export const ENTITIES = [
  User,
  RolePermission,
  SecurityEvent,
  EventTag,
  RefreshToken,
];

/**
 * The only place that knows which database is used (D-1). Everything else
 * works through repositories. The schema comes only from migrations, which
 * run on every start (D-31); synchronize is never used.
 */
export type DatabaseSettings = Pick<
  Environment,
  | 'DB_TYPE'
  | 'DB_PATH'
  | 'DB_HOST'
  | 'DB_PORT'
  | 'DB_USER'
  | 'DB_PASSWORD'
  | 'DB_NAME'
  | 'DB_SSL'
>;

export function dataSourceOptions(env: DatabaseSettings): DataSourceOptions {
  const common = {
    entities: ENTITIES,
    migrations: [InitialSchema1796300000000, AddSessionExpiry1796400000000],
    migrationsRun: true,
    synchronize: false,
    logging: false,
  };

  if (env.DB_TYPE === 'postgres') {
    return {
      ...common,
      type: 'postgres',
      host: env.DB_HOST,
      port: env.DB_PORT,
      username: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      // TLS with certificate verification against Node.js's trusted CAs; a
      // private CA can be added with NODE_EXTRA_CA_CERTS.
      ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
    };
  }

  const path = env.DB_PATH ?? '';
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  return { ...common, type: 'better-sqlite3', database: path };
}

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) =>
        dataSourceOptions({
          DB_TYPE: config.get('DB_TYPE', { infer: true }),
          DB_PATH: config.get('DB_PATH', { infer: true }),
          DB_HOST: config.get('DB_HOST', { infer: true }),
          DB_PORT: config.get('DB_PORT', { infer: true }),
          DB_USER: config.get('DB_USER', { infer: true }),
          DB_PASSWORD: config.get('DB_PASSWORD', { infer: true }),
          DB_NAME: config.get('DB_NAME', { infer: true }),
          DB_SSL: config.get('DB_SSL', { infer: true }),
        }),
    }),
  ],
})
export class DatabaseModule {}
