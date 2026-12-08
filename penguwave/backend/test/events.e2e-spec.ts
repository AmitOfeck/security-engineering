import request from 'supertest';
import { DataSource } from 'typeorm';
import { EventTag } from '../src/events/event-tag.entity.js';
import { SecurityEvent } from '../src/events/event.entity.js';
import { RolePermission } from '../src/users/role-permission.entity.js';
import { User } from '../src/users/user.entity.js';
import {
  USERS,
  accessToken,
  expectLogFreeOf,
  login,
  me,
  nextIp,
  securityEvents,
} from './auth-helpers.js';
import { CapturingLogger, createTestApp } from './test-app.js';

/** Owners in the seed (D-19): admin 21 events, analyst 17, viewer 12. */
const OWNER = { admin: 'usr-001', analyst: 'usr-002', viewer: 'usr-003' };
const NOT_FOUND = { error: 'Event not found' };
const FORBIDDEN = { error: 'Forbidden' };
const EVENT_KEYS = [
  'assetHostname',
  'assetIp',
  'description',
  'id',
  'severity',
  'sourceIp',
  'tags',
  'timestamp',
  'title',
].sort();
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

interface EventBody {
  id: string;
  timestamp: string;
  tags: string[];
  [key: string]: unknown;
}
interface PageBody {
  items: EventBody[];
  total: number;
  page: number;
  pageSize: number;
}

/** A booted app with its log, a database handle and request helpers. */
async function setup() {
  const logger = new CapturingLogger();
  const app = await createTestApp({ logger });
  const db = app.get(DataSource);
  const tokens: string[] = [];
  const token = async (user: { email: string; password: string }) => {
    const value = await accessToken(app, user);
    tokens.push(value);
    return value;
  };
  const get = (path: string, bearer?: string, ip = nextIp()) => {
    const req = request(app.getHttpServer())
      .get(path)
      .set('X-Forwarded-For', ip);
    return bearer ? req.set('Authorization', `Bearer ${bearer}`) : req;
  };
  /** The caller's own events straight from the database, newest first. */
  const ownedIds = async (userId: string) =>
    (
      await db.getRepository(SecurityEvent).find({
        select: { id: true },
        where: { userId },
        order: { timestamp: 'DESC', id: 'ASC' },
      })
    ).map((e) => e.id);
  const ownerOf = async (id: string) =>
    (await db.getRepository(SecurityEvent).findOneByOrFail({ id })).userId;
  return { app, db, logger, tokens, token, get, ownedIds, ownerOf };
}

type Setup = Awaited<ReturnType<typeof setup>>;

/** Spec 2 helper's style: a non-seed user for tests that disable or delete. */
async function addAnalyst(db: DataSource, email: string): Promise<string> {
  const { hashPassword } = await import('../src/common/password.js');
  const id = `usr-events-${email.split('@')[0]}`;
  const now = new Date().toISOString();
  await db.getRepository(User).insert({
    id,
    email,
    passwordHash: await hashPassword(TEST_PW),
    role: 'analyst',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  });
  return id;
}
const TEST_PW = 'test-only-events-user-pw';

function expectEventShape(event: EventBody): void {
  expect(Object.keys(event).sort()).toEqual(EVENT_KEYS);
  expect(event.timestamp).toMatch(ISO);
  expect(event.tags).toEqual([...event.tags].sort());
}

function expectErrorBody(body: unknown): void {
  expect(Object.keys(body as object)).toEqual(['error']);
  expect(typeof (body as { error: unknown }).error).toBe('string');
}

