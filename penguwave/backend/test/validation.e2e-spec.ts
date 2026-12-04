import { Body, Controller, type INestApplication, Post } from '@nestjs/common';
import { IsInt, IsString, MaxLength, Min } from 'class-validator';
import request from 'supertest';
import { createTestApp } from './test-app.js';
import { Public } from '../src/auth/decorators/auth.decorators.js';

class ExampleDto {
  @IsString()
  @MaxLength(20)
  name: string;

  @IsInt()
  @Min(0)
  count: number;
}

// Test-only route for the request pipeline; no token needed.
@Public()
@Controller('test-validation')
class ValidationController {
  @Post()
  create(@Body() body: ExampleDto): { name: string; count: number } {
    return { name: body.name, count: body.count };
  }
}

function post(app: INestApplication, body: string) {
  return request(app.getHttpServer())
    .post('/api/test-validation')
    .set('Content-Type', 'application/json')
    .send(body);
}

function expectSingleStringError(body: unknown): string {
  expect(Object.keys(body as object)).toEqual(['error']);
  const { error } = body as { error: unknown };
  expect(typeof error).toBe('string');
  return error as string;
}

describe('Request validation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ValidationController] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('accepts a valid body', async () => {
    const res = await post(app, '{"name":"a","count":1}');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ name: 'a', count: 1 });
  });

  it('AC-15: rejects an unknown field with 400 naming the field', async () => {
    const res = await post(app, '{"name":"a","count":1,"role":"admin"}');
    expect(res.status).toBe(400);
    expect(expectSingleStringError(res.body)).toContain('role');
  });

  it('AC-15: rejects a __proto__ key and leaves prototypes untouched', async () => {
    const res = await post(
      app,
      '{"name":"a","count":1,"__proto__":{"isAdmin":true}}',
    );
    expect(res.status).toBe(400);
    expectSingleStringError(res.body);
    expect(({} as { isAdmin?: boolean }).isAdmin).toBeUndefined();
  });

  // Found by black-box QA of spec 3 (F-2): these names exist on
  // Object.prototype, so the validation library took them as known fields.
  it.each(['constructor', 'toString', 'valueOf', 'hasOwnProperty'])(
    'AC-15: rejects a field named %s with 400 naming the field',
    async (name) => {
      const res = await post(app, `{"name":"a","count":1,"${name}":1}`);
      expect(res.status).toBe(400);
      expect(expectSingleStringError(res.body)).toContain(name);
    },
  );

  // Found by black-box QA of spec 3 (F-1): Postgres cannot store a NUL in text.
  it('AC-16: rejects a NUL character in a string with 400 (D-90)', async () => {
    const res = await post(app, '{"name":"a\\u0000b","count":1}');
    expect(res.status).toBe(400);
    expect(expectSingleStringError(res.body)).toContain('name');
  });

  it('AC-16: rejects a wrong type with one string message', async () => {
    const res = await post(app, '{"name":"a","count":"many"}');
    expect(res.status).toBe(400);
    expect(expectSingleStringError(res.body)).toContain('count');
  });

  it('AC-16: rejects a too-long string with one string message', async () => {
    const res = await post(app, `{"name":"${'x'.repeat(21)}","count":1}`);
    expect(res.status).toBe(400);
    expect(expectSingleStringError(res.body)).toContain('name');
  });

  it('AC-16: joins several violations into one string', async () => {
    const res = await post(app, '{}');
    expect(res.status).toBe(400);
    const message = expectSingleStringError(res.body);
    expect(message).toContain('name');
    expect(message).toContain('count');
  });
});
