import { Entity, PrimaryColumn } from 'typeorm';

/** Which permissions each role has. Data, not code (D-6). */
@Entity('role_permissions')
export class RolePermission {
  @PrimaryColumn({ type: 'varchar', length: 16 })
  role: string;

  @PrimaryColumn({ type: 'varchar', length: 64 })
  permission: string;
}