describe('Events: roles × endpoints (spec 3)', () => {
  let s: Setup;
  /** Events requested by someone who may not see them: must not reach the log. */
  const refused: string[] = [];

  beforeAll(async () => {
    s = await setup();
  });

  afterAll(async () => {
    const texts = await s.db
      .getRepository(SecurityEvent)
      .findBy(refused.map((id) => ({ id })));
    expectLogFreeOf(s.logger, [
      ...Object.values(USERS).map((u) => u.password),
      TEST_PW,
      ...s.tokens,
      ...texts.flatMap((e) => [e.title, e.description]),
    ]);
    await s.app.close();
  });

  it('AC-8: the admin lists all 50 events and reads any event by id', async () => {
    const admin = await s.token(USERS.admin);
    const { body } = await s.get('/api/events', admin).expect(200);
    expect(body).toHaveLength(50);
    for (const owner of Object.values(OWNER)) {
      const [id] = await s.ownedIds(owner);
      expect(
        (await s.get(`/api/events/${id}`, admin).expect(200)).body.id,
      ).toBe(id);
    }
  });

  it.each([
    ['analyst', OWNER.analyst, 17],
    ['viewer', OWNER.viewer, 12],
  ] as const)(
    'AC-9: the %s lists exactly their own events and reads one by id',
    async (role, owner, count) => {
      const token = await s.token(USERS[role]);
      const { body } = await s.get('/api/events', token).expect(200);
      const ids = (body as EventBody[]).map((e) => e.id);
      expect(ids).toHaveLength(count);
      expect(ids).toEqual(await s.ownedIds(owner));
      await s.get(`/api/events/${ids[0]}`, token).expect(200);
    },
  );

  it.each([
    ['analyst', OWNER.viewer],
    ['analyst', OWNER.admin],
    ['viewer', OWNER.analyst],
    ['viewer', OWNER.admin],
  ] as const)(
    'AC-10: the %s asking for an event of %s gets exactly what a missing id gets',
    async (role, otherOwner) => {
      const token = await s.token(USERS[role]);
      const [foreignId] = await s.ownedIds(otherOwner);
      refused.push(foreignId);
      const foreign = await s.get(`/api/events/${foreignId}`, token);
      const missing = await s.get('/api/events/evt-does-not-exist', token);
      for (const res of [foreign, missing]) {
        expect(res.status).toBe(404);
        expect(res.body).toEqual(NOT_FOUND);
      }
      expect(foreign.headers['content-type']).toBe(
        missing.headers['content-type'],
      );
      expect(foreign.headers['content-length']).toBe(
        missing.headers['content-length'],
      );
    },
  );

  it('AC-11: no token → 401 on both routes', async () => {
    for (const path of ['/api/events', '/api/events/evt-001']) {
      const res = await s.get(path).expect(401);
      expect(res.body).toEqual({ error: 'Authentication required' });
    }
  });

  it('AC-11: a user disabled or deleted after login keeps reading until the token expires, then cannot log in (D-150)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const disabledId = await addAnalyst(s.db, 'events-disabled@penguwave.io');
      const deletedId = await addAnalyst(s.db, 'events-deleted@penguwave.io');
      const disabled = await s.token({
        email: 'events-disabled@penguwave.io',
        password: TEST_PW,
      });
      const deleted = await s.token({
        email: 'events-deleted@penguwave.io',
        password: TEST_PW,
      });
      await s.db
        .getRepository(User)
        .update({ id: disabledId }, { status: 'disabled' });
      await s.db.getRepository(User).delete({ id: deletedId });
      for (const token of [disabled, deleted]) {
        await s.get('/api/events', token).expect(200);
      }
      vi.setSystemTime(Date.now() + 16 * 60_000);
      for (const token of [disabled, deleted]) {
        for (const path of ['/api/events', '/api/events/evt-001']) {
          expect((await s.get(path, token).expect(401)).body).toEqual({
            error: 'Authentication required',
          });
        }
      }
      await login(s.app, {
        email: 'events-disabled@penguwave.io',
        password: TEST_PW,
      }).expect(401);
    } finally {
      vi.useRealTimers();
    }
  });

  it('AC-12: without event permissions the viewer gets 403 on both routes, /me still works, and it is logged', async () => {
    const repo = s.db.getRepository(RolePermission);
    await repo.delete({ role: 'viewer' });
    try {
      // Permissions are put in the token at login (D-150).
      const viewer = await s.token(USERS.viewer);
      for (const path of ['/api/events', '/api/events/evt-001']) {
        expect((await s.get(path, viewer).expect(403)).body).toEqual(FORBIDDEN);
      }
      await s.get('/api/auth/me', viewer).expect(200);
      const denied = securityEvents(s.logger).filter(
        (e) => e.event === 'access.denied' && e.actorId === OWNER.viewer,
      );
      expect(denied.map((e) => e.targetId)).toEqual([
        'GET /api/events',
        'GET /api/events/:id',
      ]);
    } finally {
      await repo.insert({ role: 'viewer', permission: 'events:read:own' });
    }
  });

  it('AC-13: a role changed in the database applies from the next login or refresh (D-150)', async () => {
    const users = s.db.getRepository(User);
    await users.update({ id: OWNER.analyst }, { role: 'admin' });
    await users.update({ id: OWNER.admin }, { role: 'analyst' });
    try {
      const analyst = await s.token(USERS.analyst);
      const admin = await s.token(USERS.admin);
      expect(
        (await s.get('/api/events', analyst).expect(200)).body,
      ).toHaveLength(50);
      const { body } = await s.get('/api/events', admin).expect(200);
      expect((body as EventBody[]).map((e) => e.id)).toEqual(
        await s.ownedIds(OWNER.admin),
      );
    } finally {
      await users.update({ id: OWNER.analyst }, { role: 'analyst' });
      await users.update({ id: OWNER.admin }, { role: 'admin' });
    }
  });

  it('AC-13: a permission added to a role applies from the next login or refresh (D-150)', async () => {
    const repo = s.db.getRepository(RolePermission);
    await repo.insert({ role: 'viewer', permission: 'events:read:all' });
    try {
      const viewer = await s.token(USERS.viewer);
      expect(
        (await s.get('/api/events', viewer).expect(200)).body,
      ).toHaveLength(50);
    } finally {
      await repo.delete({ role: 'viewer', permission: 'events:read:all' });
    }
  });

  it('AC-14: an unknown permission string grants nothing', async () => {
    const repo = s.db.getRepository(RolePermission);
    await repo.delete({ role: 'viewer' });
    await repo.insert({ role: 'viewer', permission: 'events:read:any' });
    try {
      const viewer = await s.token(USERS.viewer);
      expect((await s.get('/api/events', viewer).expect(403)).body).toEqual(
        FORBIDDEN,
      );
    } finally {
      await repo.delete({ role: 'viewer' });
      await repo.insert({ role: 'viewer', permission: 'events:read:own' });
    }
  });

  it('AC-29: an id over 64 characters → 400; an unknown 64-character id → 404', async () => {
    const admin = await s.token(USERS.admin);
    const res = await s.get(`/api/events/${'a'.repeat(65)}`, admin).expect(400);
    expectErrorBody(res.body);
    expect(
      (await s.get(`/api/events/${'a'.repeat(64)}`, admin).expect(404)).body,
    ).toEqual(NOT_FOUND);
  });

  it('AC-33, AC-34: every event has exactly the contract keys, and by id equals the list item', async () => {
    const admin = await s.token(USERS.admin);
    const list = (await s.get('/api/events', admin).expect(200))
      .body as EventBody[];
    list.forEach(expectEventShape);
    expect(JSON.stringify(list)).not.toContain('userId');
    for (const item of list.slice(0, 5)) {
      const { body } = await s.get(`/api/events/${item.id}`, admin).expect(200);
      expectEventShape(body as EventBody);
      expect(body).toEqual(item);
    }
    const tagged = list.find((e) => e.tags.length > 1);
    const stored = await s.db
      .getRepository(EventTag)
      .findBy({ eventId: tagged?.id });
    expect(tagged?.tags).toEqual(stored.map((t) => t.tag).sort());
  });

  it('AC-35: by-id misses are logged the same for missing and foreign; reads and 400s are not logged', async () => {
    const analyst = await s.token(USERS.analyst);
    const [foreignId] = await s.ownedIds(OWNER.admin);
    refused.push(foreignId);
    const before = securityEvents(s.logger).length;
    await s.get('/api/events', analyst).expect(200);
    const [ownId] = await s.ownedIds(OWNER.analyst);
    await s.get(`/api/events/${ownId}`, analyst).expect(200);
    await s.get('/api/events?severity=nope', analyst).expect(400);
    expect(securityEvents(s.logger).slice(before)).toEqual([]);

    await s.get(`/api/events/${foreignId}`, analyst, '10.201.0.1').expect(404);
    await s.get('/api/events/evt-missing', analyst, '10.201.0.1').expect(404);
    const [foreign, missing] = securityEvents(s.logger).slice(before);
    const strip = ({
      time: _time,
      targetId: _target,
      ...rest
    }: Record<string, unknown>) => rest;
    expect(foreign).toMatchObject({
      event: 'events.not_found',
      actorId: OWNER.analyst,
      targetId: foreignId,
      ip: '10.201.0.1',
      result: 'denied',
    });
    expect(missing.targetId).toBe('evt-missing');
    expect(strip(foreign)).toEqual(strip(missing));
  });
});

