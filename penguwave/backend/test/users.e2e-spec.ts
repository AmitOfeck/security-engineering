import request from 'supertest';
import { DataSource, Not, In } from 'typeorm';
import { hashPassword } from '../src/common/password.js';
import { ROLE_PERMISSIONS } from '../src/users/permissions.js';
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

const FORBIDDEN = { error: 'Forbidden' };
const USER_KEYS = ['email', 'id', 'role', 'status'];
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SEED_IDS = Object.values(USERS).map((u) => u.id);
/** Every password a test sends; none may reach the log or a response (AC-30, AC-31). */
const SENT_PASSWORDS: string[] = [];

function password(label: string): string {
  const value = `test-only-${label}-password`;
  SENT_PASSWORDS.push(value);
  return value;
}

type Method = 'get' | 'post' | 'patch' | 'delete';

/** A booted app with its log, a database handle and request helpers. */
async function setup() {
  const logger = new CapturingLogger();
  const app = await createTestApp({ logger });
  const db = app.get(DataSource);
  const tokens: string[] = [];
  const createdEmails: string[] = [];
  const hashes: string[] = [];
  let admins = 0;

  const call = (
    method: Method,
    path: string,
    bearer?: string,
    body?: unknown,
    ip = nextIp(),
  ) => {
    let req = request(app.getHttpServer())
      [method](path)
      .set('X-Forwarded-For', ip);
    if (bearer) req = req.set('Authorization', `Bearer ${bearer}`);
    return body === undefined ? req : req.send(body as object);
  };
  const token = async (user: { email: string; password: string }) => {
    const value = await accessToken(app, user);
    tokens.push(value);
    return value;
  };
  /** A user inserted directly, with a known password; removed by `cleanUp`. */
  const addUser = async (
    role: User['role'],
    status: User['status'] = 'active',
  ) => {
    const label = `${role}-${++admins}-${Date.now()}`;
    const user = {
      id: `usr-test-${label}`,
      email: `${label}@test.penguwave.io`,
      password: password(label),
    };
    const now = new Date().toISOString();
    await db.getRepository(User).insert({
      id: user.id,
      email: user.email,
      passwordHash: await hashPassword(user.password),
      role,
      status,
      createdAt: now,
      updatedAt: now,
    });
    createdEmails.push(user.email);
    return user;
  };
  /**
   * A fresh admin with a token. The users routes share the per-user rate
   * limit with events (D-97), so tests that send many requests use their
   * own admin instead of the seed one.
   */
  const freshAdmin = async () => {
    const user = await addUser('admin');
    return { ...user, token: await token(user) };
  };
  /** Back to the seed: on Postgres the apps of one file share a database. */
  const cleanUp = async () => {
    hashes.push(
      ...(await db.getRepository(User).find()).map((u) => u.passwordHash),
    );
    await db.getRepository(User).delete({ id: Not(In(SEED_IDS)) });
    for (const seed of Object.values(USERS)) {
      await db.getRepository(User).update(
        { id: seed.id },
        {
          role: seed.role,
          status: seed.id === USERS.disabled.id ? 'disabled' : 'active',
        },
      );
    }
    const permissions = db.getRepository(RolePermission);
    await permissions.clear();
    await permissions.insert(
      Object.entries(ROLE_PERMISSIONS).flatMap(([role, list]) =>
        list.map((permission) => ({ role, permission })),
      ),
    );
  };
  const userEvents = () =>
    securityEvents(logger).filter((e) => String(e.event).startsWith('user.'));
  return {
    app,
    db,
    logger,
    tokens,
    createdEmails,
    hashes,
    call,
    token,
    addUser,
    freshAdmin,
    cleanUp,
    userEvents,
  };
}

type Setup = Awaited<ReturnType<typeof setup>>;

function expectUserShape(body: unknown): void {
  expect(Object.keys(body as object).sort()).toEqual(USER_KEYS);
}

/**
 * AC-31: no hash and no password value in any body. (A validation message
 * may name the `password` field; it never contains a value.)
 */
function expectNoSecrets(res: request.Response): void {
  expect(res.text).not.toContain('passwordHash');
  expect(res.text).not.toContain('$argon2');
  for (const sent of SENT_PASSWORDS) expect(res.text).not.toContain(sent);
}

function expectErrorBody(body: unknown): void {
  expect(Object.keys(body as object)).toEqual(['error']);
  expect(typeof (body as { error: unknown }).error).toBe('string');
}

