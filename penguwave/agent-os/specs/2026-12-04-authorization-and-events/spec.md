# Spec 3 — Authorization and events API

Shape: `shape.md`. Standards: `security.md` (Authorization), `backend.md` (Structure, Input, Access control, Database), `testing.md` (Authorization tests). Decisions: D-5, D-6, D-8, D-11, D-13, D-21, D-29, D-72 to D-88.

## Goal
Signed-in users read the security events they are allowed to see, with filters and optional paging, and never anything else: not another user's event by id, not through a filter, not through a count. Every route states what it requires and one global guard enforces it with permissions read from the database on every request. Before the new features, user data gets its own module and `auth/` its subfolders, without changing behaviour.

## Requirements traced
| ID | How this spec satisfies it |
|---|---|
| A-4.1 | `GET /api/events` serves the seeded events to authenticated users only (AC-8, AC-9, AC-11) |
| C-4.3 | `GET /api/events` and `GET /api/events/:id`, 404 `Event not found` (AC-8 to AC-10, AC-29) |
| C-4.4 | Optional paging with `{ items, total, page, pageSize }` (AC-18, AC-31, AC-32) |
| A-5.1 | Ownership in the SQL query through one scope function; foreign events invisible by id, filter, paging and count (AC-10, AC-15 to AC-19) |
| A-5.2 | Every route declares its requirement; missing permission → 403; changes apply on the next request (AC-5, AC-6, AC-12 to AC-15) |
| C-3.3 | 400, 403, 404, 429 in the uniform error shape (AC-38) |
| B-8.3 | Security table below |

## Design

### Endpoints
| Route | Requires | Behaviour |
|---|---|---|
| `GET /api/events` | `events:read:all` or `events:read:own`; per-user rate limit | Visible events, filtered. Without `page`/`pageSize`: plain array, at most 100 (D-78). With either: `{ items, total, page, pageSize }` |
| `GET /api/events/:id` | same | 200 one event, or 404 `{ "error": "Event not found" }` when missing or not visible (D-5) |
| `GET /api/auth/me` | `@Authenticated()` | Unchanged response |
| login, refresh, logout, health | `@Public()` | Unchanged |

Event shape (D-13): exactly `id`, `timestamp`, `severity`, `title`, `description`, `assetHostname`, `assetIp`, `sourceIp`, `tags`. `tags` sorted alphabetically (D-87). No `userId`.

### Query parameters (D-86)
| Name | Rule |
|---|---|
| `severity` | `HIGH`, `MEDIUM` or `LOW`, exact case |
| `search` | 1-200 characters, not trimmed (D-85) |
| `tag` | `^[a-z0-9-]{1,50}$` |
| `page` | `^[1-9][0-9]*$`, at most 10000 |
| `pageSize` | `^[1-9][0-9]*$`, at most 100 |
Each value must be a single non-empty string; arrays (repeated parameters) and empty values → 400. Unknown names → 400 (global `forbidNonWhitelisted`). `:id`: 1-64 characters, else 400. Paging mode when `page` or `pageSize` is present; defaults `page=1`, `pageSize=20`. A page past the end → 200 with `items: []` and the real `total`. Filters combine with AND. Order: `timestamp` descending, then `id` ascending (D-87).

### Structure first (D-72 to D-74, D-76, D-81)
- **`UsersModule`** (`src/users/users.module.ts`): `TypeOrmModule.forFeature([User, RolePermission])`, provides and exports only `UsersService`.
- **`UsersService`** (`src/users/users.service.ts`): `findById(id)`, `findByEmail(email)` (lowercases, D-4; returns the hash, which only login uses), `permissionsOf(role)` (rows of `role_permissions` for the role, filtered to the `PERMISSIONS` list, D-82). Spec 4 adds the write methods.
- **`AuthModule`** imports `UsersModule`; `TypeOrmModule.forFeature([RefreshToken])` only. `AuthGuard` and `AuthService` use `UsersService`.
- **`RefreshToken`** loses its `@ManyToOne(() => User)` relation; `userId` stays, and the foreign key with `ON DELETE CASCADE` stays in the migration. No new migration.
- **`auth/` subfolders** (D-73), in a commit that only moves files and updates import paths:
  - `auth.module.ts`, `auth.constants.ts` at the root;
  - `controllers/auth.controller.ts`;
  - `services/auth.service.ts`, `services/refresh-token.service.ts`, `services/password.ts` (+ `password.spec.ts`);
  - `guards/auth.guard.ts`, `guards/auth-throttler.guard.ts`;
  - `decorators/auth.decorators.ts`;
  - `dto/login.dto.ts`;
  - `entities/refresh-token.entity.ts`.
