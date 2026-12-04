import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CapturingLogger, createTestApp } from './test-app.js';
import { Public } from '../src/auth/decorators/auth.decorators.js';

// Test-only route for the request pipeline; no token needed.
@Public()
@Controller('test-errors')
class ThrowingController {
  @Get()
  fail(): never {
    throw new Error('database password is hunter2 at /srv/app/db.ts:42');
  }
}

/** AC-20: an error body is exactly one key, `error`, holding a string. */
function expectErrorShape(body: unknown): void {
  expect(Object.keys(body as object)).toEqual(['error']);
  expect(typeof (body as { error: unknown }).error).toBe('string');
}

describe('Errors and health (e2e)', () => {
  let app: INestApplication;
  let logger: CapturingLogger;

  beforeAll(async () => {
    logger = new CapturingLogger();
    app = await createTestApp({ controllers: [ThrowingController], logger });
  });

  afterAll(async () => {
    await app.close();
  });

  it('AC-13: GET /api/health returns exactly { status: "ok" } without authentication', async () => {
    const res = await request(app.getHttpServer()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('AC-14: an unknown route returns 404 { error: "Not found" } without echoing the path', async () => {
    const res = await request(app.getHttpServer()).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
    expectErrorShape(res.body);
  });

  it('AC-19: an unexpected exception returns a generic 500 and logs the details', async () => {
    const res = await request(app.getHttpServer()).get('/api/test-errors');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expectErrorShape(res.body);
    expect(res.text).not.toContain('hunter2');
    expect(res.text).not.toContain('db.ts');
    expect(
      JSON.stringify(logger.entries, (_k, v: unknown) =>
        v instanceof Error ? `${v.message} ${v.stack}` : v,
      ),
    ).toContain('hunter2');
  });
});
