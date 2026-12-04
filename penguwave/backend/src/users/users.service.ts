import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { hashPassword } from '../common/password.js';
import { SecurityLogService } from '../common/security-log.service.js';
import { isUniqueViolation } from '../database/unique-violation.js';
import type { CreateUserDto } from './create-user.dto.js';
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
    private readonly securityLog: SecurityLogService,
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

  /** Every user, in a fixed order on both databases (D-98, D-87). */
  list(): Promise<User[]> {
    return this.users.find({ order: { email: 'ASC', id: 'ASC' } });
  }

  /**
   * Creates an active user with a random id (D-20), a lowercased email
   * (D-4) and an argon2id hash of the password (D-17). The unique
   * constraint decides whether the email is taken, so two racing creates
   * give one user and one 409, never a 500 (D-99). The password never
   * leaves this method; the log carries only ids and the new role (D-96).
   */
  async create(
    actorId: string,
    input: CreateUserDto,
    ip: string | null,
  ): Promise<User> {
    const now = new Date().toISOString();
    const user: User = {
      id: randomUUID(),
      email: input.email.toLowerCase(),
      passwordHash: await hashPassword(input.password),
      role: input.role,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    try {
      await this.users.insert(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already exists');
      }
      throw error;
    }
    this.securityLog.log({
      event: 'user.create',
      actorId,
      targetId: user.id,
      ip,
      result: 'success',
      changes: { role: user.role, status: user.status },
    });
    return user;
  }
}
