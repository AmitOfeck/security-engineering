# Tasks — Spec 3: Authorization and events API

Commits follow the task groups (D-59): at least one commit per group, and a security change to existing behaviour gets its own commit. After every task the backend builds and starts, `GET /api/health` answers, and `npm run build`, `npm run lint`, `npm test` and `npm run test:e2e` pass. Commands run in `backend/` on Node.js 26 (`/opt/homebrew/opt/node@26/bin`; the shell's default is older). Every test name starts with its AC id, and every test that captures the log asserts that no secret appears in it (AC-36).

## Group 0 — Documents

- [x] **T0: Shape, spec, decisions and standards**
  Already written: `shape.md`, `spec.md`, this file, D-77 to D-88, amendment notes on D-1, D-6, D-11, D-21, D-63 and D-72, Key decisions rows (D-77, D-79, D-84), `security.md` (Authorization), `backend.md` (Structure, Input, Access control, Database), `testing.md` (Authorization tests), `api-spec.md`, `roadmap.md`, `docs/threat-model.md`.
  Verify: links in the Key decisions table resolve to their headings; `git diff` touches only documents.
  Commits: `docs: add standards for authorization, module structure and query input`, then `docs: shape and specify authorization and the events API (D-77 to D-88)`.

## Group A — Structure (D-72 to D-74, D-81)

- [x] **T1: Move `auth/` into subfolders (D-73)**
  `git mv` the 13 files into `controllers/`, `services/`, `guards/`, `decorators/`, `dto/`, `entities/` as listed in the spec; `auth.module.ts` and `auth.constants.ts` stay at the root. Only import paths change, in `src/` and `test/`.
  ACs: AC-3.
  Verify: build, lint, unit and e2e tests pass with no test changed except import lines; `git diff -M --stat` shows renames; `git diff -M` shows only import lines.
  Commit (alone): `refactor: group auth files into subfolders by kind`.

- [x] **T2: `UsersModule` and `UsersService` (D-72)**
  `UsersModule` registers `User` and `RolePermission` and exports only `UsersService` (`findById`, `findByEmail`). `AuthModule` imports it and registers only `RefreshToken`; `AuthGuard` and `AuthService` use the service. `RefreshToken` drops its `@ManyToOne` relation to `User` (the foreign key stays in the migration).
  ACs: AC-1 (module part), AC-4.
  Verify: every spec 1 and 2 test passes unchanged, including spec 1 AC-12 (user delete cascades to tokens) and the "no pending migration" check, on SQLite and Postgres.

- [x] **T3: Boundary tests (D-81)**
  `src/architecture.spec.ts`: no `index.ts` under `src/`; no value import of `users/user.entity.js` or `users/role-permission.entity.js` outside `src/users/`, `src/seed/`, `src/database/` (`import type` allowed).
  ACs: AC-1, AC-2.
  Verify: unit tests pass; temporarily adding `src/events/index.ts`, or a value import of `User` in `src/auth/`, makes them fail (checked by hand, reverted).

Commit for T2 and T3: `refactor: give user data its own module and check module boundaries`.

## Group B — Authorization (D-77, D-82, D-83, D-88)

- [ ] **T4: Permissions and a plain user on the request**
  `UsersService.permissionsOf(role)` (known strings only). `AuthGuard` attaches `AuthenticatedUser { id, email, role, status, permissions }`; `@CurrentUser()` returns it; `/me` maps from it.
  ACs: AC-39, AC-14 (service part).
  Verify: e2e: a test-only route returns exactly the five keys and the role's permissions; unknown strings in `role_permissions` are dropped; all spec 2 tests still pass (AC-43 of spec 2: `/me` unchanged).

- [ ] **T5: `@RequirePermissions`, `@Authenticated` and `PermissionsGuard`**
  Decorators with `Reflector.createDecorator`; `PermissionsGuard` as the second `APP_GUARD` in `AuthModule`; undeclared or unsatisfied → 403 `Forbidden` and `access.denied` logged with the route template. `GET /api/auth/me` marked `@Authenticated()`, and every test-only controller in spec 1 and 2 tests marked `@Public()` or `@Authenticated()`, in the same commit so nothing becomes unreachable. Spec 2's AC-42 test is extended into the route-requirements test.
  ACs: AC-5 (auth and health part), AC-6, AC-7.
  Verify: e2e: test-only route without a marker → 403 for the admin, logged; `/me` → 200 for admin, analyst and viewer; the route list test matches; all earlier tests pass.

Commits: T4 (`feat: carry the user's permissions on each request`); T5 alone (`security: refuse any route that does not declare its permission`).

## Group C — Events API (D-5, D-11, D-13, D-29, D-78, D-79, D-84 to D-87)

- [ ] **T6: The scope function**
  `src/events/event-scope.ts`: `eventScope(user)` → `all`, `own` or `none`.
  ACs: AC-15.
  Verify: unit tests for all only, own only, both, none, unknown strings.

- [ ] **T7: `GET /api/events/:id`**
  `EventsModule`, `EventsController` with `@RequirePermissions('events:read:all', 'events:read:own')`, `EventsService.scoped()` and `findOne`, `EventIdParam` (1-64), `toEventResponse` (nine keys, tags sorted, one tags query). 404 `Event not found` for missing and foreign ids alike, logged as `events.not_found`.
  ACs: AC-5 (events part), AC-8, AC-9, AC-10, AC-11, AC-12, AC-29, AC-33 (by id), AC-35.
  Verify: e2e role × endpoint matrix for by id; foreign and missing ids compared field by field (status, body, `Content-Type`); the two log lines differ only in `targetId` and `time`; disabled and deleted users → 401; viewer without permission rows → 403.

- [ ] **T8: `GET /api/events` with filters and paging**
  `ListEventsQuery` (closed list, single non-empty strings, strict number pattern, bounds); `EventsService.list` from `scoped()`: severity, tag (`EXISTS`), order `timestamp DESC, id ASC`, plain mode capped at 100, paged mode with `getCount()` on the same query, defaults `page=1`/`pageSize=20`, page past the end → `items: []`.
  ACs: AC-8, AC-9, AC-12, AC-13, AC-14, AC-16 (severity, tag, paging), AC-17 (tag), AC-18, AC-19, AC-24 to AC-28, AC-30 to AC-34.
  Verify: e2e: role matrix for the list; every filter compared with a direct database count of the caller's events; role and `role_permissions` changed in the database reflected on the next request; validation cases (unknown, repeated, empty, out-of-range, `1e2`, `01`); shapes and exact keys; tie order with inserted events; cap with 120 events.

- [ ] **T9: Search with escaped wildcards (D-85)**
  `search` over title, description and asset hostname with `LOWER(...) LIKE LOWER(:term) ESCAPE '\'`, input escaped.
  ACs: AC-16 (search), AC-17 (search), AC-20, AC-21, AC-22, AC-23.
  Verify: e2e with the seed fixtures (`5.1%`, `1%`, `svchost_update`, `svchost%update`, `\Windows`, quotes, SQL text); case-insensitivity; each field; 200 and 201 characters; `npm run test:e2e:postgres` gives the same results.

Commits: T6 to T8 (`feat: serve events through one ownership scope`); T9 (`feat: search events with literal wildcards`).

## Group D — Abuse protection (D-80)

- [ ] **T10: Per-user rate limit on the events routes**
  Named throttler `user` (120 per 60 s, tracker = user id) next to the auth limits; auth routes skip it; `UserThrottlerGuard` on `EventsController` skips the auth limits, answers `429 { "error": "Too many requests" }` with `Retry-After`, and logs `api.rate_limited`. Test helper keeps other events tests under the limit (one fresh user or app per file where needed).
  ACs: AC-37.
  Verify: e2e: the 121st request → 429 with `Retry-After`, also from another IP; another user unaffected; `/me` unaffected; log line with the user id; every earlier test still passes, including spec 2's rate-limit tests.
  Commit (alone): `security: rate limit the events API per user`.

## Group E — Verification and report

- [ ] **T11: Full check and report**
  Run every command including `npm run test:e2e:postgres`, `npm audit` and `npm audit --omit=dev`. Mutation checks by hand, then reverted: remove the scope condition (e2e must fail), remove the marker check in `PermissionsGuard` (AC-6 must fail), remove the wildcard escaping (AC-21 must fail). Check every AC with its evidence. Write `report.md`: results, deviations, decisions and standards changed, documentation gaps, notes for spec 4 (`users:manage`, `UsersService`), notes for spec 5b (filters, both response shapes, 404 handling, tags, nav links by permission), and what the README's "How authorization is enforced" section needs (A-5.3, A-7.3).
  ACs: AC-36, AC-38 (confirmed across the suite), AC-40, AC-41.
  Verify: all commands exit 0 and their output is quoted in the report; `git status` shows no `.env`, database or `dist/` file.
  Commit: `docs: add spec 3 acceptance report`.
