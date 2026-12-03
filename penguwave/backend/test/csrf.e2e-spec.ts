import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  USERS,
  login,
  nextIp,
  refresh,
  refreshCookie,
} from './auth-helpers.js';
import { createTestApp } from './test-app.js';

describe('Cross-site request protection (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function cookie() {
    return refreshCookie(await login(app, USERS.analyst).expect(200));
  }

  const post = (path: string, value: string, headers: Record<string, string>) =>
    request(app.getHttpServer())
      .post(path)
      .set('X-Forwarded-For', nextIp())
      .set('Cookie', value)
      .set(headers);

  it.each([
    ['Sec-Fetch-Site: cross-site', { 'Sec-Fetch-Site': 'cross-site' }],
    [
      'Sec-Fetch-Site: same-site (a sibling subdomain)',
      { 'Sec-Fetch-Site': 'same-site' },
    ],
    [
      'a foreign Origin without Fetch Metadata',
      { Origin: 'https://evil.example' },
    ],
  ])(
    'AC-44: %s is a 403 on refresh and logout, and the session survives',
    async (_case, headers) => {
      const value = await cookie();
      for (const path of ['/api/auth/refresh', '/api/auth/logout']) {
        const res = await post(path, value, headers).expect(403);
        expect(Object.keys(res.body)).toEqual(['error']);
        expect(typeof res.body.error).toBe('string');
      }
      // Neither request reached the handler: the cookie still works.
      await refresh(app, value).expect(200);
    },
  );

  it('AC-44: a cross-site login is refused too (login CSRF)', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', nextIp())
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ email: USERS.analyst.email, password: USERS.analyst.password })
      .expect(403);
  });

  it.each([
    ['Sec-Fetch-Site: same-origin', { 'Sec-Fetch-Site': 'same-origin' }],
    // As behind the Vite proxy, which keeps the browser's Host header.
    [
      'an Origin matching Host',
      { Origin: 'http://localhost:5173', Host: 'localhost:5173' },
    ],
    ['no browser headers (a non-browser client)', {}],
  ])('AC-44: %s works', async (_case, headers) => {
    await post('/api/auth/refresh', await cookie(), headers).expect(200);
  });

  it.each(['/api/auth/refresh', '/api/auth/logout'])(
    'AC-45: GET %s is a 404 (POST only)',
    async (path) => {
      const res = await request(app.getHttpServer()).get(path).expect(404);
      expect(res.body).toEqual({ error: 'Not found' });
    },
  );
});
