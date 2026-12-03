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
import { EventTag } from '../events/event-tag.entity.js';
import { SecurityEvent } from '../events/event.entity.js';
import { ROLE_PERMISSIONS } from '../users/permissions.js';
import { RolePermission } from '../users/role-permission.entity.js';
import { SeedEventDto } from './seed-event.dto.js';

/**
 * Seeds the database on every start, after migrations (D-31). Insert-only: it
 * creates what is missing and never changes existing rows (D-26). Everything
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
      this.logger.log({
        seed: 'done',
        permissionsAdded: permissions,
        eventsAdded: added,
      });
    });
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
