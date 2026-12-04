import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RefreshToken } from '../src/auth/entities/refresh-token.entity.js';
import { EventTag } from '../src/events/event-tag.entity.js';
import { SecurityEvent } from '../src/events/event.entity.js';
import { User } from '../src/users/user.entity.js';
import { createTestApp } from './test-app.js';

const now = '2026-01-01T00:00:00.000Z';

describe('Database schema (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  it('AC-25: runs on the database chosen by DB_TYPE', () => {
    const expected =
      process.env.DB_TYPE === 'postgres' ? 'postgres' : 'better-sqlite3';
    expect(db.options.type).toBe(expected);
  });

  it('AC-3: the migration creates all five tables, with synchronize off', async () => {
    expect(db.options.synchronize).toBe(false);
    const runner = db.createQueryRunner();
    try {
      for (const table of [
        'users',
        'role_permissions',
        'events',
        'event_tags',
        'refresh_tokens',
      ]) {
        expect(await runner.hasTable(table)).toBe(true);
      }
    } finally {
      await runner.release();
    }
    expect(await db.showMigrations()).toBe(false); // nothing pending
  });

  it('AC-50: refresh tokens carry a required session expiry (D-61)', async () => {
    const runner = db.createQueryRunner();
    try {
      const table = await runner.getTable('refresh_tokens');
      const column = table?.findColumnByName('sessionExpiresAt');
      expect(column).toBeDefined();
      expect(column?.isNullable).toBe(false);
    } finally {
      await runner.release();
    }
  });

  it('AC-12: deleting a user deletes their refresh tokens but keeps their events', async () => {
    await db.getRepository(User).insert({
      id: 'usr-test',
      email: 'test@penguwave.io',
      passwordHash: 'not-a-real-hash',
      role: 'analyst',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    await db.getRepository(RefreshToken).insert({
      id: '00000000-0000-4000-8000-000000000001',
      userId: 'usr-test',
      familyId: '00000000-0000-4000-8000-000000000002',
      tokenHash: 'hash-1',
      expiresAt: now,
      sessionExpiresAt: now,
      revokedAt: null,
      createdAt: now,
    });
    await db.getRepository(SecurityEvent).insert({
      id: 'evt-test-owned',
      userId: 'usr-test',
      timestamp: now,
      severity: 'LOW',
      title: 'Owned event',
      description: 'Belongs to usr-test',
      assetHostname: 'host',
      assetIp: '10.0.0.1',
      sourceIp: '10.0.0.2',
    });

    await db.getRepository(User).delete({ id: 'usr-test' });

    expect(
      await db.getRepository(RefreshToken).countBy({ userId: 'usr-test' }),
    ).toBe(0);
    expect(
      await db.getRepository(SecurityEvent).countBy({ id: 'evt-test-owned' }),
    ).toBe(1);
  });

  it('AC-12: deleting an event deletes its tags', async () => {
    await db.getRepository(SecurityEvent).insert({
      id: 'evt-test-tags',
      userId: 'usr-x',
      timestamp: now,
      severity: 'HIGH',
      title: 'Tagged event',
      description: 'Has tags',
      assetHostname: 'host',
      assetIp: '10.0.0.1',
      sourceIp: '10.0.0.2',
    });
    await db.getRepository(EventTag).insert([
      { eventId: 'evt-test-tags', tag: 'network' },
      { eventId: 'evt-test-tags', tag: 'endpoint' },
    ]);

    await db.getRepository(SecurityEvent).delete({ id: 'evt-test-tags' });

    expect(
      await db.getRepository(EventTag).countBy({ eventId: 'evt-test-tags' }),
    ).toBe(0);
  });

  it('AC-12: a tag cannot point to an event that does not exist', async () => {
    await expect(
      db.getRepository(EventTag).insert({ eventId: 'evt-missing', tag: 'x' }),
    ).rejects.toThrow();
  });
});
