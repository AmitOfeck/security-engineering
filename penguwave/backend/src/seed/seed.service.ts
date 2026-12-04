import { readFile } from 'node:fs/promises';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { DataSource, type EntityManager, In } from 'typeorm';
import type { Environment } from '../config/environment.js';
import { hashPassword } from '../common/password.js';
import { EventTag } from '../events/event-tag.entity.js';
import { SecurityEvent } from '../events/event.entity.js';
import { ROLE_PERMISSIONS } from '../users/permissions.js';
import { RolePermission } from '../users/role-permission.entity.js';
import type { Role, UserStatus } from '../../../shared/types/index.js';
import { User } from '../users/user.entity.js';
import { SeedEventDto } from './seed-event.dto.js';

type PasswordVariable =
  | 'SEED_ADMIN_PASSWORD'
  | 'SEED_ANALYST_PASSWORD'
  | 'SEED_VIEWER_PASSWORD'
  | 'SEED_DISABLED_PASSWORD';

/** The seed users of D-19. Ids match the owners in the mock events (D-5). */
const SEED_USERS: {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  passwordVariable: PasswordVariable;
}[] = [
  {
    id: 'usr-001',
    email: 'admin@penguwave.io',
    role: 'admin',
    status: 'active',
    passwordVariable: 'SEED_ADMIN_PASSWORD',
  },
  {
    id: 'usr-002',
    email: 'analyst@penguwave.io',
    role: 'analyst',
    status: 'active',
    passwordVariable: 'SEED_ANALYST_PASSWORD',
  },
  {
    id: 'usr-003',
    email: 'viewer@penguwave.io',
    role: 'viewer',
    status: 'active',
    passwordVariable: 'SEED_VIEWER_PASSWORD',
  },
  {
    id: 'usr-004',
    email: 'disabled@penguwave.io',
    role: 'analyst',
    status: 'disabled',
    passwordVariable: 'SEED_DISABLED_PASSWORD',
  },
];

/**
 * Seeds the database on every start, after migrations (D-31). Insert-only: it
 * creates what is missing and never changes existing rows (D-26); users are
 * created on the first start only (D-102). Everything
 * runs in one transaction, so a failure writes nothing and stops startup.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Seed');

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.run(this.config.get('SEED_EVENTS_FILE', { infer: true }));
  }

  async run(eventsFile: string): Promise<void> {
    const events = await readEventsFile(eventsFile);
    await this.dataSource.transaction(async (manager) => {
      const permissions = await seedPermissions(manager);
      const added = await seedEvents(manager, events);
      const users = await this.seedUsers(manager);
      this.logger.log({
        seed: 'done',
        permissionsAdded: permissions,
        eventsAdded: added,
        usersAdded: users,
      });
    });
  }

  /**
   * Creates the seed users on the first start only, while the users table is
   * empty (D-102). After that, users are managed through the API: a deleted
   * seed user stays deleted, and its email may be reused. The table cannot
   * become empty again through the API, because one active admin always
   * remains (D-95). The passwords' length was already checked with the rest
   * of the configuration (D-17, D-32).
   */
  private async seedUsers(manager: EntityManager): Promise<number> {
    const repo = manager.getRepository(User);
    if ((await repo.count()) > 0) {
      return 0;
    }
    let added = 0;
    for (const { passwordVariable, ...user } of SEED_USERS) {
      const password = this.config.get(passwordVariable, { infer: true });
      if (!password) {
        throw new Error(
          `${passwordVariable} is required to create seed user ${user.id}`,
        );
      }
      const now = new Date().toISOString();
      await repo.insert({
        ...user,
        passwordHash: await hashPassword(password),
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }
    return added;
  }
}

async function seedPermissions(manager: EntityManager): Promise<number> {
  const repo = manager.getRepository(RolePermission);
  const wanted = Object.entries(ROLE_PERMISSIONS).flatMap(
    ([role, permissions]) =>
      permissions.map((permission) => ({ role, permission })),
  );
  let added = 0;
  for (const row of wanted) {
    if (!(await repo.existsBy(row))) {
      await repo.insert(row);
      added++;
    }
  }
  return added;
}

async function seedEvents(
  manager: EntityManager,
  events: SeedEventDto[],
): Promise<number> {
  const repo = manager.getRepository(SecurityEvent);
  const existing = new Set(
    (
      await repo.find({
        select: { id: true },
        where: { id: In(events.map((e) => e.id)) },
      })
    ).map((e) => e.id),
  );
  const missing = events.filter((e) => !existing.has(e.id));
  for (const { tags, ...event } of missing) {
    await repo.insert({
      ...event,
      timestamp: new Date(event.timestamp).toISOString(),
    });
    if (tags.length > 0) {
      await manager
        .getRepository(EventTag)
        .insert([...new Set(tags)].map((tag) => ({ eventId: event.id, tag })));
    }
  }
  return missing.length;
}

/** Reads and validates the whole file before anything is written. */
async function readEventsFile(path: string): Promise<SeedEventDto[]> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, 'utf8'));
  } catch {
    throw new Error(`Seed events file ${path} cannot be read as JSON`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`Seed events file ${path} must contain a JSON array`);
  }
  const ids = new Set<string>();
  return parsed.map((record: unknown, index) => {
    const event = plainToInstance(SeedEventDto, record);
    const errors = validateSync(event, {
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    });
    if (errors.length > 0) {
      const problems = errors.flatMap((e) =>
        Object.values(e.constraints ?? {}),
      );
      throw new Error(
        `Seed events file ${path}, record ${index}: ${problems.join('; ')}`,
      );
    }
    if (ids.has(event.id)) {
      throw new Error(
        `Seed events file ${path}, record ${index}: duplicate id`,
      );
    }
    ids.add(event.id);
    return event;
  });
}
