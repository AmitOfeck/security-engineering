import {
  Controller,
  Get,
  type INestApplication,
  RequestMethod,
} from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryModule, DiscoveryService, Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  type AuthenticatedUser,
  CurrentUser,
  IS_PUBLIC,
} from '../src/auth/decorators/auth.decorators.js';
import {
  Authenticated,
  AuthenticatedOnly,
  RequirePermissions,
  RequiredPermissions,
} from '../src/auth/decorators/permissions.decorators.js';
import { RolePermission } from '../src/users/role-permission.entity.js';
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

/** Test-only route that shows what controllers receive as the caller. */
@Authenticated()
@Controller('test-whoami')
class WhoAmIController {
  @Get()
  whoami(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }
}

/** Test-only route that nobody marked: must be refused (D-77). */
@Controller('test-unmarked')
class UnmarkedController {
  @Get()
  open(): { ok: true } {
    return { ok: true };
  }
}

/** Mixed markers: the method's permission wins over the class's marker. */
@Authenticated()
@Controller('test-mixed')
class MixedController {
  @RequirePermissions('users:manage')
  @Get()
  adminOnly(): { ok: true } {
    return { ok: true };
  }
}

const FORBIDDEN = { error: 'Forbidden' };

describe('Authorization: the caller on the request (spec 3)', () => {
  let app: INestApplication;
  let db: DataSource;
  const logger = new CapturingLogger();
  const tokens: string[] = [];

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [WhoAmIController, UnmarkedController, MixedController],
      logger,
    });
    db = app.get(DataSource);
  });

  afterAll(async () => {
    expectLogFreeOf(logger, [
      ...Object.values(USERS).map((u) => u.password),
      ...tokens,
    ]);
    await app.close();
  });

  const whoami = (token: string) =>
    request(app.getHttpServer())
      .get('/api/test-whoami')
      .set('X-Forwarded-For', nextIp())
      .set('Authorization', `Bearer ${token}`);

  it('AC-39: controllers get exactly id, email, role, status and permissions, never the hash', async () => {
    const token = await accessToken(app, USERS.admin);
    tokens.push(token);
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

  it('AC-13: a permission added in the database shows after refresh; the same token keeps the old ones until it expires (D-150)', async () => {
    const repo = db.getRepository(RolePermission);
    const res = await login(app, USERS.viewer).expect(200);
    const token = res.body.token as string;
    tokens.push(token);
    await repo.insert({ role: 'viewer', permission: 'events:read:all' });
    try {
      const before = (await whoami(token).expect(200))
        .body as AuthenticatedUser;
      expect(before.permissions).toEqual(['events:read:own']);
      const fresh = (await refresh(app, refreshCookie(res)).expect(200)).body
        .token as string;
      tokens.push(fresh);
      const after = (await whoami(fresh).expect(200)).body as AuthenticatedUser;
      expect(after.permissions.sort()).toEqual([
        'events:read:all',
        'events:read:own',
      ]);
    } finally {
      await repo.delete({ role: 'viewer', permission: 'events:read:all' });
    }
  });

  it('AC-13b: users:manage removed from a role is refused at once on admin routes, with the same token (D-150)', async () => {
    const repo = db.getRepository(RolePermission);
    const token = await accessToken(app, USERS.admin);
    tokens.push(token);
    const users = () =>
      request(app.getHttpServer())
        .get('/api/users')
        .set('X-Forwarded-For', nextIp())
        .set('Authorization', `Bearer ${token}`);
    await users().expect(200);
    await repo.delete({ role: 'admin', permission: 'users:manage' });
    try {
      expect((await users().expect(403)).body).toEqual(FORBIDDEN);
    } finally {
      await repo.insert({ role: 'admin', permission: 'users:manage' });
    }
  });
});

