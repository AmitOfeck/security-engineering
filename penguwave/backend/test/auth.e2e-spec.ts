import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource, IsNull } from 'typeorm';
import { RefreshToken } from '../src/sessions/refresh-token.entity.js';
import { User } from '../src/users/user.entity.js';
import {
  USERS,
  decodeJwt,
  expectLogFreeOf,
  login,
  logout,
  nextIp,
  refresh,
  refreshCookie,
  refreshSetCookie,
  securityEvents,
} from './auth-helpers.js';
import { CapturingLogger, createTestApp } from './test-app.js';

const MINUTE = 60_000;

describe('Login, refresh and logout (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let logger: CapturingLogger;
  /** Every token and cookie value seen, to check none reaches the log. */
  const seen: string[] = [];

  beforeAll(async () => {
    logger = new CapturingLogger();
    app = await createTestApp({ logger });
    db = app.get(DataSource);
  });

  afterAll(async () => {
    // AC-47: nothing secret was logged by any test in this file.
    expectLogFreeOf(logger, [
      ...Object.values(USERS).flatMap((u) => [u.password, u.email]),
      ...seen,
    ]);
    const hashes = await db.getRepository(User).find();
    expectLogFreeOf(
      logger,
      hashes.map((u) => u.passwordHash),
    );
    await app.close();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function loggedIn(
    user: { email: string; password: string } = USERS.analyst,
  ) {
    const res = await login(app, user).expect(200);
    const cookie = refreshCookie(res);
    seen.push(res.body.token as string, cookie.split('=')[1]);
    return { res, cookie, token: res.body.token as string };
  }

  const expectError = (res: request.Response, message: string) => {
    expect(res.body).toEqual({ error: message });
  };

  describe('POST /api/auth/login', () => {
    it.each(['admin', 'analyst', 'viewer'] as const)(
      'AC-5: logs in the active %s with { token, user: { id, email, role } }',
      async (name) => {
        const user = USERS[name];
        const { res } = await loggedIn(user);
        expect(Object.keys(res.body).sort()).toEqual(['token', 'user']);
        expect(res.body.user).toEqual({
          id: user.id,
          email: user.email,
          role: user.role,
        });
        expect(typeof res.body.token).toBe('string');
      },
    );

    it('AC-6: the email is case-insensitive', async () => {
      await loggedIn({ ...USERS.analyst, email: 'Analyst@PenguWave.IO' });
    });

    it('AC-7: sets the refresh cookie with every required attribute', async () => {
      const { res } = await loggedIn();
      const header = refreshSetCookie(res) ?? '';
      const attributes = header.split(';').map((a) => a.trim().toLowerCase());
      expect(header.startsWith('__Secure-refresh_token=')).toBe(true);
      expect(attributes).toContain('httponly');
      expect(attributes).toContain('secure');
      expect(attributes).toContain('samesite=strict');
      expect(attributes).toContain('path=/api/auth');
      expect(attributes).toContain('max-age=3600');
      expect(attributes.some((a) => a.startsWith('domain'))).toBe(false);
    });

    it.each([
      [
        'a wrong password',
        { ...USERS.analyst, password: 'test-only-wrong-pw' },
      ],
      [
        'an unknown email',
        { email: 'nobody@penguwave.io', password: 'test-only-whatever' },
      ],
      ['a disabled user', USERS.disabled],
    ])('AC-8: %s gets the same 401 and no cookie', async (_case, user) => {
      const res = await login(app, user).expect(401);
      expectError(res, 'Invalid email or password');
      expect(refreshSetCookie(res)).toBeUndefined();
    });

    it('AC-9: an unknown email takes about as long as a wrong password', async () => {
      const time = async (user: { email: string; password: string }) => {
        const started = performance.now();
        await login(app, user).expect(401);
        return performance.now() - started;
      };
      const wrong = { ...USERS.analyst, password: 'test-only-wrong-pw' };
      const unknown = {
        email: 'nobody@penguwave.io',
        password: 'test-only-wrong-pw',
      };
      await time(wrong); // warm-up
      let wrongTotal = 0;
      let unknownTotal = 0;
      for (let i = 0; i < 10; i++) {
        wrongTotal += await time(wrong);
        unknownTotal += await time(unknown);
      }
      // Loose bound: both run one argon2 verify (~20 ms); without the dummy
      // hash the unknown email would answer in about 1 ms.
      expect(unknownTotal).toBeGreaterThan(wrongTotal * 0.5);
      expect(unknownTotal).toBeLessThan(wrongTotal * 1.5);
    });

    it.each([
      ['a missing email', { password: 'test-only-whatever' }],
      [
        'an invalid email',
        { email: 'not-an-email', password: 'test-only-whatever' },
      ],
      [
        'an email over 254 characters',
        { email: `${'a'.repeat(250)}@x.io`, password: 'p' },
      ],
      ['a missing password', { email: USERS.analyst.email }],
      ['an empty password', { email: USERS.analyst.email, password: '' }],
      [
        'a password over 128 characters',
        { email: USERS.analyst.email, password: 'p'.repeat(129) },
      ],
      ['an unknown field', { ...USERS.analyst, role: 'admin' }],
    ])('AC-10: %s is a 400', async (_case, body) => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Forwarded-For', nextIp())
        .send(body)
        .expect(400);
      expect(Object.keys(res.body)).toEqual(['error']);
      expect(typeof res.body.error).toBe('string');
    });

    it('AC-11: the access token has a fixed type, the caller and their permissions (D-150), and 15 minutes', async () => {
      const { token } = await loggedIn();
      const { header, payload } = decodeJwt(token);
      expect(header).toEqual({ alg: 'HS256', typ: 'at+jwt' });
      expect(Object.keys(payload).sort()).toEqual(
        [
          'aud',
          'email',
          'exp',
          'iat',
          'iss',
          'perms',
          'role',
          'sid',
          'sub',
        ].sort(),
      );
      expect(payload.sub).toBe(USERS.analyst.id);
      expect(payload.email).toBe(USERS.analyst.email);
      expect(payload.role).toBe('analyst');
      expect(payload.perms).toEqual(['events:read:own']);
      expect(payload.iss).toBe('penguwave');
      expect(payload.aud).toBe('penguwave-api');
      expect((payload.exp as number) - (payload.iat as number)).toBe(900);
    });

    it('AC-12: login removes sessions past their absolute end and keeps live ones', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const start = Date.now();
      const old = await loggedIn(USERS.viewer);
      const oldSid = decodeJwt(old.token).payload.sid as string;
      await refresh(app, old.cookie).expect(200); // leaves a revoked token
      vi.setSystemTime(start + 7 * 60 * MINUTE);
      const live = await loggedIn(USERS.viewer);
      const liveSid = decodeJwt(live.token).payload.sid as string;
      await refresh(app, live.cookie).expect(200);
      vi.setSystemTime(start + 8 * 60 * MINUTE);
      await loggedIn(USERS.admin);
      const tokens = db.getRepository(RefreshToken);
      expect(await tokens.countBy({ familyId: oldSid })).toBe(0);
      expect(await tokens.countBy({ familyId: liveSid })).toBe(2);
    });

    it('AC-46: logs login success and failure with the client address, never the email', async () => {
      const ip = nextIp();
      await login(app, USERS.admin, ip).expect(200);
      await login(
        app,
        { ...USERS.admin, password: 'test-only-wrong-pw' },
        ip,
      ).expect(401);
      await login(
        app,
        { email: 'nobody@penguwave.io', password: 'test-only-x' },
        ip,
      ).expect(401);
      const events = securityEvents(logger).filter((e) => e.ip === ip);
      expect(events).toEqual([
        expect.objectContaining({
          event: 'auth.login',
          actorId: 'usr-001',
          result: 'success',
        }),
        expect.objectContaining({
          event: 'auth.login',
          actorId: 'usr-001',
          result: 'failure',
        }),
        expect.objectContaining({
          event: 'auth.login',
          actorId: null,
          result: 'failure',
        }),
      ]);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('AC-17: a valid cookie returns a new token and rotates the cookie', async () => {
      const { cookie } = await loggedIn();
      const res = await refresh(app, cookie).expect(200);
      const next = refreshCookie(res);
      seen.push(res.body.token as string, next.split('=')[1]);
      expect(next).not.toBe(cookie);
      expect(res.body.user).toEqual({
        id: USERS.analyst.id,
        email: USERS.analyst.email,
        role: USERS.analyst.role,
      });
      expect(refreshSetCookie(res)).toMatch(/Max-Age=3600/);
    });

    it('AC-18: the new access token belongs to the same session', async () => {
      const { cookie, token } = await loggedIn();
      const res = await refresh(app, cookie).expect(200);
      expect(decodeJwt(res.body.token as string).payload.sid).toBe(
        decodeJwt(token).payload.sid,
      );
    });

    it.each([
      ['no cookie', undefined],
      [
        'an unknown value',
        '__Secure-refresh_token=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      ],
      ['an empty value', '__Secure-refresh_token='],
      ['a malformed value', '__Secure-refresh_token=%00%01'],
    ])(
      'AC-19: %s is a clean 401 that clears the cookie',
      async (_case, cookie) => {
        const res = await refresh(app, cookie).expect(401);
        expectError(res, 'Authentication required');
        expect(refreshSetCookie(res)).toMatch(
          /^__Secure-refresh_token=;.*Expires=Thu, 01 Jan 1970/,
        );
      },
    );

    it('AC-21: a cookie unused for 61 minutes is refused', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const { cookie } = await loggedIn();
      vi.setSystemTime(Date.now() + 61 * MINUTE);
      expectError(
        await refresh(app, cookie).expect(401),
        'Authentication required',
      );
    });

    it('AC-22: the session ends 8 hours after login; cookies never outlive it', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const start = Date.now();
      let { cookie } = await loggedIn();
      for (let minutes = 50; minutes < 8 * 60; minutes += 50) {
        vi.setSystemTime(start + minutes * MINUTE);
        const res = await refresh(app, cookie).expect(200);
        const maxAge = Number(
          /Max-Age=(\d+)/.exec(refreshSetCookie(res) ?? '')?.[1],
        );
        expect(minutes * 60 + maxAge).toBeLessThanOrEqual(8 * 60 * 60);
        cookie = refreshCookie(res);
      }
      vi.setSystemTime(start + 8 * 60 * MINUTE);
      await refresh(app, cookie).expect(401);
    });

    it('AC-23: a reused cookie ends the session and is logged', async () => {
      const { cookie } = await loggedIn();
      const rotated = refreshCookie(await refresh(app, cookie).expect(200));
      const ip = nextIp();
      expectError(
        await refresh(app, cookie, ip).expect(401),
        'Authentication required',
      );
      // The legitimate current cookie is now dead too.
      await refresh(app, rotated).expect(401);
      expect(securityEvents(logger).filter((e) => e.ip === ip)).toEqual([
        expect.objectContaining({
          event: 'auth.refresh_reuse',
          actorId: USERS.analyst.id,
          result: 'failure',
        }),
      ]);
    });

    it('AC-25: two parallel refreshes with one cookie: one wins, the session ends', async () => {
      const { cookie } = await loggedIn();
      const results = await Promise.all([
        refresh(app, cookie),
        refresh(app, cookie),
      ]);
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 401,
      ]);
      const winner = results.find((r) => r.status === 200);
      await refresh(app, refreshCookie(winner as request.Response)).expect(401);
    });

    it('AC-26: a user disabled after login cannot refresh, and the session is revoked', async () => {
      const id = 'usr-test-disable';
      await insertUser(id, 'refresh-disable@penguwave.io');
      const { cookie, token } = await loggedIn({
        email: 'refresh-disable@penguwave.io',
        password: TEST_PW,
      });
      await db.getRepository(User).update({ id }, { status: 'disabled' });
      expectError(
        await refresh(app, cookie).expect(401),
        'Authentication required',
      );
      const sid = decodeJwt(token).payload.sid as string;
      expect(
        await db
          .getRepository(RefreshToken)
          .countBy({ familyId: sid, revokedAt: IsNull() }),
      ).toBe(0);
    });

    it('AC-27: a user deleted after login cannot refresh', async () => {
      const id = 'usr-test-delete';
      await insertUser(id, 'refresh-delete@penguwave.io');
      const { cookie } = await loggedIn({
        email: 'refresh-delete@penguwave.io',
        password: TEST_PW,
      });
      await db.getRepository(User).delete({ id });
      expectError(
        await refresh(app, cookie).expect(401),
        'Authentication required',
      );
    });

    it('AC-46: a successful refresh writes no security log line', async () => {
      const { cookie } = await loggedIn();
      const ip = nextIp();
      await refresh(app, cookie, ip).expect(200);
      expect(securityEvents(logger).filter((e) => e.ip === ip)).toEqual([]);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('AC-28: ends the session, clears the cookie and is logged', async () => {
      const { cookie } = await loggedIn();
      const ip = nextIp();
      const res = await logout(app, cookie, ip).expect(200);
      expect(res.body).toEqual({ message: 'Logged out' });
      expect(refreshSetCookie(res)).toMatch(
        /^__Secure-refresh_token=;.*Path=\/api\/auth/,
      );
      await refresh(app, cookie).expect(401);
      expect(securityEvents(logger).filter((e) => e.ip === ip)).toEqual([
        expect.objectContaining({
          event: 'auth.logout',
          actorId: USERS.analyst.id,
          result: 'success',
        }),
      ]);
    });

    it('AC-29: succeeds without a cookie, with an unknown one, and twice in a row', async () => {
      const ip = nextIp();
      for (const cookie of [undefined, '__Secure-refresh_token=unknown']) {
        expect((await logout(app, cookie, ip).expect(200)).body).toEqual({
          message: 'Logged out',
        });
      }
      const { cookie } = await loggedIn();
      await logout(app, cookie).expect(200);
      await logout(app, cookie).expect(200);
      expect(securityEvents(logger).filter((e) => e.ip === ip)).toEqual([]);
    });
  });

  const TEST_PW = 'test-only-extra-user-pw';
  async function insertUser(id: string, email: string) {
    const { hashPassword } = await import('../src/common/password.js');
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
  }
});
