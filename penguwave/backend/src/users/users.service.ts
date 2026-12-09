import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type {
  DeleteQueryBuilder,
  Repository,
  UpdateQueryBuilder,
} from 'typeorm';
import { hashPassword } from '../common/password.js';
import { normalizeEmail } from '../common/email.js';
import { SecurityLogService } from '../common/security-log.service.js';
import { isUniqueViolation } from '../database/unique-violation.js';
import { RefreshTokenService } from '../sessions/refresh-token.service.js';
import type { CreateUserDto } from './create-user.dto.js';
import type { UpdateUserDto } from './update-user.dto.js';
import { RolePermission } from './role-permission.entity.js';
import {
  isPermission,
  type Permission,
  type Role,
  type UserStatus,
} from '../../../shared/types/index.js';
import { User } from './user.entity.js';

/**
 * The one owner of user data (D-72). Other modules read and, from spec 4,
 * change users only through this service; none of them registers the
 * `User` entity or reads the `users` table itself (D-76).
 */
@Injectable()
export class UsersService {
  /** The tail of the chain that `serialized` appends to. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RolePermission)
    private readonly rolePermissions: Repository<RolePermission>,
    private readonly securityLog: SecurityLogService,
    private readonly sessions: RefreshTokenService,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  /** Emails are stored in normal form (D-4, D-139). The result carries the hash: only login uses it. */
  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email: normalizeEmail(email) });
  }

  /**
   * The permissions of a role, read from `role_permissions` on every call.
   * Nothing is cached, so a change applies to the next login, refresh or
   * admin request; other routes use the permissions in the access token.
   * Strings that are not known permissions are dropped, so a typo in the
   * table can only take access away, never grant it.
   */
  async permissionsOf(role: string): Promise<Permission[]> {
    const rows = await this.rolePermissions.findBy({ role });
    return rows.map((row) => row.permission).filter(isPermission);
  }

  /** Every user, in a fixed order on both databases (D-99, D-87). */
  list(): Promise<User[]> {
    return this.users.find({ order: { email: 'ASC', id: 'ASC' } });
  }

  /**
   * Creates an active user with a random id (D-20), an email in normal form
   * (D-4, D-139) and an argon2id hash of the password (D-17). The unique
   * constraint decides whether the email is taken, so two racing creates
   * give one user and one 409, never a 500 (D-100). The password never
   * leaves this method; the log carries only ids and the new role (D-97).
   */
  async create(
    actorId: string,
    input: CreateUserDto,
    ip: string | null,
  ): Promise<User> {
    const now = new Date().toISOString();
    const user: User = {
      id: randomUUID(),
      email: normalizeEmail(input.email),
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

  /**
   * Changes a user's role or status. Refused for the caller's own account
   * (D-15), and refused with 409 when it would take `users:manage` from
   * the last active user holding it (D-94). Disabling ends every session
   * of the user (D-93). A role change applies at once on admin routes, which
   * read permissions from the database; other routes trust the access token
   * until it expires, at most 15 minutes later (D-150).
   */
  update(
    actorId: string,
    id: string,
    input: UpdateUserDto,
    ip: string | null,
  ): Promise<User> {
    return this.serialized(() => this.applyUpdate(actorId, id, input, ip));
  }

  /**
   * Deletes a user. Refused for the caller's own account (D-15) and for the
   * last active user holding `users:manage` (D-94). Their refresh tokens go
   * with them (`ON DELETE CASCADE`); their events stay, visible to admins
   * only, and their id is never reused (D-20).
   */
  remove(actorId: string, id: string, ip: string | null): Promise<void> {
    return this.serialized(() => this.applyRemove(actorId, id, ip));
  }

  /**
   * Runs changes that can remove an admin one at a time. The conditional
   * statement alone is not enough on Postgres: under READ COMMITTED two
   * admins removing each other each see the other as still active and
   * both succeed. One chain per process, so this holds for a single
   * instance only (D-95); a failure releases the chain for the next call.
   */
  private serialized<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async applyUpdate(
    actorId: string,
    id: string,
    input: UpdateUserDto,
    ip: string | null,
  ): Promise<User> {
    const target = await this.findTarget(id);
    if (target.id === actorId) {
      this.logRefused('user.update', actorId, id, ip);
      throw new BadRequestException(
        'You cannot change your own role or status',
      );
    }
    const next = {
      role: input.role ?? target.role,
      status: input.status ?? target.status,
    };
    const changes: { role?: Role; status?: UserStatus } = {};
    if (next.role !== target.role) changes.role = next.role;
    if (next.status !== target.status) changes.status = next.status;
    const set = { ...next, updatedAt: new Date().toISOString() };

    const guarded =
      (await this.isActiveManager(target)) &&
      !(await this.isActiveManager(next));
    const query = this.users
      .createQueryBuilder()
      .update(User)
      .set(set)
      .where('id = :id', { id });
    if (guarded) {
      this.requireOtherActiveManager(query, id);
    }
    await this.applyOrRefuse(
      (await query.execute()).affected,
      guarded,
      'user.update',
      actorId,
      id,
      ip,
    );
    if (next.status === 'disabled') {
      await this.sessions.revokeAllForUser(id);
    }
    this.securityLog.log({
      event: 'user.update',
      actorId,
      targetId: id,
      ip,
      result: 'success',
      changes,
    });
    return Object.assign(target, set);
  }

  private async applyRemove(
    actorId: string,
    id: string,
    ip: string | null,
  ): Promise<void> {
    const target = await this.findTarget(id);
    if (target.id === actorId) {
      this.logRefused('user.delete', actorId, id, ip);
      throw new BadRequestException('You cannot delete your own account');
    }
    const guarded = await this.isActiveManager(target);
    const query = this.users
      .createQueryBuilder()
      .delete()
      .from(User)
      .where('id = :id', { id });
    if (guarded) {
      this.requireOtherActiveManager(query, id);
    }
    await this.applyOrRefuse(
      (await query.execute()).affected,
      guarded,
      'user.delete',
      actorId,
      id,
      ip,
    );
    this.securityLog.log({
      event: 'user.delete',
      actorId,
      targetId: id,
      ip,
      result: 'success',
    });
  }

  private async findTarget(id: string): Promise<User> {
    const target = await this.users.findOneBy({ id });
    if (!target) {
      throw new NotFoundException('User not found');
    }
    return target;
  }

  /** Active, and the role grants `users:manage` right now (D-94). */
  private async isActiveManager(user: {
    role: string;
    status: string;
  }): Promise<boolean> {
    return (
      user.status === 'active' &&
      (await this.permissionsOf(user.role)).includes('users:manage')
    );
  }

  /**
   * The last-admin rule inside the same statement as the change: it
   * applies only while another active user holds `users:manage`. Check and
   * change are one atomic step, never a read followed by a write (D-95).
   */
  private requireOtherActiveManager(
    query: UpdateQueryBuilder<User> | DeleteQueryBuilder<User>,
    id: string,
  ): void {
    const otherManager = this.users
      .createQueryBuilder()
      .subQuery()
      .select('1')
      .from(User, 'manager')
      .innerJoin(RolePermission, 'rp', 'rp.role = manager.role')
      .where('rp.permission = :managePermission')
      .andWhere('manager.status = :activeStatus')
      .andWhere('manager.id <> :id')
      .getQuery();
    query.andWhere(`EXISTS ${otherManager}`, {
      id,
      managePermission: 'users:manage' satisfies Permission,
      activeStatus: 'active' satisfies UserStatus,
    });
  }

  /** No row changed: the user vanished meanwhile (404) or the rule refused (409). */
  private async applyOrRefuse(
    affected: number | null | undefined,
    guarded: boolean,
    event: 'user.update' | 'user.delete',
    actorId: string,
    id: string,
    ip: string | null,
  ): Promise<void> {
    if (affected === 1) {
      return;
    }
    if (!guarded || !(await this.users.existsBy({ id }))) {
      throw new NotFoundException('User not found');
    }
    this.logRefused(event, actorId, id, ip);
    throw new ConflictException('At least one active admin must remain');
  }

  private logRefused(
    event: 'user.update' | 'user.delete',
    actorId: string,
    targetId: string,
    ip: string | null,
  ): void {
    this.securityLog.log({ event, actorId, targetId, ip, result: 'denied' });
  }
}
