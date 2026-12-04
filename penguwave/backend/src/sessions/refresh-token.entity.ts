import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A refresh token, stored only as a SHA-256 hash (D-3). Tokens of one login
 * share a `familyId`: the session (D-61, D-64). Deleted with its user (D-20)
 * by the foreign key in the migration. `userId` is the users module's id;
 * there is no TypeORM relation to its entity (D-72, D-76, D-81).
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

  /** End of the whole session, copied on every rotation (D-61). */
  @Column({ type: 'varchar', length: 24 })
  sessionExpiresAt: string;

  @Column({ type: 'varchar', length: 24 })
  createdAt: string;
}