describe('Authorization: every route declares what it needs (spec 3)', () => {
  let app: INestApplication;
  const logger = new CapturingLogger();
  const tokens: string[] = [];

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [UnmarkedController, MixedController],
      logger,
    });
  });

  afterAll(async () => {
    expectLogFreeOf(logger, [
      ...Object.values(USERS).map((u) => u.password),
      ...tokens,
    ]);
    await app.close();
  });

  const get = (path: string, token: string) =>
    request(app.getHttpServer())
      .get(path)
      .set('X-Forwarded-For', '10.200.0.1')
      .set('Authorization', `Bearer ${token}`);

  it('AC-6: a route with no marker is refused, even for the admin, and logged', async () => {
    const token = await accessToken(app, USERS.admin);
    tokens.push(token);
    const res = await get('/api/test-unmarked', token).expect(403);
    expect(res.body).toEqual(FORBIDDEN);
    expect(securityEvents(logger)).toContainEqual(
      expect.objectContaining({
        event: 'access.denied',
        actorId: USERS.admin.id,
        targetId: 'GET /api/test-unmarked',
        ip: '10.200.0.1',
        result: 'denied',
      }),
    );
  });

  it('AC-6: a method permission wins over a class-level @Authenticated()', async () => {
    const analyst = await accessToken(app, USERS.analyst);
    const admin = await accessToken(app, USERS.admin);
    tokens.push(analyst, admin);
    expect((await get('/api/test-mixed', analyst).expect(403)).body).toEqual(
      FORBIDDEN,
    );
    await get('/api/test-mixed', admin).expect(200);
  });

  it.each(['admin', 'analyst', 'viewer'] as const)(
    'AC-7: GET /api/auth/me works for the %s',
    async (role) => {
      const token = await accessToken(app, USERS[role]);
      tokens.push(token);
      expect((await me(app, token).expect(200)).body.role).toBe(role);
    },
  );
});

describe('Authorization: the list of routes and their requirements (spec 3)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();
    const nest = moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    configureApp(nest);
    app = await nest.init();
  });

  afterAll(async () => {
    await app.close();
  });

  /** `GET /api/auth/me` → what the route requires, from its decorators. */
  function routeRequirements(): Record<string, string> {
    const reflector = app.get(Reflector);
    const routes: Record<string, string> = {};
    for (const wrapper of app.get(DiscoveryService).getControllers()) {
      const controller = wrapper.metatype as
        (new (...args: never[]) => unknown) | null;
      if (!controller) continue;
      const prototype = controller.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(prototype)) {
        const handler = prototype[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as
          RequestMethod | undefined;
        if (method === undefined) continue;
        const path = [
          'api',
          Reflect.getMetadata(PATH_METADATA, controller) as string,
          Reflect.getMetadata(PATH_METADATA, handler) as string,
        ]
          .map((part) => part.replace(/^\/+|\/+$/g, ''))
          .filter(Boolean)
          .join('/');
        const targets = [handler, controller];
        const required = reflector.getAllAndOverride(
          RequiredPermissions,
          targets,
        );
        routes[`${RequestMethod[method]} /${path}`] =
          reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)
            ? 'public'
            : required
              ? required.join(' or ')
              : reflector.getAllAndOverride(AuthenticatedOnly, targets)
                ? 'authenticated'
                : 'nothing declared';
      }
    }
    return routes;
  }

  it('AC-5 (spec 3), AC-4 (spec 4): every route and what it requires', () => {
    expect(routeRequirements()).toEqual({
      'GET /api/health': 'public',
      'POST /api/auth/login': 'public',
      'POST /api/auth/refresh': 'public',
      'POST /api/auth/logout': 'public',
      'GET /api/auth/me': 'authenticated',
      'GET /api/events': 'events:read:all or events:read:own',
      'GET /api/events/:id': 'events:read:all or events:read:own',
      'GET /api/users': 'users:manage',
      'POST /api/users': 'users:manage',
      'PATCH /api/users/:id': 'users:manage',
      'DELETE /api/users/:id': 'users:manage',
    });
  });
});