describe('Events: the scope holds through every filter (spec 3)', () => {
  let s: Setup;

  beforeAll(async () => {
    s = await setup();
  });

  afterAll(async () => {
    expectLogFreeOf(s.logger, [
      ...Object.values(USERS).map((u) => u.password),
      ...s.tokens,
    ]);
    await s.app.close();
  });

  /** Tags per event, straight from the database. */
  const tagsOf = async (id: string) =>
    (await s.db.getRepository(EventTag).findBy({ eventId: id }))
      .map((t) => t.tag)
      .sort();

  it.each([
    ['analyst', OWNER.analyst],
    ['viewer', OWNER.viewer],
  ] as const)(
    'AC-16: for the %s, every filter returns only own events and the total counts only own events',
    async (role, owner) => {
      const token = await s.token(USERS[role]);
      const events = s.db.getRepository(SecurityEvent);
      for (const severity of ['HIGH', 'MEDIUM', 'LOW'] as const) {
        const { body } = await s
          .get(`/api/events?severity=${severity}&pageSize=100`, token)
          .expect(200);
        const page = body as PageBody;
        for (const item of page.items) {
          expect(await s.ownerOf(item.id)).toBe(owner);
        }
        expect(page.total).toBe(
          await events.countBy({ userId: owner, severity }),
        );
        expect(page.items).toHaveLength(page.total);
      }
      const { body } = await s
        .get('/api/events?tag=routine&page=1', token)
        .expect(200);
      const page = body as PageBody;
      const own = await s.ownedIds(owner);
      const withTag = [];
      for (const id of own) {
        if ((await tagsOf(id)).includes('routine')) withTag.push(id);
      }
      expect(page.items.map((e) => e.id)).toEqual(withTag);
      expect(page.total).toBe(withTag.length);
    },
  );

  it('AC-17: a tag only the admin’s events carry gives the analyst nothing, not even a count', async () => {
    const analyst = await s.token(USERS.analyst);
    const admin = await s.token(USERS.admin);
    expect(
      (await s.get('/api/events?tag=ransomware', analyst).expect(200)).body,
    ).toEqual([]);
    expect(
      (await s.get('/api/events?tag=ransomware&page=1', analyst).expect(200))
        .body,
    ).toEqual({ items: [], total: 0, page: 1, pageSize: 20 });
    const { body } = await s
      .get('/api/events?tag=ransomware', admin)
      .expect(200);
    expect((body as EventBody[]).length).toBeGreaterThan(0);
  });

  it('AC-18: paging through the analyst’s events returns each own event exactly once, in order', async () => {
    const analyst = await s.token(USERS.analyst);
    const seen: string[] = [];
    for (let page = 1; page <= 4; page++) {
      const { body } = await s
        .get(`/api/events?page=${page}&pageSize=5`, analyst)
        .expect(200);
      expect((body as PageBody).total).toBe(17);
      seen.push(...(body as PageBody).items.map((e) => e.id));
    }
    expect(seen).toEqual(await s.ownedIds(OWNER.analyst));
  });

  it('AC-19: a tag shared by several owners returns only own events, each with exactly its own tags', async () => {
    const analyst = await s.token(USERS.analyst);
    const { body } = await s
      .get('/api/events?tag=routine', analyst)
      .expect(200);
    const events = body as EventBody[];
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(await s.ownerOf(event.id)).toBe(OWNER.analyst);
      expect(event.tags).toEqual(await tagsOf(event.id));
    }
  });
});