async function finish(s: Setup): Promise<void> {
  await s.cleanUp();
  // AC-30: nothing secret or personal reaches the log.
  expectLogFreeOf(s.logger, [
    ...SENT_PASSWORDS,
    ...Object.values(USERS).map((u) => u.password),
    ...s.hashes,
    ...s.tokens,
    ...s.createdEmails,
  ]);
  await s.app.close();
}

describe('Users: listing and access (spec 4)', () => {
  let s: Setup;

  beforeAll(async () => {
    s = await setup();
  });
  afterEach(async () => {
    await s.cleanUp();
  });
  afterAll(async () => {
    await finish(s);
  });

  it('AC-5: the admin lists every user with exactly four keys, ordered by email then id', async () => {
    const admin = await s.token(USERS.admin);
    const res = await s.call('get', '/api/users', admin).expect(200);
    expectNoSecrets(res);
    const body = res.body as Record<string, unknown>[];
    body.forEach(expectUserShape);
    expect(body).toEqual(
      Object.values(USERS)
        .map((u) => ({
          id: u.id,
          email: u.email,
          role: u.role,
          status: u.id === USERS.disabled.id ? 'disabled' : 'active',
        }))
        .sort((a, b) => a.email.localeCompare(b.email)),
    );
  });

  it.each([
    ['analyst', 'get', '/api/users', undefined],
    ['analyst', 'post', '/api/users', 'valid'],
    ['viewer', 'get', '/api/users', undefined],
    ['viewer', 'post', '/api/users', 'valid'],
  ] as const)(
    'AC-6: the %s gets 403 on %s %s, logged, nothing changed',
    async (role, method, path, body) => {
      const bearer = await s.token(USERS[role]);
      const before = await s.db.getRepository(User).count();
      const res = await s
        .call(
          method,
          path,
          bearer,
          body && {
            email: 'never-created@test.penguwave.io',
            password: password('never-created'),
            role: 'admin',
          },
        )
        .expect(403);
      expect(res.body).toEqual(FORBIDDEN);
      expect(await s.db.getRepository(User).count()).toBe(before);
      expect(securityEvents(s.logger)).toContainEqual(
        expect.objectContaining({
          event: 'access.denied',
          actorId: USERS[role].id,
          targetId: `${method.toUpperCase()} /api/users`,
          result: 'denied',
        }),
      );
    },
  );

  it.each(['get', 'post'] as const)(
    'AC-7: %s /api/users without a token → 401',
    async (method) => {
      const res = await s.call(method, '/api/users').expect(401);
      expect(res.body).toEqual({ error: 'Authentication required' });
    },
  );

  it('AC-7: an admin disabled or deleted after login → 401', async () => {
    const disabled = await s.freshAdmin();
    const deleted = await s.freshAdmin();
    const users = s.db.getRepository(User);
    await users.update({ email: disabled.email }, { status: 'disabled' });
    await users.delete({ email: deleted.email });
    for (const who of [disabled, deleted]) {
      await s.call('get', '/api/users', who.token).expect(401);
      await s
        .call('post', '/api/users', who.token, {
          email: 'never@test.penguwave.io',
          password: password('never'),
          role: 'viewer',
        })
        .expect(401);
    }
    // The seed's disabled user cannot get a token at all (spec 2).
    await login(s.app, USERS.disabled).expect(401);
  });

  it.each([
    ['an empty body', {}],
    ['an invalid role', { email: 'x@test.penguwave.io', role: 'root' }],
    ['extra fields', { id: 'usr-x', passwordHash: 'x', status: 'active' }],
  ])(
    'AC-8: the analyst sending %s to POST still gets 403, never 400',
    async (_label, body) => {
      const analyst = await s.token(USERS.analyst);
      const res = await s.call('post', '/api/users', analyst, body).expect(403);
      expect(res.body).toEqual(FORBIDDEN);
    },
  );

  it('AC-9: the permission decides, not the role name, on the next request', async () => {
    const analyst = await s.token(USERS.analyst);
    const admin = await s.token(USERS.admin);
    const permissions = s.db.getRepository(RolePermission);
    await permissions.insert({ role: 'analyst', permission: 'users:manage' });
    await s.call('get', '/api/users', analyst).expect(200);
    await permissions.delete({ role: 'admin', permission: 'users:manage' });
    const res = await s.call('get', '/api/users', admin).expect(403);
    expect(res.body).toEqual(FORBIDDEN);
  });
});

