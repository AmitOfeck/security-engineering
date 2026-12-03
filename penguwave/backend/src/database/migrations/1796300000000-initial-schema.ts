import { type MigrationInterface, type QueryRunner, Table } from 'typeorm';

const id = (length: number) => ({ type: 'varchar', length: String(length) });
const timestamp = { type: 'varchar', length: '24' };

/**
 * The initial schema, written with TypeORM's schema API instead of SQL so the
 * same migration runs on SQLite and Postgres (D-1). Types are portable:
 * strings for ids, enums and ISO-8601 timestamps (D-28).
 */
export class InitialSchema1796300000000 implements MigrationInterface {
  name = 'InitialSchema1796300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'users',
        columns: [
          { name: 'id', ...id(64), isPrimary: true },
          { name: 'email', ...id(254), isUnique: true },
          { name: 'passwordHash', ...id(255) },
          { name: 'role', ...id(16) },
          { name: 'status', ...id(16) },
          { name: 'createdAt', ...timestamp },
          { name: 'updatedAt', ...timestamp },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'role_permissions',
        columns: [
          { name: 'role', ...id(16), isPrimary: true },
          { name: 'permission', ...id(64), isPrimary: true },
        ],
      }),
    );

    // No foreign key on userId: events outlive their owner (D-20).
    await queryRunner.createTable(
      new Table({
        name: 'events',
        columns: [
          { name: 'id', ...id(64), isPrimary: true },
          { name: 'userId', ...id(64) },
          { name: 'timestamp', ...timestamp },
          { name: 'severity', ...id(8) },
          { name: 'title', ...id(200) },
          { name: 'description', type: 'text' },
          { name: 'assetHostname', ...id(253) },
          { name: 'assetIp', ...id(45) },
          { name: 'sourceIp', ...id(45) },
        ],
        indices: [
          { name: 'IDX_events_userId', columnNames: ['userId'] },
          { name: 'IDX_events_timestamp', columnNames: ['timestamp'] },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'event_tags',
        columns: [
          { name: 'eventId', ...id(64), isPrimary: true },
          { name: 'tag', ...id(50), isPrimary: true },
        ],
        indices: [{ name: 'IDX_event_tags_tag', columnNames: ['tag'] }],
        foreignKeys: [
          {
            name: 'FK_event_tags_event',
            columnNames: ['eventId'],
            referencedTableName: 'events',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'refresh_tokens',
        columns: [
          { name: 'id', ...id(36), isPrimary: true },
          { name: 'userId', ...id(64) },
          { name: 'familyId', ...id(36) },
          { name: 'tokenHash', ...id(128), isUnique: true },
          { name: 'expiresAt', ...timestamp },
          { name: 'revokedAt', ...timestamp, isNullable: true },
          { name: 'createdAt', ...timestamp },
        ],
        indices: [
          { name: 'IDX_refresh_tokens_userId', columnNames: ['userId'] },
          { name: 'IDX_refresh_tokens_familyId', columnNames: ['familyId'] },
        ],
        foreignKeys: [
          {
            name: 'FK_refresh_tokens_user',
            columnNames: ['userId'],
            referencedTableName: 'users',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          },
        ],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('refresh_tokens');
    await queryRunner.dropTable('event_tags');
    await queryRunner.dropTable('events');
    await queryRunner.dropTable('role_permissions');
    await queryRunner.dropTable('users');
  }
}
