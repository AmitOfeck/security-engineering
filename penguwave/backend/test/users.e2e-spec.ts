import request from 'supertest';
import { DataSource, Not, In } from 'typeorm';
import { hashPassword } from '../src/common/password.js';
import { SecurityEvent } from '../src/events/event.entity.js';
import { RefreshToken } from '../src/sessions/refresh-token.entity.js';
import { ROLE_PERMISSIONS } from '../src/users/permissions.js';
import { RolePermission } from '../src/users/role-permission.entity.js';
import { User } from '../src/users/user.entity.js';
import { UsersService } from '../src/users/users.service.js';
import {
  USERS,
  accessToken,
  expectLogFreeOf,
  login,
  me,
  nextIp,
  refresh,
  refreshCookie,
  securityEvents,
} from './auth-helpers.js';
import { CapturingLogger, createTestApp } from './test-app.js';

const FORBIDDEN = { error: 'Forbidden' };
const NOT_FOUND = { error: 'User not found' };
const SELF_CHANGE = { error: 'You cannot change your own role or status' };
const SELF_DELETE = { error: 'You cannot delete your own account' };
const LAST_ADMIN = 'At least one active admin must remain';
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
  /** A login of `user`: its access token and refresh cookie, both leak-checked. */
  const session = async (user: { email: string; password: string }) => {
    const res = await login(app, user).expect(200);
    const value = {
      token: (res.body as { token: string }).token,
      cookie: refreshCookie(res),
    };
    tokens.push(value.token, value.cookie.split('=')[1]);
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
   * limit with events (D-98), so tests that send many requests use their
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
    session,
    addUser,
    freshAdmin,
    cleanUp,
    userEvents,
  };
}

type Setup = Awaited<ReturnType<typeof setup>>;

/** Every user row as the API would see it, to prove nothing changed. */
async function snapshot(s: Setup) {
  return (await s.db.getRepository(User).find({ order: { id: 'ASC' } })).map(
    (u) => ({
      id: u.id,
      email: u.email,
      role: u.role,
      status: u.status,
      hash: u.passwordHash,
    }),
  );
}

function expectUserShape(body: unknown): void {
  expect(Object.keys(body as object).sort()).toEqual(USER_KEYS);
}

/**
 * AC-31: no hash field, no hash and no password value in any body. (A
 * validation message may name the `password` or `passwordHash` field it
 * refuses; it never contains a value.)
 */
