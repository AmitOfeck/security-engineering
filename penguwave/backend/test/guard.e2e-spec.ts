import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService, Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IS_PUBLIC } from '../src/auth/decorators/auth.decorators.js';
import { User } from '../src/users/user.entity.js';
import {
  USERS,
  decodeJwt,
  expectLogFreeOf,
  login,
  logout,
  me,
  nextIp,
  refresh,
  refreshCookie,
  securityEvents,
} from './auth-helpers.js';
import { CapturingLogger } from './test-app.js';

const MINUTE = 60_000;
const KEY = Buffer.from(process.env.JWT_SECRET ?? '', 'base64');

const b64 = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/** Builds a token by hand, the way an attacker would, without the app's code. */
function forge(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  key: Buffer | null = KEY,
  hmac: 'sha256' | 'sha512' = 'sha256',
): string {
  const unsigned = `${b64(header)}.${b64(payload)}`;
  const signature = key
    ? createHmac(hmac, key).update(unsigned).digest('base64url')
    : '';
  return `${unsigned}.${signature}`;
}

describe('Global authentication guard (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let logger: CapturingLogger;
  const seen: string[] = [];

  beforeAll(async () => {
    logger = new CapturingLogger();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();
    const nest = moduleRef.createNestApplication<NestExpressApplication>({
      logger,
    });
    configureApp(nest);
    app = await nest.init();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    expectLogFreeOf(logger, [
      ...Object.values(USERS).map((u) => u.password),
      ...seen,
    ]);
    await app.close();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function session(
    user: { email: string; password: string } = USERS.analyst,
  ) {
    const res = await login(app, user).expect(200);
    const token = res.body.token as string;
    const cookie = refreshCookie(res);
    seen.push(token, cookie.split('=')[1]);
    const { header, payload } = decodeJwt(token);
    return { token, cookie, header, payload };
  }

  /** Valid claims for a live session, to vary one thing at a time. */
  async function validClaims() {
    const { header, payload } = await session();
    return { header, payload };
  }

  async function expectRejected(token: string | undefined, logged: boolean) {
    const ip = nextIp();
    const res = await me(app, token, ip).expect(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
    const events = securityEvents(logger).filter((e) => e.ip === ip);
    expect(events).toEqual(
      logged
        ? [
            expect.objectContaining({
              event: 'auth.token_rejected',
              result: 'denied',
            }),
          ]
        : [],
    );
  }

  it('AC-41: a valid token passes', async () => {
    const { token } = await session();
    await me(app, token).expect(200);
  });

  it('AC-30: no Authorization header is a clean 401', async () => {
    await expectRejected(undefined, false);
  });

  it.each([
    ['another scheme', 'Basic dXNlcjpwYXNz'],
    ['Bearer without a token', 'Bearer'],
    ['two spaces', 'Bearer  x'],
    ['a malformed token', 'Bearer abc'],
    ['three random segments', 'Bearer aaa.bbb.ccc'],
  ])('AC-31: %s is a clean 401', async (_case, value) => {
    const res = await me(app).set('Authorization', value).expect(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
  });

  it('AC-32: a token signed with another secret is rejected and logged', async () => {
    const { header, payload } = await validClaims();
    await expectRejected(forge(header, payload, Buffer.alloc(32, 9)), true);
  });

  it('AC-33: alg none without a signature is rejected and logged', async () => {
    const { payload } = await validClaims();
    await expectRejected(
      forge({ alg: 'none', typ: 'at+jwt' }, payload, null),
      true,
    );
  });

  it('AC-34: HS512 with the right secret is rejected (algorithm pinned)', async () => {
    const { payload } = await validClaims();
    await expectRejected(
      forge({ alg: 'HS512', typ: 'at+jwt' }, payload, KEY, 'sha512'),
      true,
    );
  });

  it('AC-35: a modified payload with the original signature is rejected', async () => {
    const { token, payload } = await session(USERS.analyst);
    const [header, , signature] = token.split('.');
    const tampered = `${header}.${b64({ ...payload, sub: USERS.admin.id, role: 'admin' })}.${signature}`;
    await expectRejected(tampered, true);
  });

  it.each([
    [
      'a wrong typ',
      (h: Record<string, unknown>, p: Record<string, unknown>) => [
        { ...h, typ: 'JWT' },
        p,
      ],
    ],
    [
      'no typ',
      (h: Record<string, unknown>, p: Record<string, unknown>) => [
        { alg: h.alg },
        p,
      ],
    ],
    [
      'a wrong iss',
      (h: Record<string, unknown>, p: Record<string, unknown>) => [
        h,
        { ...p, iss: 'other' },
      ],
    ],
    [
      'a wrong aud',
      (h: Record<string, unknown>, p: Record<string, unknown>) => [
        h,
        { ...p, aud: 'other-api' },
      ],
    ],
    [
      'no sid',
      (
        h: Record<string, unknown>,
        { sid: _s, ...p }: Record<string, unknown>,
      ) => [h, p],
    ],
    [
      'no iat',
      (
        h: Record<string, unknown>,
        { iat: _i, ...p }: Record<string, unknown>,
      ) => [h, p],
    ],
    [
      'no exp',
      (
        h: Record<string, unknown>,
        { exp: _e, ...p }: Record<string, unknown>,
      ) => [h, p],
    ],
  ])(
    'AC-36: right secret but %s is rejected and logged',
    async (_case, change) => {
      const { header, payload } = await validClaims();
      const [h, p] = change(header, payload);
      await expectRejected(forge(h, p), true);
    },
  );

  it('AC-37: a token 16 minutes old is a clean 401 and is not logged', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { token } = await session();
    vi.setSystemTime(Date.now() + 16 * MINUTE);
    await expectRejected(token, false);
  });

  // D-150: ordinary routes trust the token until it expires; routes that
  // need `users:manage` check the database on every request.
  function adminRoute(token: string, ip = nextIp()) {
    return request(app.getHttpServer())
      .get('/api/users')
      .set('X-Forwarded-For', ip)
      .set('Authorization', `Bearer ${token}`);
  }

  async function expectAdminRefused(token: string) {
    const res = await adminRoute(token).expect(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
  }

  async function adminSession(email: string) {
    const id = await addUser(email, 'admin');
    const s = await session({ email, password: TEST_PW });
    await adminRoute(s.token).expect(200);
    return { id, ...s };
  }

  it('AC-38: a user disabled after login: admin routes refuse at once, reads until the token expires, refresh fails', async () => {
    const { id, token, cookie } = await adminSession(
      'guard-disable@penguwave.io',
    );
    await db.getRepository(User).update({ id }, { status: 'disabled' });
    await expectAdminRefused(token);
    await me(app, token).expect(200);
    await refresh(app, cookie).expect(401);
  });

  it('AC-39: a user deleted after login: admin routes refuse at once, reads until the token expires, refresh fails', async () => {
    const { id, token, cookie } = await adminSession(
      'guard-delete@penguwave.io',
    );
    await db.getRepository(User).delete({ id });
    await expectAdminRefused(token);
    await me(app, token).expect(200);
    await refresh(app, cookie).expect(401);
  });

  it('AC-40: a fresh token for a session past its absolute end is refused on admin routes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { header, payload } = await adminSession(
      'guard-absolute@penguwave.io',
    );
    vi.setSystemTime(Date.now() + 8 * 60 * MINUTE);
    const now = Math.floor(Date.now() / 1000);
    await expectAdminRefused(
      forge(header, { ...payload, iat: now, exp: now + 900 }),
    );
  });

  it('AC-24: after refresh-token reuse, admin routes refuse the session token at once', async () => {
    const { token, cookie } = await adminSession('guard-reuse@penguwave.io');
    await refresh(app, cookie).expect(200);
    await refresh(app, cookie).expect(401); // reuse
    await expectAdminRefused(token);
  });

  it('AC-28: after logout, admin routes refuse the session token at once; reads until it expires', async () => {
    const { token, cookie } = await adminSession('guard-logout@penguwave.io');
    await logout(app, cookie).expect(200);
    await expectAdminRefused(token);
    await me(app, token).expect(200);
  });

  it('AC-44: an ordinary route does not read the database: the token is enough until it expires', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const id = await addUser('guard-stateless@penguwave.io');
    const { token } = await session({
      email: 'guard-stateless@penguwave.io',
      password: TEST_PW,
    });
    await db.getRepository(User).delete({ id });
    await me(app, token).expect(200);
    vi.setSystemTime(Date.now() + 16 * MINUTE);
    await expectRejected(token, false);
  });

  it('AC-45: the token claims are checked: an unknown role is rejected, unknown permissions grant nothing', async () => {
    const { header, payload } = await validClaims();
    await expectRejected(forge(header, { ...payload, role: 'root' }), true);
    const token = forge(header, {
      ...payload,
      perms: ['events:read:own', 'everything'],
    });
    const body = (await me(app, token).expect(200)).body as {
      permissions: string[];
    };
    expect(body.permissions).toEqual(['events:read:own']);
  });

  // Spec 5b AC-20 extended this check with `permissions` (D-104).
  it('AC-43: /me returns exactly id, email, role, status and permissions, from the token; a role change shows after refresh', async () => {
    const id = await addUser('guard-me@penguwave.io');
    const { token, cookie } = await session({
      email: 'guard-me@penguwave.io',
      password: TEST_PW,
    });
    expect((await me(app, token).expect(200)).body).toEqual({
      id,
      email: 'guard-me@penguwave.io',
      role: 'analyst',
      status: 'active',
      permissions: ['events:read:own'],
    });
    await db.getRepository(User).update({ id }, { role: 'admin' });
    expect((await me(app, token).expect(200)).body).toMatchObject({
      role: 'analyst',
    });
    const fresh = (await refresh(app, cookie).expect(200)).body.token as string;
    seen.push(fresh);
    const after = (await me(app, fresh).expect(200)).body as {
      role: string;
      permissions: string[];
    };
    expect(after.role).toBe('admin');
    expect(after.permissions).toEqual(['events:read:all', 'users:manage']);
  });

  it.each([
    ['admin', ['events:read:all', 'users:manage']],
    ['analyst', ['events:read:own']],
    ['viewer', ['events:read:own']],
  ] as const)(
    'spec 5b AC-20: /me gives the %s its sorted permissions',
    async (name, permissions) => {
      const user = USERS[name];
      const { token } = await session(user);
      expect((await me(app, token).expect(200)).body).toEqual({
        id: user.id,
        email: user.email,
        role: user.role,
        status: 'active',
        permissions,
      });
    },
  );

  it('AC-42: the only public routes are login, refresh, logout and health', async () => {
    const reflector = app.get(Reflector);
    const publicRoutes: string[] = [];
    for (const wrapper of app.get(DiscoveryService).getControllers()) {
      const controller = wrapper.metatype as
        (new (...args: never[]) => unknown) | null;
      if (!controller) continue;
      const prototype = controller.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(prototype)) {
        const handler = prototype[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        if (
          reflector.getAllAndOverride<boolean>(IS_PUBLIC, [handler, controller])
        ) {
          publicRoutes.push(`${controller.name}.${name}`);
        }
      }
    }
    expect(publicRoutes.sort()).toEqual([
      'AuthController.login',
      'AuthController.logout',
      'AuthController.refresh',
      'HealthController.check',
    ]);
    await me(app).expect(401);
  });

  const TEST_PW = 'test-only-guard-user-pw';
  let added = 0;
  async function addUser(
    email: string,
    role: 'admin' | 'analyst' = 'analyst',
  ): Promise<string> {
    const { hashPassword } = await import('../src/common/password.js');
    const id = `usr-guard-${++added}`;
    const now = new Date().toISOString();
    await db.getRepository(User).insert({
      id,
      email,
      passwordHash: await hashPassword(TEST_PW),
      role,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    return id;
  }
});