describe('Events: query validation and response shapes (spec 3)', () => {
  let s: Setup;
  let admin: string;

  beforeAll(async () => {
    s = await setup();
    admin = await s.token(USERS.admin);
  });

  afterAll(async () => {
    expectLogFreeOf(s.logger, [
      ...Object.values(USERS).map((u) => u.password),
      ...s.tokens,
    ]);
    // Postgres keeps one database for every test app: remove the AC-30 rows.
    await s.db.getRepository(SecurityEvent).delete({ userId: 'usr-bulk' });
    await s.app.close();
  });

  const expect400 = async (query: string) => {
    const res = await s.get(`/api/events?${query}`, admin);
    expect(res.status, query).toBe(400);
    expectErrorBody(res.body);
  };

  // constructor, toString and valueOf: found by black-box QA (F-2).
  it.each([
    'foo=1',
    'a[b]=1',
    'a[]=1',
    '__proto__=x',
    'constructor=x',
    'toString=x',
    'valueOf=1',
    'severity=HIGH&x=',
  ])('AC-24: unknown parameter %s → 400', expect400);

  it.each([
    'severity=HIGH&severity=LOW',
    'tag=routine&tag=routine',
    'page=1&page=2',
    'pageSize=5&pageSize=5',
    'search=a&search=b',
  ])('AC-25: repeated parameter %s → 400', expect400);

  it.each(['severity=', 'search=', 'tag=', 'page=', 'pageSize=', 'severity'])(
    'AC-26: empty value %s → 400',
    expect400,
  );

  it.each([
    'severity=high',
    'severity=CRITICAL',
    'tag=Malware',
    `tag=${'a'.repeat(51)}`,
    'tag=a%20b',
  ])('AC-27: invalid value %s → 400', expect400);

  it.each([
    ...['0', '-1', '1.5', '1e2', '01', '%20', 'abc', '10001'].map(
      (v) => `page=${v}`,
    ),
    ...['0', '-1', '1.5', '1e2', '01', '%20', 'abc', '101'].map(
      (v) => `pageSize=${v}`,
    ),
  ])('AC-28: out of range %s → 400', expect400);

  it('AC-28: the largest page and page size are accepted', async () => {
    await s.get('/api/events?page=10000&pageSize=100', admin).expect(200);
  });

  it('AC-31: paged mode has exactly four keys and fills in the missing parameter', async () => {
    const second = (await s.get('/api/events?page=2', admin).expect(200))
      .body as PageBody;
    expect(Object.keys(second).sort()).toEqual([
      'items',
      'page',
      'pageSize',
      'total',
    ]);
    expect(second).toMatchObject({ total: 50, page: 2, pageSize: 20 });
    expect(second.items).toHaveLength(20);
    const small = (await s.get('/api/events?pageSize=5', admin).expect(200))
      .body as PageBody;
    expect(small).toMatchObject({ total: 50, page: 1, pageSize: 5 });
    expect(small.items).toHaveLength(5);
  });

  it('AC-32: a page past the end is empty and keeps the real total', async () => {
    expect(
      (await s.get('/api/events?page=99&pageSize=10', admin).expect(200)).body,
    ).toEqual({ items: [], total: 50, page: 99, pageSize: 10 });
  });

  // Last in this block: it inserts events (removed in afterAll).
  it('AC-30: the plain array is newest first, ties ordered by id, and capped at the 100 newest', async () => {
    const plain = (await s.get('/api/events', admin).expect(200))
      .body as EventBody[];
    const times = plain.map((e) => e.timestamp);
    expect(times).toEqual([...times].sort().reverse());

    const base = {
      userId: 'usr-bulk',
      severity: 'LOW' as const,
      title: 'Bulk test event',
      description: 'Inserted by the AC-30 test.',
      assetHostname: 'bulk.test',
      assetIp: '10.0.0.1',
      sourceIp: '10.0.0.2',
    };
    // Two events with the same, newest timestamp: id order decides.
    await s.db.getRepository(SecurityEvent).insert([
      { ...base, id: 'evt-tie-b', timestamp: '2099-01-01T00:00:00.000Z' },
      { ...base, id: 'evt-tie-a', timestamp: '2099-01-01T00:00:00.000Z' },
    ]);
    const tied = (await s.get('/api/events', admin).expect(200))
      .body as EventBody[];
    expect(tied.slice(0, 2).map((e) => e.id)).toEqual([
      'evt-tie-a',
      'evt-tie-b',
    ]);

    // 50 seeded + 2 + 68 = 120 visible events.
    await s.db.getRepository(SecurityEvent).insert(
      Array.from({ length: 68 }, (_, i) => ({
        ...base,
        id: `evt-bulk-${String(i).padStart(3, '0')}`,
        timestamp: new Date(Date.UTC(2090, 0, 1) + i * 1000).toISOString(),
      })),
    );
    const capped = (await s.get('/api/events', admin).expect(200))
      .body as EventBody[];
    expect(capped).toHaveLength(100);
    const all = (
      (await s.get('/api/events?pageSize=100&page=1', admin).expect(200))
        .body as PageBody
    ).total;
    expect(all).toBe(120);
    const second = (
      (await s.get('/api/events?pageSize=100&page=2', admin).expect(200))
        .body as PageBody
    ).items;
    expect(capped.at(-1)?.timestamp >= second[0].timestamp).toBe(true);
  });
});