- **Boundary tests** (`src/architecture.spec.ts`, D-81): no `index.ts` under `src/`; no value import of `users/user.entity.js` or `users/role-permission.entity.js` outside `src/users/`, `src/seed/`, `src/database/`.

### Authorization (D-77, D-82, D-83, D-88)
- **Decorators** (`auth/decorators/permissions.decorators.ts`): `RequirePermissions = Reflector.createDecorator<Permission[]>()`; `Authenticated = Reflector.createDecorator<true>()`, applied as `@Authenticated(true)` or wrapped so it reads `@Authenticated()`.
- **`AuthGuard`** (unchanged checks) then loads `permissionsOf(user.role)` and attaches `AuthenticatedUser = { id, email, role, status, permissions: Permission[] }`. `@CurrentUser()` returns it. The entity never reaches the request.
- **`PermissionsGuard`** (`auth/guards/permissions.guard.ts`), second `APP_GUARD` in `AuthModule`, after `AuthGuard`:
  1. `@Public()` → allow.
  2. `@Authenticated()` → allow (the user is already authenticated).
  3. `@RequirePermissions(...)` with at least one held permission → allow.
  4. Otherwise (no marker, or no matching permission) → log `access.denied` (`actorId` = user id, `targetId` = `<METHOD> <route template>`, e.g. `GET /api/events/:id`, `ip`, `denied`) and throw 403 `{ "error": "Forbidden" }`.
  Markers on the method override those on the class (`getAllAndOverride`).

### Events module (D-84, D-85, D-87, D-79)
- `src/events/`: `events.module.ts`, `events.controller.ts`, `events.service.ts`, `event-scope.ts` (+ `event-scope.spec.ts`), `list-events.query.ts`, `event-id.param.ts`, `event.response.ts` (mapper), and the existing entities. Ten files or fewer, so the module stays flat (D-73).
- **`eventScope(user)`**: `events:read:all` → `{ kind: 'all' }`; else `events:read:own` → `{ kind: 'own', userId: user.id }`; else `{ kind: 'none' }`.
- **`EventsService.scoped(user)`** (private): `createQueryBuilder('e')`, then `all` adds nothing, `own` adds `e.userId = :ownerId`, `none` adds `1 = 0`. Every public method starts here.
  - `list(user, filters)`: scoped query + filters + order; plain mode `take(100)`; paged mode `skip`/`take` plus `getCount()` on the same filtered query.
  - `findOne(user, id, ip)`: scoped query + `e.id = :id`; not found → log `events.not_found` (`actorId`, `targetId` = id, `ip`, `denied`) and throw 404 `Event not found`.
  - Tags: one query `event_tags WHERE eventId IN (:...ids)` for the ids just returned, ordered by tag.
