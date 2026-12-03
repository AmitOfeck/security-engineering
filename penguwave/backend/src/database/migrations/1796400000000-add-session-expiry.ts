import {
  type MigrationInterface,
  type QueryRunner,
  TableColumn,
} from 'typeorm';

/**
 * Adds the session's absolute expiry to every refresh token (D-61). Each
 * rotated token copies it, so a session ends 8 hours after login however
 * often it is refreshed. Written with the schema API so it runs on SQLite
 * and Postgres alike (D-1).
 */
export class AddSessionExpiry1796400000000 implements MigrationInterface {
  name = 'AddSessionExpiry1796400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // No refresh token can exist yet: none was issued before this spec.
    // Clearing the table lets the new column be required without a default.
    await queryRunner.clearTable('refresh_tokens');
    await queryRunner.addColumn(
      'refresh_tokens',
      new TableColumn({
        name: 'sessionExpiresAt',
        type: 'varchar',
        length: '24',
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('refresh_tokens', 'sessionExpiresAt');
  }
}
