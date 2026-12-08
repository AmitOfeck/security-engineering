import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  USERS,
  expectLogFreeOf,
  login,
  logout,
  nextIp,
  refresh,
  refreshCookie,
  securityEvents,
} from './auth-helpers.js';
import { startBuiltApp } from './built-app.js';
import { CapturingLogger, createTestApp } from './test-app.js';

const wrong = (user: { email: string }) => ({
  email: user.email,
  password: 'test-only-wrong-pw',
});

function expectTooMany(res: request.Response) {
  expect(res.status).toBe(429);
  expect(res.body).toEqual({ error: 'Too many requests' });
  expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
}

describe('Rate limits on authentication (e2e, real limits)', () => {
  let app: INestApplication;
  let logger: CapturingLogger;

  beforeEach(async () => {
    // A fresh app per test: the in-memory counters start empty.
    logger = new CapturingLogger();
    app = await createTestApp({ logger });
  });

  afterEach(async () => {
    // AC-47: no password or login email reaches the log, even when blocked.
    expectLogFreeOf(logger, [
      ...Object.values(USERS).flatMap((u) => [u.password, u.email]),
      'test-only-wrong-pw',
      'nobody@penguwave.io',
      'target@penguwave.io',
    ]);
    await app.close();
  });

  it('AC-13: the 6th login for one address and email within 15 minutes is a 429', async () => {
    const ip = nextIp();
    for (let i = 0; i < 5; i++) {
      await login(app, wrong(USERS.analyst), ip).expect(401);
    }
    expectTooMany(await login(app, wrong(USERS.analyst), ip));
    // Another address with the same email is not locked out.
    await login(app, USERS.analyst).expect(200);
  });

  it('AC-4 (spec 6): a fullwidth look-alike shares the counter of the plain email (D-139)', async () => {
    const ip = nextIp();
    const lookAlike = { email: '\uff41nalyst@penguwave.io' };
    for (let i = 0; i < 3; i++) {
      await login(app, wrong(USERS.analyst), ip).expect(401);
    }
    for (let i = 0; i < 2; i++) {
      await login(app, wrong(lookAlike), ip).expect(401);
    }
    expectTooMany(await login(app, wrong(USERS.analyst), ip));
  });

  it('AC-16: a block is identical for any email and a correct password does not lift it', async () => {
    const ip = nextIp();
    for (let i = 0; i < 5; i++) {
      await login(app, wrong(USERS.analyst), ip).expect(401);
    }
    const known = await login(app, USERS.analyst, ip);
    expectTooMany(known);

    const ip2 = nextIp();
    const unknown = {
      email: 'nobody@penguwave.io',
      password: 'test-only-wrong-pw',
    };
    for (let i = 0; i < 5; i++) {
      await login(app, unknown, ip2).expect(401);
    }
    const res = await login(app, unknown, ip2);
    expectTooMany(res);
    expect(res.body).toEqual(known.body);
  });

  it(
    'AC-14: after 100 attempts for one email from many addresses, the next is a 429',
    { timeout: 30_000 },
    async () => {
      const target = {
        email: 'target@penguwave.io',
        password: 'test-only-wrong-pw',
      };
      for (let i = 0; i < 100; i++) {
        await login(app, target).expect(401);
      }
      expectTooMany(await login(app, target));
      // The limit is per email: someone else from a new address still logs in.
      await login(app, USERS.viewer).expect(200);
    },
  );

  it('AC-15: the 21st login or refresh in a minute from one address is a 429', async () => {
    // Logout does not count since D-114; login and refresh share the budget.
    const ip = nextIp();
    for (let i = 0; i < 20; i++) {
      await logout(app, undefined, ip).expect(200);
      await refresh(app, undefined, ip).expect(401);
    }
    expectTooMany(await refresh(app, undefined, ip));
    expectTooMany(await login(app, USERS.admin, ip));
    // Another address is not affected.
    await refresh(app).expect(401);
  });

  it('QA F-1: logout still ends the session after the address used up its auth budget (D-114)', async () => {
    const ip = nextIp();
    const session = await login(app, USERS.analyst, ip).expect(200);
    const cookie = refreshCookie(session);
    for (let i = 0; i < 19; i++) {
      await refresh(app, undefined, ip).expect(401);
    }
    expectTooMany(await refresh(app, undefined, ip));

    const out = await logout(app, cookie, ip).expect(200);
    expect(out.body).toEqual({ message: 'Logged out' });
    // The session is revoked on the server: the cookie fails from anywhere.
    await refresh(app, cookie).expect(401);
  });

  it('AC-15: /me and health are not rate limited', async () => {
    const ip = nextIp();
    for (let i = 0; i < 25; i++) {
      await request(app.getHttpServer())
        .get('/api/health')
        .set('X-Forwarded-For', ip)
        .expect(200);
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('X-Forwarded-For', ip)
        .expect(401);
    }
  });

  it('AC-46: a blocked request is logged with the client address', async () => {
    const ip = nextIp();
    for (let i = 0; i < 20; i++) {
      await refresh(app, undefined, ip).expect(401);
    }
    await refresh(app, undefined, ip).expect(429);
    expect(securityEvents(logger).filter((e) => e.ip === ip)).toEqual([
      expect.objectContaining({
        event: 'auth.rate_limited',
        actorId: null,
        result: 'denied',
      }),
    ]);
  });

  it(
    'AC-49: without TRUST_PROXY, a forged X-Forwarded-For is ignored',
    { timeout: 30_000 },
    async () => {
      const port = 40000 + Math.floor(Math.random() * 20000);
      const built = await startBuiltApp({
        DB_TYPE: 'sqlite',
        DB_PATH: ':memory:',
        PORT: String(port),
        SEED_ADMIN_PASSWORD: USERS.admin.password,
        SEED_ANALYST_PASSWORD: USERS.analyst.password,
        SEED_VIEWER_PASSWORD: USERS.viewer.password,
        SEED_DISABLED_PASSWORD: USERS.disabled.password,
        // No TRUST_PROXY: clients connect directly.
      });
      try {
        const { url } = built;
        // A client that forges a new address on every request still shares
        // one counter: its real (socket) address.
        for (let i = 0; i < 20; i++) {
          await request(url)
            .post('/api/auth/refresh')
            .set('X-Forwarded-For', nextIp())
            .expect(401);
        }
        const forged = nextIp();
        await request(url)
          .post('/api/auth/refresh')
          .set('X-Forwarded-For', forged)
          .expect(429);
        const logged = built
          .output()
          .split('\n')
          .filter((line) => line.includes('auth.rate_limited'));
        expect(logged).toHaveLength(1);
        expect(logged[0]).not.toContain(forged);
        expect(logged[0]).toMatch(/127\.0\.0\.1/);
        // AC-47: the built app's output holds no seed password either.
        for (const user of Object.values(USERS)) {
          expect(built.output()).not.toContain(user.password);
        }
      } finally {
        built.stop();
      }
    },
  );
});