- **Filters:** `severity` → `e.severity = :severity`; `tag` → `EXISTS (SELECT 1 FROM event_tags t WHERE t.eventId = e.id AND t.tag = :tag)` (D-29); `search` → `(LOWER(e.title) LIKE LOWER(:term) ESCAPE '\' OR LOWER(e.description) LIKE … OR LOWER(e.assetHostname) LIKE …)` with `term = '%' + escaped + '%'`, `escaped` = input with each `\`, `%`, `_` prefixed by `\` (D-85).
- **Controller:** reads the validated query and param, calls the service, maps with `toEventResponse` field by field.

### Rate limit (D-80)
A fourth named throttler, `user`: 120 requests per 60 s, tracker = the authenticated user's id. It sits in the same `ThrottlerModule.forRoot` list as the auth limits, so all limits stay in one place (`auth-throttler.guard.ts`). The auth routes skip `user`; the events controller skips the three auth throttlers and uses `UserThrottlerGuard` (subclass in `auth/guards/`), which maps a block to `429 { "error": "Too many requests" }` with `Retry-After` and logs `api.rate_limited` with the user id. Throttler guards run after the global guards, so the user is known.

### Security log
New event names: `events.not_found`, `api.rate_limited`; `access.denied` now used. Fixed fields unchanged (D-21). Successful reads and 400s are not logged (D-79).

### Configuration and data
No new environment variable; `.env.example` unchanged. No migration. No new dependency.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| Reading another user's event by id (BOLA) | Scoped lookup in SQL; same 404 body for missing and foreign | `EventsService.scoped`, `findOne`; AC-10 |
| Inference through filters, paging or `total` | List, count and tags all start from the scoped query | `EventsService.list`; AC-16 to AC-19 |
| Route without an authorization check (BFLA) | Every route declares a marker; undeclared → 403; route list test | `PermissionsGuard`; AC-5, AC-6 |
| Missing permission | 403 `Forbidden`, logged | `PermissionsGuard`; AC-12 |
| Stale role or permissions | Read from the database on every request; nothing in the token | `AuthGuard`, `UsersService.permissionsOf`; AC-13, AC-14 |
| Typo in `role_permissions` granting access | Only known permission strings count | `UsersService.permissionsOf`; AC-14 |
| Disabled or deleted user | Spec 2 guard, unchanged, now in front of the events routes | `AuthGuard`; AC-11 |
| SQL injection through search | Bound parameters | `EventsService`; AC-22 |
| Wildcards widening a search | `\`, `%`, `_` escaped; explicit `ESCAPE` | `EventsService`; AC-21 |
| Parameter pollution and type confusion | Single non-empty string; strict number pattern; closed list | `ListEventsQuery`, `EventIdParam`; AC-24 to AC-29 |
| Mass extraction, expensive queries | `pageSize` ≤ 100, plain array ≤ 100, search ≤ 200, per-user limit | DTO, `EventsService`, `UserThrottlerGuard`; AC-28, AC-30, AC-37 |
| Owner id or password hash in a response | Explicit mapping; plain user on the request | `toEventResponse`, `AuthGuard`; AC-33, AC-39 |
| Module boundaries eroding | Boundary tests | `architecture.spec.ts`; AC-1, AC-2 |
| Probing not visible to investigators | `access.denied`, `events.not_found`, `api.rate_limited` | `PermissionsGuard`, `EventsService`, `UserThrottlerGuard`; AC-35 |
| Secrets or refused data in logs | Fixed log fields; leak checks | `SecurityLogService`; AC-36 |

## Acceptance criteria
Test names start with the AC id. Counts come from the seed (D-19): `usr-001` (admin) owns 21 events, `usr-002` (analyst) 17, `usr-003` (viewer) 12; 50 in total. "Not found" means status 404 and body exactly `{ "error": "Event not found" }`; "forbidden" means 403 and exactly `{ "error": "Forbidden" }`.

**Structure**
- **AC-1** No file under `src/` outside `users/`, `seed/` and `database/` imports `user.entity.js` or `role-permission.entity.js` as a value (`import type` allowed); `AuthModule` registers only `RefreshToken` with TypeORM.
- **AC-2** No file named `index.ts` exists under `src/`.
- **AC-3** After the `auth/` move, every spec 1 and spec 2 test passes with only import paths changed; `git diff -M` of the move commit shows renames and import lines only.
- **AC-4** Deleting a user still deletes their refresh tokens and keeps their events (spec 1 AC-12), and no migration is pending, after the `RefreshToken` relation is removed.

**Route requirements**
- **AC-5** A test lists every registered route with its requirement and expects exactly: login, refresh, logout, health → public; `GET /api/auth/me` → authenticated; `GET /api/events`, `GET /api/events/:id` → `events:read:all` or `events:read:own`.
- **AC-6** A test-only route with no marker, called with a valid admin token → forbidden, and `access.denied` is logged with the route template.
- **AC-7** `GET /api/auth/me` → 200 for the admin, the analyst and the viewer.

**Roles × endpoints**
- **AC-8** Admin: list → 50 events; by id → 200 for an event of each owner.
- **AC-9** Analyst: list → exactly the 17 events owned by `usr-002`; viewer → exactly the 12 of `usr-003`; by id of an own event → 200.
- **AC-10** Analyst asks for an event of the viewer and of the admin by id → not found, with status, body and headers that matter (`Content-Type`) identical to a request for an id that does not exist. Same for the viewer.
- **AC-11** Both events routes: no token → 401; a token of a user disabled after login → 401; a token of a deleted user → 401.

**Permission changes**
- **AC-12** With the viewer role's rows removed from `role_permissions`, the viewer gets forbidden on both events routes, and `GET /api/auth/me` still returns 200; `access.denied` is logged with the user id and route template.
- **AC-13** With the same access token: analyst's role changed to `admin` in the database → next list returns 50; admin's role changed to `analyst` → next list returns only the admin's 21. Adding `events:read:all` to the viewer role → next list returns 50.
- **AC-14** A `role_permissions` row with an unknown string (e.g. `events:read:any`) as the viewer's only permission → forbidden.
- **AC-15** `eventScope` unit tests: `all` only → all; `own` only → own with the user id; both → all; none → none; unknown strings → none.

**Scope through filters**
- **AC-16** For the analyst and the viewer, with each severity, a search term, a tag, and paged mode: every returned id belongs to the caller (checked in the database), and `total` equals a direct database count of the caller's matching events.
- **AC-17** A search term and a tag that match only the admin's events → `[]` for the analyst (plain) and `{ items: [], total: 0 }` (paged); the admin gets them.
- **AC-18** The analyst walking `pageSize=5` from page 1 to 4 receives each of the 17 own events exactly once, in order; `total` is 17 on every page.
- **AC-19** A tag shared by events of several owners returns, for the analyst, only the analyst's events with that tag, and each returned event's `tags` are exactly its own tags.

**Search**
- **AC-20** Search ignores ASCII case (`RANSOMWARE` and `ransomware` give the same result) and matches in title, description and asset hostname (one test each).
- **AC-21** Search treats `%`, `_` and `\` as literal characters (as the admin; every fixture below is the admin's): `5.1%` matches evt-040 only; `1%` matches only events containing `1%`; `svchost_update` matches the events containing it while `svchost%update` and `svchost update` match none; `\Windows` matches evt-011. Same results on SQLite and Postgres.
- **AC-22** `' OR '1'='1` and `"; DROP TABLE events; --` → 200 with `[]`; the events table still holds 50 rows.
- **AC-23** A 200-character search → 200; 201 characters → 400.

