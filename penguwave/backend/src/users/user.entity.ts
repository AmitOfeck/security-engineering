import { Column, Entity, PrimaryColumn } from 'typeorm';

export const ROLES = ['admin', 'analyst', 'viewer'] as const;
export type Role = (typeof ROLES)[number];
export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** Portable types only (D-1): string id, string enums, ISO-8601 timestamps (D-28). */
@Entity('users')
export class User {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id: string;

  /** Stored lowercased (D-4). */
  @Column({ type: 'varchar', length: 254, unique: true })
  email: string;

  /** argon2id hash. Never returned by the API (C-5.5). */
  @Column({ type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ type: 'varchar', length: 16 })
  role: Role;

  @Column({ type: 'varchar', length: 16 })
  status: UserStatus;

  @Column({ type: 'varchar', length: 24 })
  createdAt: string;

  @Column({ type: 'varchar', length: 24 })
  updatedAt: string;
}