describe('Events: search (spec 3)', () => {
  let s: Setup;
  let admin: string;

  beforeAll(async () => {
    s = await setup();
    admin = await s.token(USERS.admin);
  });

  afterAll(async () => {
    expectLogFreeOf(s.logger, [
      ...Object.values(USERS).map((u) => u.password),
      ...s.tokens,
    ]);
    await s.app.close();
  });

  const search = async (term: string, token = admin) =>
    (
      (
        await s
          .get(`/api/events?search=${encodeURIComponent(term)}`, token)
          .expect(200)
      ).body as EventBody[]
    ).map((e) => e.id);

  /** What the search should return, computed in JavaScript from the database. */
  const expected = async (term: string, owner?: string) =>
    (
      await s.db.getRepository(SecurityEvent).find({
        where: owner ? { userId: owner } : {},
        order: { timestamp: 'DESC', id: 'ASC' },
      })
    )
      .filter((e) =>
        [e.title, e.description, e.assetHostname].some((field) =>
          field.toLowerCase().includes(term.toLowerCase()),
        ),
      )
      .map((e) => e.id);

  it.each([
    ['analyst', OWNER.analyst],
    ['viewer', OWNER.viewer],
  ] as const)(
    'AC-16: for the %s, search returns only own matches and total counts only them',
    async (role, owner) => {
      const token = await s.token(USERS[role]);
      const want = await expected('penguwave.cloud', owner);
      expect(want.length).toBeGreaterThan(0);
      expect(await search('penguwave.cloud', token)).toEqual(want);
      const { body } = await s
        .get('/api/events?search=penguwave.cloud&page=1', token)
        .expect(200);
      expect((body as PageBody).total).toBe(want.length);
    },
  );

  it('AC-17: a term only the admin’s events contain gives the analyst nothing, not even a count', async () => {
    const analyst = await s.token(USERS.analyst);
    expect(await search('ransomware', analyst)).toEqual([]);
    expect(
      (await s.get('/api/events?search=ransomware&page=1', analyst).expect(200))
        .body,
    ).toEqual({ items: [], total: 0, page: 1, pageSize: 20 });
    expect(await search('ransomware')).toEqual(['evt-004']);
  });

  it('AC-20: search ignores ASCII case', async () => {
    expect(await search('RANSOMWARE')).toEqual(await search('ransomware'));
    expect(await search('RaNsOmWaRe')).toEqual(['evt-004']);
  });

  it.each([
    ['title', 'Unsigned binary', 'evt-011'],
    ['description', 'mimikatz', 'evt-001'],
    ['asset hostname', 'aws-iam', 'evt-006'],
  ])('AC-20: search matches in the %s (%s)', async (_field, term, id) => {
    expect(await search(term)).toEqual([id]);
  });

  it.each([
    ['5.1%', ['evt-040']],
    ['1%', ['evt-040']],
    ['svchost_update', ['evt-004', 'evt-011']],
    ['svchost%update', []],
    ['svchost update', []],
    ['\\Windows', ['evt-011']],
  ])('AC-21: %s is matched literally', async (term, ids) => {
    expect((await search(term)).sort()).toEqual(ids);
    expect((await search(term)).sort()).toEqual((await expected(term)).sort());
  });

  it('AC-21: an underscore alone matches only events that contain one', async () => {
    const ids = await search('_');
    expect(ids).toEqual(await expected('_'));
    expect(ids.length).toBeLessThan(50);
  });

  it.each([`' OR '1'='1`, `"; DROP TABLE events; --`])(
    'AC-22: SQL text %s is just text',
    async (term) => {
      expect(await search(term)).toEqual([]);
      expect(await s.db.getRepository(SecurityEvent).count()).toBe(50);
    },
  );

  // Found by black-box QA of spec 3 (F-1): on Postgres these gave a 500,
  // and on SQLite `%00` matched every event in scope (D-90).
  it.each([
    '/api/events?search=%00',
    '/api/events?search=a%00b',
    '/api/events/evt-001%00',
  ])('AC-21: a NUL character is refused with 400 (%s)', async (path) => {
    const res = await s.get(path, admin).expect(400);
    expectErrorBody(res.body);
  });

  it('AC-23: 200 characters are accepted, 201 are refused', async () => {
    expect(await search('a'.repeat(200))).toEqual([]);
    const res = await s
      .get(`/api/events?search=${'a'.repeat(201)}`, admin)
      .expect(400);
    expectErrorBody(res.body);
  });
});

