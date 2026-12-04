import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { REFRESH_COOKIE } from '../src/auth/auth.constants.js';
import type { CapturingLogger } from './test-app.js';

/** Seed users of D-19 with the test-only passwords from setup-env.ts. */
export const USERS = {
  admin: {
    id: 'usr-001',
    email: 'admin@penguwave.io',
    role: 'admin',
    password: process.env.SEED_ADMIN_PASSWORD ?? '',
  },
  analyst: {
    id: 'usr-002',
    email: 'analyst@penguwave.io',
    role: 'analyst',
    password: process.env.SEED_ANALYST_PASSWORD ?? '',
  },
  viewer: {
    id: 'usr-003',
    email: 'viewer@penguwave.io',
    role: 'viewer',
    password: process.env.SEED_VIEWER_PASSWORD ?? '',
  },
  disabled: {
    id: 'usr-004',
    email: 'disabled@penguwave.io',
    role: 'analyst',
    password: process.env.SEED_DISABLED_PASSWORD ?? '',
  },
} as const;

let clients = 0;

/**
 * A new client address for each call. Tests run behind a trusted loopback
 * proxy (setup-env.ts), so this is the address the app sees, and tests that
 * are not about rate limits never share a limit.
 */
export function nextIp(): string {
  clients++;
  return `10.${(clients >> 16) & 255}.${(clients >> 8) & 255}.${clients & 255}`;
}

export function login(
  app: INestApplication,
  user: { email: string; password: string },
  ip = nextIp(),
) {
  return request(app.getHttpServer())
    .post('/api/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email: user.email, password: user.password });
}

export function refresh(app: INestApplication, cookie?: string, ip = nextIp()) {
  const req = request(app.getHttpServer())
    .post('/api/auth/refresh')
    .set('X-Forwarded-For', ip);
  return cookie ? req.set('Cookie', cookie) : req;
}

export function logout(app: INestApplication, cookie?: string, ip = nextIp()) {
  const req = request(app.getHttpServer())
    .post('/api/auth/logout')
    .set('X-Forwarded-For', ip);
  return cookie ? req.set('Cookie', cookie) : req;
}

export function me(app: INestApplication, token?: string, ip = nextIp()) {
  const req = request(app.getHttpServer())
    .get('/api/auth/me')
    .set('X-Forwarded-For', ip);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
}

/** Logs in and returns the access token, failing the test if login fails. */
export async function accessToken(
  app: INestApplication,
  user: { email: string; password: string },
): Promise<string> {
  const res = await login(app, user).expect(200);
  return (res.body as { token: string }).token;
}

/** The raw `Set-Cookie` header for the refresh cookie, if the response set one. */
export function refreshSetCookie(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown;
  const all = Array.isArray(raw) ? (raw as string[]) : [];
  return all.find((c) => c.startsWith(`${REFRESH_COOKIE}=`));
}

/** `name=value` to send back, as a browser would. */
export function refreshCookie(res: request.Response): string {
  const header = refreshSetCookie(res);
  if (!header) {
    throw new Error('response did not set the refresh cookie');
  }
  return header.split(';')[0];
}

export function decodeJwt(token: string): {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
} {
  const [header, payload] = token
    .split('.')
    .slice(0, 2)
    .map(
      (part) =>
        JSON.parse(Buffer.from(part, 'base64url').toString()) as Record<
          string,
          unknown
        >,
    );
  return { header, payload };
}

/** Security-log entries (D-21) captured from the app's logger. */
export function securityEvents(
  logger: CapturingLogger,
): Record<string, unknown>[] {
  return logger.entries
    .filter(
      (args): args is unknown[] =>
        Array.isArray(args) && args[args.length - 1] === 'Security',
    )
    .map((args) => args[0] as Record<string, unknown>);
}

/** AC-47: none of these values may appear anywhere in the captured log. */
export function expectLogFreeOf(
  logger: CapturingLogger,
  secrets: (string | undefined)[],
): void {
  const text = JSON.stringify(logger.entries);
  for (const secret of secrets) {
    if (secret) {
      expect(text).not.toContain(secret);
    }
  }
}
