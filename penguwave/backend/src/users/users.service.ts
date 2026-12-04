import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { isPermission, type Permission } from './permissions.js';
import { RolePermission } from './role-permission.entity.js';
import { User } from './user.entity.js';

/**
 * The one owner of user data (D-72). Other modules read and, from spec 4,
 * change users only through this service; none of them registers the
 * `User` entity or reads the `users` table itself (D-76).
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RolePermission)
    private readonly rolePermissions: Repository<RolePermission>,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  /** Emails are stored lowercased (D-4). The result carries the hash: only login uses it. */
  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email: email.toLowerCase() });
  }

  /**
   * The permissions of a role, read from `role_permissions` on every call:
   * nothing is cached, so a change applies to the next request (D-82).
   * Strings that are not known permissions are dropped, so a typo in the
   * table can only take access away, never grant it.
   */
  async permissionsOf(role: string): Promise<Permission[]> {
    const rows = await this.rolePermissions.findBy({ role });
    return rows.map((row) => row.permission).filter(isPermission);
  }
}