describe('Events: per-user rate limit (spec 3)', () => {
  let s: Setup;

  beforeAll(async () => {
    s = await setup();
  });

  afterAll(async () => {
    expectLogFreeOf(s.logger, [
      ...Object.values(USERS).map((u) => u.password),
      ...s.tokens,
    ]);
    await s.app.close();
  });

  it('AC-37: the 121st events request in a minute → 429 from any address; others and /me are unaffected; logged', async () => {
    const analyst = await s.token(USERS.analyst);
    const viewer = await s.token(USERS.viewer);
    // 120 requests from changing addresses, over both routes.
    for (let i = 0; i < 120; i++) {
      const path = i % 2 === 0 ? '/api/events?pageSize=1' : '/api/events/evt-x';
      const res = await s.get(path, analyst);
      expect(res.status, `request ${i + 1}`).not.toBe(429);
    }
    for (const path of ['/api/events', '/api/events/evt-001']) {
      const res = await s.get(path, analyst, '10.202.0.1').expect(429);
      expect(res.body).toEqual({ error: 'Too many requests' });
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    }
    await s.get('/api/events', viewer).expect(200);
    await me(s.app, analyst).expect(200);
    expect(
      securityEvents(s.logger).filter((e) => e.event === 'api.rate_limited'),
    ).toContainEqual(
      expect.objectContaining({
        actorId: OWNER.analyst,
        ip: '10.202.0.1',
        result: 'denied',
      }),
    );
  });
});

it('AC-11: login helper sanity — the disabled seed user cannot get a token', async () => {
  const app = await createTestApp();
  await login(app, USERS.disabled).expect(401);
  await app.close();
});