describe('Users: creating (spec 4)', () => {
  let s: Setup;
  let admin: Awaited<ReturnType<Setup['freshAdmin']>>;

  beforeAll(async () => {
    s = await setup();
  });
  beforeEach(async () => {
    admin = await s.freshAdmin();
  });
  afterEach(async () => {
    await s.cleanUp();
  });
  afterAll(async () => {
    await finish(s);
  });

  const create = (body: unknown, bearer = admin.token) =>
    s.call('post', '/api/users', bearer, body);

  it('AC-10: a valid create → 201 with a new active user; the hash is argon2id; the user can log in', async () => {
    const pw = password('new-user');
    const res = await create({
      email: 'New.User@Test.PenguWave.io',
      password: pw,
      role: 'analyst',
    }).expect(201);
    s.createdEmails.push('new.user@test.penguwave.io');
    expectNoSecrets(res);
    expectUserShape(res.body);
    const body = res.body as {
      id: string;
      email: string;
      role: string;
      status: string;
    };
    expect(body).toEqual({
      id: expect.stringMatching(UUID_V4) as string,
      email: 'new.user@test.penguwave.io',
      role: 'analyst',
      status: 'active',
    });
    const row = await s.db.getRepository(User).findOneByOrFail({ id: body.id });
    expect(row.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(row.passwordHash).not.toContain(pw);
    const token = await s.token({ email: body.email, password: pw });
    expect((await me(s.app, token).expect(200)).body).toEqual(body);
  });

  it('AC-11: an existing email in another case → 409, nothing added', async () => {
    const before = await s.db.getRepository(User).count();
    const res = await create({
      email: 'ANALYST@PenguWave.io',
      password: password('duplicate'),
      role: 'viewer',
    }).expect(409);
    expect(res.body).toEqual({ error: 'Email already exists' });
    expect(await s.db.getRepository(User).count()).toBe(before);
  });

  it('AC-12: two parallel creates of one email → one 201 and one 409, never a 500', async () => {
    for (let round = 0; round < 10; round++) {
      const email = `race-${round}@test.penguwave.io`;
      s.createdEmails.push(email);
      const results = await Promise.all([
        create({
          email,
          password: password(`race-a-${round}`),
          role: 'viewer',
        }),
        create({
          email: email.toUpperCase(),
          password: password(`race-b-${round}`),
          role: 'viewer',
        }),
      ]);
      expect(
        results.map((r) => r.status).sort((a, b) => a - b),
        `round ${round}`,
      ).toEqual([201, 409]);
      expect(await s.db.getRepository(User).countBy({ email })).toBe(1);
    }
  });

  it.each([
    ['no email', { password: 'test-only-valid-password', role: 'viewer' }],
    ['no password', { email: 'a@test.penguwave.io', role: 'viewer' }],
    [
      'no role',
      { email: 'a@test.penguwave.io', password: 'test-only-valid-password' },
    ],
    [
      'an invalid email',
      {
        email: 'not-an-email',
        password: 'test-only-valid-password',
        role: 'viewer',
      },
    ],
    [
      'a 255-character email',
      {
        email: `${'a'.repeat(240)}@test.penguw.io`,
        password: 'test-only-valid-password',
        role: 'viewer',
      },
    ],
    [
      'a 14-character password',
      {
        email: 'a@test.penguwave.io',
        password: 'a'.repeat(14),
        role: 'viewer',
      },
    ],
    [
      'a 129-character password',
      {
        email: 'a@test.penguwave.io',
        password: 'a'.repeat(129),
        role: 'viewer',
      },
    ],
    [
      'a password that is not a string',
      {
        email: 'a@test.penguwave.io',
        password: 123456789012345,
        role: 'viewer',
      },
    ],
    [
      'role Admin',
      {
        email: 'a@test.penguwave.io',
        password: 'test-only-valid-password',
        role: 'Admin',
      },
    ],
    [
      'role root',
      {
        email: 'a@test.penguwave.io',
        password: 'test-only-valid-password',
        role: 'root',
      },
    ],
    [
      'role null',
      {
        email: 'a@test.penguwave.io',
        password: 'test-only-valid-password',
        role: null,
      },
    ],
  ])('AC-13: %s → 400, nothing written', async (_label, body) => {
    SENT_PASSWORDS.push('test-only-valid-password');
    const before = await s.db.getRepository(User).count();
    const res = await create(body).expect(400);
    expectErrorBody(res.body);
    expectNoSecrets(res);
    expect(await s.db.getRepository(User).count()).toBe(before);
  });

  it('AC-13: passwords of exactly 15 and 128 characters are accepted', async () => {
    for (const length of [15, 128]) {
      const email = `length-${length}@test.penguwave.io`;
      s.createdEmails.push(email);
      const pw = 'p'.repeat(length);
      SENT_PASSWORDS.push(pw);
      await create({ email, password: pw, role: 'viewer' }).expect(201);
    }
  });

  it.each(['status', 'id', 'passwordHash', 'permissions', 'createdAt'])(
    'AC-14: a valid body plus %s → 400, nothing written',
    async (field) => {
      const before = await s.db.getRepository(User).count();
      const res = await create({
        email: 'extra@test.penguwave.io',
        password: password('extra'),
        role: 'viewer',
        [field]: field === 'status' ? 'active' : 'x',
      }).expect(400);
      expectErrorBody(res.body);
      expect(await s.db.getRepository(User).count()).toBe(before);
    },
  );

  it('AC-14: a __proto__ key → 400, nothing written', async () => {
    const before = await s.db.getRepository(User).count();
    const res = await s
      .call('post', '/api/users', admin.token)
      .set('Content-Type', 'application/json')
      .send(
        `{"email":"proto@test.penguwave.io","password":"${password('proto')}","role":"viewer","__proto__":{"role":"admin"}}`,
      )
      .expect(400);
    expectErrorBody(res.body);
    expect(await s.db.getRepository(User).count()).toBe(before);
  });

  it('AC-15: created users get different random ids, never a seed id', async () => {
    const ids: string[] = [];
    for (const n of [1, 2]) {
      const email = `ids-${n}@test.penguwave.io`;
      s.createdEmails.push(email);
      const res = await create({
        email,
        password: password(`ids-${n}`),
        role: 'viewer',
      }).expect(201);
      ids.push((res.body as { id: string }).id);
    }
    expect(ids[0]).not.toBe(ids[1]);
    for (const id of ids) expect(SEED_IDS).not.toContain(id);
  });

  it('AC-29: a create writes one user.create line with the new role and status, no email', async () => {
    const email = 'logged@test.penguwave.io';
    s.createdEmails.push(email);
    const ip = nextIp();
    const res = await s
      .call(
        'post',
        '/api/users',
        admin.token,
        { email, password: password('logged'), role: 'viewer' },
        ip,
      )
      .expect(201);
    const lines = s
      .userEvents()
      .filter((e) => e.targetId === (res.body as { id: string }).id);
    expect(lines).toEqual([
      {
        time: expect.any(String) as string,
        event: 'user.create',
        actorId: admin.id,
        targetId: (res.body as { id: string }).id,
        ip,
        result: 'success',
        changes: { role: 'viewer', status: 'active' },
      },
    ]);
  });

  it('AC-29: a list, a 400 and a duplicate email write no user line', async () => {
    const before = s.userEvents().length;
    await s.call('get', '/api/users', admin.token).expect(200);
    await create({ email: 'x' }).expect(400);
    await create({
      email: USERS.viewer.email,
      password: password('dup-log'),
      role: 'viewer',
    }).expect(409);
    expect(s.userEvents().length).toBe(before);
  });
});

describe('Users: the per-user rate limit is shared with events (spec 4)', () => {
  let s: Setup;

  beforeAll(async () => {
    s = await setup();
  });
  afterAll(async () => {
    await finish(s);
  });

  it('AC-32: 120 requests over events and users exhaust one budget; another admin is unaffected', async () => {
    const one = await s.freshAdmin();
    const other = await s.freshAdmin();
    for (let i = 0; i < 120; i++) {
      const path = i % 2 === 0 ? '/api/events?pageSize=1' : '/api/users';
      const res = await s.call('get', path, one.token);
      expect(res.status, `request ${i + 1}`).not.toBe(429);
    }
    const ip = nextIp();
    const res = await s
      .call('get', '/api/users', one.token, undefined, ip)
      .expect(429);
    expect(res.body).toEqual({ error: 'Too many requests' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    await s.call('get', '/api/users', other.token).expect(200);
    expect(securityEvents(s.logger)).toContainEqual(
      expect.objectContaining({
        event: 'api.rate_limited',
        actorId: one.id,
        ip,
        result: 'denied',
      }),
    );
  });
});