function expectNoSecrets(res: request.Response): void {
  expect(res.text).not.toContain('"passwordHash":');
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
    ['analyst', 'get'],
    ['analyst', 'post'],
    ['analyst', 'patch'],
    ['analyst', 'delete'],
    ['viewer', 'get'],
    ['viewer', 'post'],
    ['viewer', 'patch'],
    ['viewer', 'delete'],
  ] as const)(
    'AC-6: the %s gets 403 on %s, logged with the route template, nothing changed',
    async (role, method) => {
      const bearer = await s.token(USERS[role]);
      const target =
        USERS.analyst.id === USERS[role].id ? USERS.viewer : USERS.analyst;
      const byId = method === 'patch' || method === 'delete';
      const body =
        method === 'post'
          ? {
              email: 'never-created@test.penguwave.io',
              password: password('never-created'),
              role: 'admin',
            }
          : method === 'patch'
            ? { role: 'admin' }
            : undefined;
      const before = await snapshot(s);
      const res = await s
        .call(
          method,
          byId ? `/api/users/${target.id}` : '/api/users',
          bearer,
          body,
        )
        .expect(403);
      expect(res.body).toEqual(FORBIDDEN);
      expect(await snapshot(s)).toEqual(before);
      expect(securityEvents(s.logger)).toContainEqual(
        expect.objectContaining({
          event: 'access.denied',
          actorId: USERS[role].id,
          targetId: `${method.toUpperCase()} /api/users${byId ? '/:id' : ''}`,
          result: 'denied',
        }),
      );
    },
  );

  it.each([
    ['get', '/api/users'],
    ['post', '/api/users'],
    ['patch', `/api/users/${USERS.viewer.id}`],
    ['delete', `/api/users/${USERS.viewer.id}`],
  ] as const)('AC-7: %s %s without a token → 401', async (method, path) => {
    const res = await s.call(method, path).expect(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
  });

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
      await s
        .call('patch', `/api/users/${USERS.viewer.id}`, who.token, {
          status: 'disabled',
        })
        .expect(401);
      await s
        .call('delete', `/api/users/${USERS.viewer.id}`, who.token)
        .expect(401);
    }
    expect(
      (await s.db.getRepository(User).findOneByOrFail({ id: USERS.viewer.id }))
        .status,
    ).toBe('active');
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

  it.each([
    ['PATCH with {}', 'patch', USERS.viewer.id, {}],
    ['PATCH with role root', 'patch', USERS.viewer.id, { role: 'root' }],
    ['PATCH with extra fields', 'patch', USERS.viewer.id, { email: 'x@y.io' }],
    ['PATCH to an unknown id', 'patch', 'usr-unknown', { role: 'viewer' }],
    ['PATCH to a 65-character id', 'patch', 'u'.repeat(65), { role: 'viewer' }],
    ['DELETE of an unknown id', 'delete', 'usr-unknown', undefined],
    ['DELETE of a 65-character id', 'delete', 'u'.repeat(65), undefined],
  ] as const)(
    'AC-8: the analyst sending %s gets 403, never 400 or 404',
    async (_label, method, id, body) => {
      const analyst = await s.token(USERS.analyst);
      const res = await s
        .call(method, `/api/users/${id}`, analyst, body)
        .expect(403);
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
    // `/me` also lists the permissions since spec 5b (D-104).
    expect((await me(s.app, token).expect(200)).body).toEqual({
      ...body,
      permissions: ['events:read:own'],
    });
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

  it('AC-2 (spec 6): a fullwidth look-alike of an existing email → 409, nothing added (D-139)', async () => {
    const before = await s.db.getRepository(User).count();
    const res = await create({
      email: '\uff41nalyst@penguwave.io',
      password: password('look-alike'),
      role: 'viewer',
    }).expect(409);
    expect(res.body).toEqual({ error: 'Email already exists' });
    expect(await s.db.getRepository(User).count()).toBe(before);
  });

  it('AC-3 (spec 6): login with the fullwidth spelling signs in the same user (D-139)', async () => {
    const token = await s.token({
      email: '\uff41nalyst@penguwave.io',
      password: USERS.analyst.password,
    });
    expect((await me(s.app, token).expect(200)).body).toMatchObject({
      id: USERS.analyst.id,
      email: USERS.analyst.email,
    });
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

describe('Users: changing (spec 4)', () => {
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

  const patch = (
    id: string,
    body: unknown,
    bearer = admin.token,
    ip?: string,
  ) => s.call('patch', `/api/users/${id}`, bearer, body, ip);
  const row = (id: string) => s.db.getRepository(User).findOneByOrFail({ id });

  it('AC-16: a role change applies at once on admin routes and from the next refresh elsewhere (D-150); the refresh cookie keeps working', async () => {
    const analyst = await s.addUser('analyst');
    const own = await s.session(analyst);
    await s.call('get', '/api/users', own.token).expect(403);

    const res = await patch(analyst.id, { role: 'admin' }).expect(200);
    expectNoSecrets(res);
    expectUserShape(res.body);
    expect(res.body).toEqual({
      id: analyst.id,
      email: analyst.email,
      role: 'admin',
      status: 'active',
    });
    // Admin routes read the database: the promotion counts at once.
    await s.call('get', '/api/users', own.token).expect(200);
    // Other routes trust the token until refresh.
    const before = await s.call('get', '/api/events', own.token).expect(200);
    expect(before.body).toHaveLength(0);
    const first = await refresh(s.app, own.cookie).expect(200);
    const cookie = refreshCookie(first);
    const promoted = first.body.token as string;
    s.tokens.push(cookie.split('=')[1], promoted);
    const events = await s.call('get', '/api/events', promoted).expect(200);
    expect(events.body).toHaveLength(50);

    await patch(analyst.id, { role: 'analyst' }).expect(200);
    const denied = await s.call('get', '/api/users', own.token).expect(403);
    expect(denied.body).toEqual(FORBIDDEN);
    await refresh(s.app, cookie).expect(200);
  });

  it('AC-17: disabling ends every session of the user at once on admin routes and refresh; re-enabling brings none back', async () => {
    const analyst = await s.addUser('analyst');
    const one = await s.session(analyst);
    const two = await s.session(analyst);

    const res = await patch(analyst.id, { status: 'disabled' }).expect(200);
    expect((res.body as { status: string }).status).toBe('disabled');
    const tokens = await s.db
      .getRepository(RefreshToken)
      .findBy({ userId: analyst.id });
    expect(tokens.length).toBeGreaterThanOrEqual(2);
    for (const t of tokens) expect(t.revokedAt).not.toBeNull();
    for (const session of [one, two]) {
      // Fresh-check route: 401, not 403, because the user is no longer active.
      await s.call('get', '/api/users', session.token).expect(401);
      await refresh(s.app, session.cookie).expect(401);
      // Ordinary routes trust the token until it expires (D-150).
      await me(s.app, session.token).expect(200);
    }

    await patch(analyst.id, { status: 'active' }).expect(200);
    for (const session of [one, two]) {
      await s.call('get', '/api/users', session.token).expect(401);
      await refresh(s.app, session.cookie).expect(401);
    }
    const fresh = await s.session(analyst);
    await me(s.app, fresh.token).expect(200);
  });

  it.each([
    ['{}', {}],
    ['role null', { role: null }],
    ['status locked', { status: 'locked' }],
    ['role Admin', { role: 'Admin' }],
    // QA F-3: null is a value, not an absent field.
    ['status null', { status: null }],
    ['role plus status null', { role: 'viewer', status: null }],
    ['role null plus status', { role: null, status: 'active' }],
    ['role plus email', { role: 'viewer', email: 'x@test.penguwave.io' }],
    [
      'role plus password',
      { role: 'viewer', password: 'test-only-pw-xxxxxxxx' },
    ],
    ['role plus passwordHash', { role: 'viewer', passwordHash: 'x' }],
    ['role plus id', { role: 'viewer', id: 'usr-x' }],
  ])('AC-18: %s → 400, the row unchanged', async (_label, body) => {
    SENT_PASSWORDS.push('test-only-pw-xxxxxxxx');
    const analyst = await s.addUser('analyst');
    const before = await snapshot(s);
    const res = await patch(analyst.id, body).expect(400);
    expectErrorBody(res.body);
    expectNoSecrets(res);
    expect(await snapshot(s)).toEqual(before);
  });

  it('AC-18: a __proto__ key → 400, the row unchanged', async () => {
    const analyst = await s.addUser('analyst');
    const before = await snapshot(s);
    const res = await s
      .call('patch', `/api/users/${analyst.id}`, admin.token)
      .set('Content-Type', 'application/json')
      .send('{"status":"active","__proto__":{"role":"admin"}}')
      .expect(400);
    expectErrorBody(res.body);
    expect(await snapshot(s)).toEqual(before);
  });

  it('AC-18: role and status together are both applied', async () => {
    const analyst = await s.addUser('analyst');
    const res = await patch(analyst.id, {
      role: 'viewer',
      status: 'disabled',
    }).expect(200);
    expect(res.body).toEqual({
      id: analyst.id,
      email: analyst.email,
      role: 'viewer',
      status: 'disabled',
    });
    const after = await row(analyst.id);
    expect([after.role, after.status]).toEqual(['viewer', 'disabled']);
  });

  it('AC-19: an unknown id → not found; a 65-character id → 400', async () => {
    const res = await patch('usr-unknown', { role: 'viewer' }).expect(404);
    expect(res.body).toEqual(NOT_FOUND);
    const long = await patch('u'.repeat(65), { role: 'viewer' }).expect(400);
    expectErrorBody(long.body);
  });

  it('AC-20: setting the current values → 200, unchanged, logged with changes {}', async () => {
    const analyst = await s.addUser('analyst');
    const ip = nextIp();
    const res = await patch(
      analyst.id,
      { role: 'analyst', status: 'active' },
      admin.token,
      ip,
    ).expect(200);
    expect(res.body).toEqual({
      id: analyst.id,
      email: analyst.email,
      role: 'analyst',
      status: 'active',
    });
    expect(s.userEvents().filter((e) => e.targetId === analyst.id)).toEqual([
      {
        time: expect.any(String) as string,
        event: 'user.update',
        actorId: admin.id,
        targetId: analyst.id,
        ip,
        result: 'success',
        changes: {},
      },
    ]);
  });

  it.each([
    ['role', { role: 'viewer' }],
    ['status', { status: 'disabled' }],
    ['both', { role: 'viewer', status: 'disabled' }],
  ])(
    'AC-24: the admin changing their own %s → 400, row unchanged, session still works',
    async (_label, body) => {
      const before = await snapshot(s);
      const res = await patch(admin.id, body).expect(400);
      expect(res.body).toEqual(SELF_CHANGE);
      expect(await snapshot(s)).toEqual(before);
      await s.call('get', '/api/users', admin.token).expect(200);
    },
  );

  it('AC-24: the admin deleting themselves → 400, row unchanged, session still works', async () => {
    const before = await snapshot(s);
    const res = await s
      .call('delete', `/api/users/${admin.id}`, admin.token)
      .expect(400);
    expect(res.body).toEqual(SELF_DELETE);
    expect(await snapshot(s)).toEqual(before);
    await s.call('get', '/api/users', admin.token).expect(200);
  });

  it.each([
    ['{}', {}, 'role or status is required'],
    ['an extra field', { role: 'viewer', email: 'x@test.penguwave.io' }, null],
  ])(
    'AC-25: the admin sending themselves %s gets the validation message, not the self-action one',
    async (_label, body, message) => {
      const res = await patch(admin.id, body).expect(400);
      expectErrorBody(res.body);
      const { error } = res.body as { error: string };
      expect(error).not.toBe(SELF_CHANGE.error);
      if (message) expect(error).toContain(message);
    },
  );

  it('AC-29: an update, a self-action, a 404 and a 400 write exactly the expected lines', async () => {
    const analyst = await s.addUser('analyst');
    const before = s.userEvents().length;
    const ip = nextIp();
    await patch(analyst.id, { role: 'admin' }, admin.token, ip).expect(200);
    const selfIp = nextIp();
    await patch(admin.id, { role: 'viewer' }, admin.token, selfIp).expect(400);
    await patch('usr-unknown', { role: 'viewer' }).expect(404);
    await patch(analyst.id, { role: 'root' }).expect(400);
    const deleteIp = nextIp();
    await s
      .call(
        'delete',
        `/api/users/${admin.id}`,
        admin.token,
        undefined,
        deleteIp,
      )
      .expect(400);
    expect(s.userEvents().slice(before)).toEqual([
      {
        time: expect.any(String) as string,
        event: 'user.update',
        actorId: admin.id,
        targetId: analyst.id,
        ip,
        result: 'success',
        changes: { role: 'admin' },
      },
      {
        time: expect.any(String) as string,
        event: 'user.update',
        actorId: admin.id,
        targetId: admin.id,
        ip: selfIp,
        result: 'denied',
      },
      {
        time: expect.any(String) as string,
        event: 'user.delete',
        actorId: admin.id,
        targetId: admin.id,
        ip: deleteIp,
        result: 'denied',
      },
    ]);
  });
});

describe('Users: deleting (spec 4)', () => {
  let s: Setup;
  let admin: Awaited<ReturnType<Setup['freshAdmin']>>;

  beforeAll(async () => {
    s = await setup();
  });
  beforeEach(async () => {
    admin = await s.freshAdmin();
  });
  afterEach(async () => {
    await s.db
      .getRepository(SecurityEvent)
      .delete({ id: In(['evt-deleted-owner-1', 'evt-deleted-owner-2']) });
    await s.cleanUp();
  });
  afterAll(async () => {
    await finish(s);
  });

  const remove = (id: string, ip?: string) =>
    s.call('delete', `/api/users/${id}`, admin.token, undefined, ip);

  it('AC-21: delete → 200; the user is gone, their token on admin routes and their cookie → 401, no refresh token remains', async () => {
    const analyst = await s.addUser('analyst');
    const own = await s.session(analyst);
    const res = await remove(analyst.id).expect(200);
    expect(res.body).toEqual({ message: 'User deleted' });
    const list = await s.call('get', '/api/users', admin.token).expect(200);
    expect((list.body as { id: string }[]).map((u) => u.id)).not.toContain(
      analyst.id,
    );
    await s.call('get', '/api/users', own.token).expect(401);
    await refresh(s.app, own.cookie).expect(401);
    expect(
      await s.db.getRepository(RefreshToken).countBy({ userId: analyst.id }),
    ).toBe(0);
  });

  it("AC-22: a deleted user's events stay with the admin; a new user with the same email gets another id and none of them", async () => {
    const email = 'owner@test.penguwave.io';
    s.createdEmails.push(email);
    const created = await s
      .call('post', '/api/users', admin.token, {
        email,
        password: password('owner'),
        role: 'analyst',
      })
      .expect(201);
    const ownerId = (created.body as { id: string }).id;
    const ids = ['evt-deleted-owner-1', 'evt-deleted-owner-2'];
    await s.db.getRepository(SecurityEvent).insert(
      ids.map((id) => ({
        id,
        userId: ownerId,
        timestamp: '2026-12-01T00:00:00.000Z',
        severity: 'LOW' as const,
        title: 'Owned by a deleted user',
        description: 'Inserted by the AC-22 test.',
        assetHostname: 'owner.test',
        assetIp: '10.0.0.1',
        sourceIp: '10.0.0.2',
      })),
    );
    const total = async (bearer: string) =>
      (
        (
          await s
            .call('get', '/api/events?page=1&pageSize=100', bearer)
            .expect(200)
        ).body as { total: number }
      ).total;
    const before = await total(admin.token);

    await remove(ownerId).expect(200);
    for (const id of ids) {
      await s.call('get', `/api/events/${id}`, admin.token).expect(200);
    }
    expect(await total(admin.token)).toBe(before);

    const pw = password('owner-again');
    const again = await s
      .call('post', '/api/users', admin.token, {
        email,
        password: pw,
        role: 'analyst',
      })
      .expect(201);
    expect((again.body as { id: string }).id).not.toBe(ownerId);
    const newcomer = await s.token({ email, password: pw });
    expect(await total(newcomer)).toBe(0);
    for (const id of ids) {
      await s.call('get', `/api/events/${id}`, newcomer).expect(404);
    }
  });

  it('AC-23: an unknown id → not found; the same id twice → 200, then not found', async () => {
    expect((await remove('usr-unknown').expect(404)).body).toEqual(NOT_FOUND);
    const viewer = await s.addUser('viewer');
    await remove(viewer.id).expect(200);
    expect((await remove(viewer.id).expect(404)).body).toEqual(NOT_FOUND);
    const long = await remove('u'.repeat(65)).expect(400);
    expectErrorBody(long.body);
  });

  it('AC-29: a delete writes one user.delete line; a 404 writes none', async () => {
    const viewer = await s.addUser('viewer');
    const before = s.userEvents().length;
    const ip = nextIp();
    await remove(viewer.id, ip).expect(200);
    await remove('usr-unknown').expect(404);
    expect(s.userEvents().slice(before)).toEqual([
      {
        time: expect.any(String) as string,
        event: 'user.delete',
        actorId: admin.id,
        targetId: viewer.id,
        ip,
        result: 'success',
      },
    ]);
  });
});

describe('Users: at least one active admin remains (spec 4)', () => {
  let s: Setup;
  let users: UsersService;
  // An actor that is not an active admin, so the caller does not count (AC-26).
  const actor = USERS.analyst.id;
  const ip = '10.9.9.9';

  beforeAll(async () => {
    s = await setup();
    users = s.app.get(UsersService);
  });
  afterEach(async () => {
    await s.cleanUp();
  });
  afterAll(async () => {
    await finish(s);
  });

  const refused = async (
    attempt: () => Promise<unknown>,
    event: string,
    targetId: string,
  ) => {
    const before = await snapshot(s);
    const lines = s.userEvents().length;
    await expect(attempt()).rejects.toMatchObject({
      status: 409,
      message: LAST_ADMIN,
    });
    expect(await snapshot(s)).toEqual(before);
    expect(s.userEvents().slice(lines)).toEqual([
      expect.objectContaining({
        event,
        actorId: actor,
        targetId,
        ip,
        result: 'denied',
      }),
    ]);
  };

  it('AC-26: demoting, disabling or deleting the only active admin → 409, nothing changed, logged denied', async () => {
    await refused(
      () => users.update(actor, USERS.admin.id, { role: 'analyst' }, ip),
      'user.update',
      USERS.admin.id,
    );
    await refused(
      () => users.update(actor, USERS.admin.id, { status: 'disabled' }, ip),
      'user.update',
      USERS.admin.id,
    );
    await refused(
      () => users.remove(actor, USERS.admin.id, ip),
      'user.delete',
      USERS.admin.id,
    );
  });

  it('AC-26: a disabled admin and a non-admin can still be changed and deleted', async () => {
    const disabled = await s.addUser('admin', 'disabled');
    await users.update(actor, disabled.id, { role: 'viewer' }, ip);
    await users.remove(actor, disabled.id, ip);
    await users.update(actor, USERS.viewer.id, { status: 'disabled' }, ip);
    expect(
      (await s.db.getRepository(User).findOneByOrFail({ id: USERS.viewer.id }))
        .status,
    ).toBe('disabled');
  });

  it('AC-26: a role given users:manage counts as an admin', async () => {
    await s.db
      .getRepository(RolePermission)
      .insert({ role: 'viewer', permission: 'users:manage' });
    // The viewer now holds users:manage, so the seed admin may go...
    await users.update(actor, USERS.admin.id, { role: 'analyst' }, ip);
    // ...and the viewer is then the last one.
    await refused(
      () => users.update(actor, USERS.viewer.id, { status: 'disabled' }, ip),
      'user.update',
      USERS.viewer.id,
    );
  });
});

describe('Users: two admins removing each other at once (spec 4)', () => {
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

  /** Active users whose role grants users:manage right now (D-94). */
  const activeManagers = async () => {
    const managers = await s.db
      .getRepository(RolePermission)
      .findBy({ permission: 'users:manage' });
    const users = await s.db.getRepository(User).findBy({ status: 'active' });
    return users.filter((u) => managers.some((m) => m.role === u.role)).length;
  };

  const removals = {
    'role change': (id: string, bearer: string) =>
      s.call('patch', `/api/users/${id}`, bearer, { role: 'analyst' }),
    disable: (id: string, bearer: string) =>
      s.call('patch', `/api/users/${id}`, bearer, { status: 'disabled' }),
    delete: (id: string, bearer: string) =>
      s.call('delete', `/api/users/${id}`, bearer),
  };

  it.each(Object.keys(removals) as (keyof typeof removals)[])(
    'AC-27: two active admins sending a %s of each other at once leave at least one active admin',
    async (kind) => {
      // The seed admin steps aside so that A and B are the only active admins.
      await s.db
        .getRepository(User)
        .update({ id: USERS.admin.id }, { status: 'disabled' });
      for (let round = 0; round < 20; round++) {
        const a = await s.freshAdmin();
        const b = await s.freshAdmin();
        const results = await Promise.all([
          removals[kind](b.id, a.token),
          removals[kind](a.id, b.token),
        ]);
        const statuses = results.map((r) => r.status);
        expect(
          await activeManagers(),
          `round ${round}: ${statuses.join(', ')}`,
        ).toBe(1);
        expect(statuses, `round ${round}`).toContain(200);
        for (const status of statuses) {
          expect([200, 401, 403, 409], `round ${round}`).toContain(status);
        }
        // Next round starts from no fresh active admin again.
        await s.db
          .getRepository(User)
          .update({ id: In([a.id, b.id]) }, { status: 'disabled' });
      }
    },
    120_000,
  );
});