**Validation**
- **AC-24** An unknown parameter (`?foo=1`, `?a[b]=1`, `?__proto__=x`) → 400.
- **AC-25** Each of the five parameters given twice → 400.
- **AC-26** Each of the five parameters given empty (`?search=`) → 400.
- **AC-27** `severity=high`, `severity=CRITICAL`, `tag=Malware`, a 51-character tag → 400.
- **AC-28** `page` or `pageSize` of `0`, `-1`, `1.5`, `1e2`, `01`, a space, `abc`; `page=10001`; `pageSize=101` → 400. `page=10000` and `pageSize=100` → 200.
- **AC-29** `GET /api/events/<65 characters>` → 400; an unknown 64-character id → not found.

**Response shapes**
- **AC-30** Without paging parameters → a plain array, newest first. The seed has no equal timestamps, so the test inserts extra events: with two sharing a timestamp they come in `id` order, and with 120 visible events the array holds exactly the 100 newest.
- **AC-31** `?page=2` → `{ items, total, page: 2, pageSize: 20 }`; `?pageSize=5` → page 1; the object has exactly those four keys.
- **AC-32** A page past the end → 200 with `items: []` and the real `total`.
- **AC-33** Every event in every response has exactly the nine contract keys, no `userId`; `tags` sorted; `timestamp` in `toISOString()` format.
- **AC-34** By id returns the same object as that event in the list.

**Logging and leaks**
- **AC-35** A by-id 404 (missing and foreign alike) writes one `events.not_found` line with `actorId`, `targetId` = requested id, `ip` and `result: denied`; the two lines differ only in `targetId` and `time`. Successful reads and 400s write no security line.
- **AC-36** The captured log in this spec's tests contains no password, hash, token, cookie value, and no title or description of a refused event (`expectLogFreeOf`).
- **AC-37** The 121st events request within a minute by one user → 429 `{ "error": "Too many requests" }` with `Retry-After`, from any IP; another user is not affected; `/me` is not limited; `api.rate_limited` is logged with the user id.
- **AC-38** Every error body in this spec has exactly one key, `error`, of type string; no response body contains `userId`, `passwordHash` or a stack trace.
- **AC-39** A test-only `@Authenticated()` route returning the keys of `@CurrentUser()` gets exactly `id`, `email`, `role`, `status`, `permissions`.

**Portability, dependencies, CI**
- **AC-40** `npm run build`, `lint`, `test`, `test:e2e` and `test:e2e:postgres` pass; every search, filter and paging test gives the same result on both databases.
- **AC-41** No new dependency; `allowScripts` unchanged; `npm audit` reports no high or critical production finding, anything else listed in the report.

## Out of scope
User management endpoints and their permission checks (spec 4, which uses `@RequirePermissions('users:manage')` and extends `UsersService`); returning the owner to admins (D-13); a difference between analyst and viewer (D-8); any frontend change (spec 5b); README (spec 6); non-ASCII case-insensitive search on SQLite (D-85); logging validation failures (D-79).
