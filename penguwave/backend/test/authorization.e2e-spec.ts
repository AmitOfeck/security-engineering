import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../src/auth/decorators/auth.decorators.js';
import { RolePermission } from '../src/users/role-permission.entity.js';
import { USERS, accessToken, nextIp } from './auth-helpers.js';
import { createTestApp } from './test-app.js';

/** Test-only route that shows what controllers receive as the caller. */
@Controller('test-whoami')
class WhoAmIController {
  @Get()
  whoami(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }
}

describe('Authorization: the caller on the request (spec 3)', () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [WhoAmIController] });
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  const whoami = (token: string) =>
    request(app.getHttpServer())
      .get('/api/test-whoami')
      .set('X-Forwarded-For', nextIp())
      .set('Authorization', `Bearer ${token}`);

  it('AC-39: controllers get exactly id, email, role, status and permissions, never the hash', async () => {
    const token = await accessToken(app, USERS.admin);
    const { body } = await whoami(token).expect(200);
    expect(Object.keys(body as object).sort()).toEqual([
      'email',
      'id',
      'permissions',
      'role',
      'status',
    ]);
    expect(body).toEqual({
      id: USERS.admin.id,
      email: USERS.admin.email,
      role: 'admin',
      status: 'active',
      permissions: expect.arrayContaining(['users:manage', 'events:read:all']),
    });
    expect((body as AuthenticatedUser).permissions).toHaveLength(2);
  });

  it('AC-14: permission strings the code does not know are dropped', async () => {
    const repo = db.getRepository(RolePermission);
    await repo.insert({ role: 'viewer', permission: 'events:read:any' });
    try {
      const token = await accessToken(app, USERS.viewer);
      const { body } = await whoami(token).expect(200);
      expect((body as AuthenticatedUser).permissions).toEqual([
        'events:read:own',
      ]);
    } finally {
      await repo.delete({ role: 'viewer', permission: 'events:read:any' });
    }
  });

  it('AC-13: a permission added in the database shows on the next request with the same token', async () => {
    const repo = db.getRepository(RolePermission);
    const token = await accessToken(app, USERS.viewer);
    await repo.insert({ role: 'viewer', permission: 'events:read:all' });
    try {
      const { body } = await whoami(token).expect(200);
      expect((body as AuthenticatedUser).permissions.sort()).toEqual([
        'events:read:all',
        'events:read:own',
      ]);
    } finally {
      await repo.delete({ role: 'viewer', permission: 'events:read:all' });
    }
  });
});
