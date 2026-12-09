import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A refresh token, stored only as a SHA-256 hash. Tokens of one login
 * share a `familyId`: the session. Deleted with its user
 * by the foreign key in the migration. `userId` is the users module's id;
 * there is no TypeORM relation to its entity.
 */
@Entity('refresh_tokens')
export class RefreshToken {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  userId: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  familyId: string;

  @Column({ type: 'varchar', length: 128, unique: true })
  tokenHash: string;

  @Column({ type: 'varchar', length: 24 })
  expiresAt: string;

  @Column({ type: 'varchar', length: 24, nullable: true })
  revokedAt: string | null;

  /** End of the whole session, copied on every rotation. */
  @Column({ type: 'varchar', length: 24 })
  sessionExpiresAt: string;

  @Column({ type: 'varchar', length: 24 })
  createdAt: string;
}
