import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventTag } from '../src/events/event-tag.entity.js';
import { SecurityEvent } from '../src/events/event.entity.js';
import { RolePermission } from '../src/users/role-permission.entity.js';
import { SeedService } from '../src/seed/seed.service.js';
import { createTestApp } from './test-app.js';

const mockFile = '../frontend/data/mock_events.json';

const validRecord = {
  id: 'evt-new-1',
  timestamp: '2025-03-01T10:00:00Z',
  severity: 'LOW',
  title: 'New event',
  description: 'A valid event',
  assetHostname: 'host.penguwave.internal',
  assetIp: '10.0.0.1',
  sourceIp: '10.0.0.2',
  tags: ['network'],
  userId: 'usr-002',
};

async function fileWith(records: unknown[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'penguwave-seed-'));
  const path = join(dir, 'events.json');
  await writeFile(path, JSON.stringify(records));
  return path;
}

describe('Seed: permissions and events (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let seed: SeedService;

  beforeAll(async () => {
    app = await createTestApp(); // seeds from the mock file on bootstrap
    db = app.get(DataSource);
    seed = app.get(SeedService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function counts() {
    return {
      events: await db.getRepository(SecurityEvent).count(),
      tags: await db.getRepository(EventTag).count(),
      permissions: await db.getRepository(RolePermission).count(),
    };
  }

  it('AC-4: seeds 50 events, 151 tags and the role permissions', async () => {
    expect(await counts()).toEqual({ events: 50, tags: 151, permissions: 4 });
    const rows = await db
      .getRepository(RolePermission)
      .find({ order: { role: 'ASC', permission: 'ASC' } });
    expect(rows.map((r) => `${r.role}:${r.permission}`)).toEqual([
      'admin:events:read:all',
      'admin:users:manage',
      'analyst:events:read:own',
      'viewer:events:read:own',
    ]);
  });

  it('AC-4: keeps the owner of each event (D-19)', async () => {
    const repo = db.getRepository(SecurityEvent);
    expect(await repo.countBy({ userId: 'usr-001' })).toBe(21);
    expect(await repo.countBy({ userId: 'usr-002' })).toBe(17);
    expect(await repo.countBy({ userId: 'usr-003' })).toBe(12);
  });

  it('AC-11: stores every timestamp in toISOString() format', async () => {
    const events = await db.getRepository(SecurityEvent).find();
    for (const event of events) {
      expect(event.timestamp).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    }
    const first = await db
      .getRepository(SecurityEvent)
      .findOneByOrFail({ id: 'evt-001' });
    expect(first.timestamp).toBe('2025-02-18T14:32:01.000Z');
  });

  it('AC-5: running the seed again adds nothing', async () => {
    const before = await counts();
    await seed.run(mockFile);
    expect(await counts()).toEqual(before);
  });

  it('AC-5: the seed never overwrites an existing event', async () => {
    await db
      .getRepository(SecurityEvent)
      .update({ id: 'evt-001' }, { title: 'Changed by an admin' });
    await seed.run(mockFile);
    const event = await db
      .getRepository(SecurityEvent)
      .findOneByOrFail({ id: 'evt-001' });
    expect(event.title).toBe('Changed by an admin');
  });

  it('AC-10: accepts the word "unknown" as an IP and stores it unchanged (D-44)', async () => {
    const event = await db
      .getRepository(SecurityEvent)
      .findOneByOrFail({ id: 'evt-024' });
    expect(event.assetIp).toBe('unknown');
    expect(event.sourceIp).toBe('unknown');
  });

  const invalidCases: [string, Record<string, unknown>][] = [
    ['bad severity', { severity: 'CRITICAL' }],
    ['unknown key', { ownerEmail: 'x@penguwave.io' }],
    ['invalid IP', { sourceIp: '999.1.1.1' }],
    ['non-IP word other than "unknown"', { assetIp: 'Unknown host' }],
    ['invalid tag', { tags: ['<script>'] }],
    ['missing field', { title: undefined }],
  ];

  it.each(invalidCases)(
    'AC-10: an events file with one record with a %s fails and writes nothing',
    async (_name, change) => {
      const bad = { ...validRecord, id: 'evt-new-bad', ...change };
      const path = await fileWith([validRecord, bad]);
      const before = await counts();

      await expect(seed.run(path)).rejects.toThrow(/record 1/);

      expect(await counts()).toEqual(before);
      expect(
        await db.getRepository(SecurityEvent).countBy({ id: 'evt-new-1' }),
      ).toBe(0);
    },
  );

  it('AC-10: a file that is not a JSON array fails', async () => {
    const path = await fileWith([]);
    await writeFile(path, '{"not":"an array"}');
    await expect(seed.run(path)).rejects.toThrow(/JSON array/);
  });

  it('AC-10: the error names the rule but does not print field values', async () => {
    const path = await fileWith([{ ...validRecord, title: 't'.repeat(201) }]);
    await expect(seed.run(path)).rejects.toThrow(/title must be shorter/);
    await expect(seed.run(path)).rejects.not.toThrow(/tttttttt/);
  });
});
