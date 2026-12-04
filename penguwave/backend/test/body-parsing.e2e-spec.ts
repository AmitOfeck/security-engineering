import { Body, Controller, type INestApplication, Post } from '@nestjs/common';
import { IsString } from 'class-validator';
import request from 'supertest';
import { createTestApp } from './test-app.js';
import { Public } from '../src/auth/decorators/auth.decorators.js';

class NoteDto {
  @IsString()
  text: string;
}

// Test-only route for the request pipeline; no token needed.
@Public()
@Controller('test-body')
class BodyController {
  @Post()
  create(@Body() body: NoteDto): { length: number } {
    return { length: body.text.length };
  }
}

function post(app: INestApplication, body: string) {
  return request(app.getHttpServer())
    .post('/api/test-body')
    .set('Content-Type', 'application/json')
    .send(body);
}

/** No HTML, no stack trace: exactly `{ "error": string }`. */
function expectCleanError(res: request.Response): void {
  expect(res.headers['content-type']).toMatch(/^application\/json/);
  expect(Object.keys(res.body as object)).toEqual(['error']);
  expect(typeof (res.body as { error: unknown }).error).toBe('string');
  expect(res.text).not.toMatch(/<html|<pre|at .*\.js:\d+/i);
}

describe('Body parsing (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [BodyController] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('accepts a body just under 10 kB', async () => {
    const text = 'x'.repeat(10 * 1024 - 20);
    const res = await post(app, JSON.stringify({ text }));
    expect(res.status).toBe(201);
  });

  it('AC-18: a JSON body over 10 kB returns 413 { error: "Payload too large" }', async () => {
    const res = await post(
      app,
      JSON.stringify({ text: 'x'.repeat(11 * 1024) }),
    );
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Payload too large' });
    expectCleanError(res);
  });

  it('AC-17: malformed JSON returns 400 with a JSON error, no HTML and no stack trace', async () => {
    const res = await post(app, '{"text":');
    expect(res.status).toBe(400);
    expectCleanError(res);
  });

  it('AC-17: the malformed-JSON message does not quote the request body', async () => {
    const res = await post(app, '{secret-input}');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed JSON body' });
  });
});
