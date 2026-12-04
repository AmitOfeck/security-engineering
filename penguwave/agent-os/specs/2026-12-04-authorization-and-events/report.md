# Spec 3 — Acceptance report

Run on 2026-12-04 with Node.js 26.13.1 and npm 11.20.0, from `backend/`, on a fresh build (`dist/` was deleted first). No `.env` file was used; the tests set their own test-only values (`test/setup-env.ts`).

## Commands
```
npm run build              exit 0
npm run lint               exit 0   (oxlint, type-aware, warnings fail)
npx prettier --check src test   All matched files use Prettier code style!
npm test                   exit 0   6 files, 45 tests
npm run test:e2e           exit 0   15 files, 227 tests (SQLite)
npm run test:e2e:postgres  exit 0   15 files, 227 tests (postgres:18-alpine in Docker)
npm audit                  found 0 vulnerabilities
npm audit --omit=dev       found 0 vulnerabilities
```

After the run, `git status` shows no `.env`, database or `dist/` file. `backend/data/` and `dist/` are ignored.

### Mutation checks
Each check edited a file, ran the unit tests plus `events.e2e-spec.ts` and `authorization.e2e-spec.ts`, then wrote the saved original back. `git status` was clean afterwards.

| Mutation | Result |
|---|---|
| Scope condition `e.userId = :ownerId` removed from `EventsService.scoped()` | 16 tests fail (AC-9, AC-10, AC-13, AC-16, AC-17, AC-18, AC-19, …) |
| Marker check in `PermissionsGuard` removed, so an unmarked route counts as authenticated | AC-6 fails |
| Wildcard escaping in `containsPattern` removed | 9 tests fail (AC-21, unit and e2e) |
| `@UseGuards(UserThrottlerGuard)` removed from `EventsController` | AC-37 fails |

## Acceptance criteria
Test files are in `backend/test/` unless they end in `.spec.ts` (unit tests next to the code). Every test name starts with its AC id.

| AC | Result | Evidence |
|---|---|---|
| AC-1 | Pass | `src/architecture.spec.ts`: no value import of the users entities outside `users/`, `seed/`, `database/`. `AuthModule` registers only `RefreshToken` (`auth.module.ts`) |
| AC-2 | Pass | `src/architecture.spec.ts`. Adding `src/events/index.ts` made it fail; this was checked by hand and the file removed |
| AC-3 | Pass | Commit `f03b69b`: `git diff -M` shows 13 renames and import lines only; every spec 1 and 2 test passed unchanged |
| AC-4 | Pass | `database.e2e-spec.ts` (spec 1 AC-12, cascade to tokens, events kept) and the "no pending migration" check pass on SQLite and Postgres |
| AC-5 | Pass | `authorization.e2e-spec.ts`: routes found through `DiscoveryService`. The expected map is exact: health, login, refresh, logout are public; `/me` needs only authentication; both events routes need `events:read:all or events:read:own` |
| AC-6 | Pass | `authorization.e2e-spec.ts`: admin → 403 on an unmarked test route, with `access.denied`, `targetId: 'GET /api/test-unmarked'` and the client IP. A method permission wins over a class `@Authenticated()` |
| AC-7 | Pass | `authorization.e2e-spec.ts` (`it.each`): `/me` → 200 for all three roles |
| AC-8 | Pass | `events.e2e-spec.ts`: 50 events; by id → 200 for an event of each owner |
| AC-9 | Pass | `events.e2e-spec.ts`: analyst and viewer ids equal the database's own ids (17, 12), in order |
| AC-10 | Pass | `events.e2e-spec.ts` (4 cases): foreign and missing ids give the same status, body, `Content-Type` and `Content-Length` |
| AC-11 | Pass | `events.e2e-spec.ts`: both routes reject no token, a user disabled after login and a deleted user with 401 |
| AC-12 | Pass | `events.e2e-spec.ts`: with the viewer's rows removed → 403 on both routes, `/me` → 200, and two `access.denied` lines with the route templates |
| AC-13 | Pass | `events.e2e-spec.ts`: with the same tokens, swapping the analyst and admin roles in the database → 50 and own-only; adding `events:read:all` → 50. Also `authorization.e2e-spec.ts` (permissions on the request) |
| AC-14 | Pass | `events.e2e-spec.ts`: `events:read:any` as the only permission → 403. `authorization.e2e-spec.ts`: unknown strings are dropped from `permissions` |
| AC-15 | Pass | `src/events/event-scope.spec.ts`: all, own, both, none, unknown strings |
| AC-16 | Pass | `events.e2e-spec.ts`: for the analyst and the viewer, each severity (paged, `total` checked with `countBy`), tag `routine` and search `penguwave.cloud` match a direct database computation |
| AC-17 | Pass | `events.e2e-spec.ts`: tag `ransomware` and search `ransomware` → `[]` and `{ items: [], total: 0, page: 1, pageSize: 20 }` for the analyst; the admin gets them |
| AC-18 | Pass | `events.e2e-spec.ts`: 4 pages of 5 return exactly the 17 own ids in order; `total` is 17 on each page |
| AC-19 | Pass | `events.e2e-spec.ts`: tag `routine` (used by all three owners) returns only the analyst's events, each with exactly its database tags |
| AC-20 | Pass | `events.e2e-spec.ts`: `RANSOMWARE` = `ransomware` = `RaNsOmWaRe`. One test per field: title (`Unsigned binary` → evt-011), description (`mimikatz` → evt-001), hostname (`aws-iam` → evt-006) |
| AC-21 | Pass | `events.e2e-spec.ts`: `5.1%` and `1%` → evt-040; `svchost_update` → evt-004, evt-011; `svchost%update` and `svchost update` → none; `\Windows` → evt-011; `_` matches only events containing it. Each is also compared with a JavaScript `includes` over the database rows. `contains-pattern.spec.ts` covers the escaping. Same on Postgres |
| AC-22 | Pass | `events.e2e-spec.ts`: both strings → `[]`; the table still holds 50 rows |
| AC-23 | Pass | `events.e2e-spec.ts`: 200 characters → 200, 201 → 400 |
| AC-24 | Pass | `events.e2e-spec.ts`: `foo`, `a[b]`, `a[]`, `__proto__`, and `x=` next to a valid parameter → 400 (see deviations for `__proto__`) |
| AC-25 | Pass | `events.e2e-spec.ts`: each of the five parameters given twice → 400 |
| AC-26 | Pass | `events.e2e-spec.ts`: each of the five parameters given empty, plus a bare `severity` → 400 |
| AC-27 | Pass | `events.e2e-spec.ts`: `high`, `CRITICAL`, `Malware`, 51 characters, a space in the tag → 400 |
| AC-28 | Pass | `events.e2e-spec.ts`: 16 invalid values → 400; `page=10000&pageSize=100` → 200 |
| AC-29 | Pass | `events.e2e-spec.ts`: 65 characters → 400; an unknown 64-character id → 404 |
| AC-30 | Pass | `events.e2e-spec.ts`: newest first; two inserted events with the same timestamp come in id order; with 120 events the array has 100, and they are the 100 newest |
| AC-31 | Pass | `events.e2e-spec.ts`: exactly four keys; `?page=2` → pageSize 20; `?pageSize=5` → page 1 |
| AC-32 | Pass | `events.e2e-spec.ts`: page 99 → `{ items: [], total: 50, page: 99, pageSize: 10 }` |
| AC-33 | Pass | `events.e2e-spec.ts`: every listed event has exactly the nine keys, ISO timestamp, sorted tags; no `userId` anywhere in the list; tags equal the database rows |
| AC-34 | Pass | `events.e2e-spec.ts`: by id `toEqual` the list item, for five events |
| AC-35 | Pass | `events.e2e-spec.ts`: a list, an own read and a 400 write no security line; the foreign and missing 404 lines are equal except `targetId` and `time` |
| AC-36 | Pass | Every log-capturing block in `events.e2e-spec.ts` and `authorization.e2e-spec.ts` ends with `expectLogFreeOf`: passwords, tokens, and the titles and descriptions of every refused event |
| AC-37 | Pass | `events.e2e-spec.ts`: 120 requests over both routes from changing addresses. The 121st from a new address → 429 `{ "error": "Too many requests" }` with `Retry-After` on both routes. The viewer is unaffected, `/me` still works, and `api.rate_limited` is logged with the analyst's id |
| AC-38 | Pass | Every error assertion in this spec compares the whole body (`toEqual({ error: … })` or `expectErrorBody`: keys exactly `['error']`, string value); success bodies are compared by exact keys |
| AC-39 | Pass | `authorization.e2e-spec.ts`: exactly `email, id, permissions, role, status` |
| AC-40 | Pass | All commands above; every search, filter and paging test passes on SQLite and Postgres |
| AC-41 | Pass | `package.json` and `package-lock.json` unchanged from `main`; `allowScripts` unchanged; 0 vulnerabilities in both audits |

## Deviations from the spec and task list
- **`?__proto__=x` needed its own check (AC-24).** The first e2e run returned 200. Express parses the key as an ordinary own property, class-transformer drops it while building the DTO, and so `forbidNonWhitelisted` never sees it. The global pipe is now `StrictValidationPipe` (`src/common/strict-validation.pipe.ts`), a `ValidationPipe` that first refuses a `__proto__` key. JSON bodies already had the same check while parsing (spec 1). This is part of the `feat: serve events through one ownership scope` commit rather than a separate security commit, because it only completes D-86 for a route that did not exist before. `backend.md` (Input) now states the rule.
- **Throttler guards filter by name instead of `@SkipThrottle` (T10).** The task list said the auth routes skip the user limit and the events guard skips the auth limits. Instead, each guard overrides `handleRequest` and applies only its own named limits. The effect is the same, and a new route cannot forget a skip decorator. `backend.md` (Access control) now says this.
- **AC-5 is a new test.** It lives in `authorization.e2e-spec.ts`. Spec 2's AC-42 public-routes test (`guard.e2e-spec.ts`) is kept unchanged rather than extended, so spec 2's evidence stays as it was.
- **No spec 1 or 2 test controller needed a marker (T5).** They were all already `@Public()`.
- **The AC-30 test removes its inserted events.** On Postgres every test app shares one database, and the leftover rows broke AC-22's "still 50 rows" check in a later block. SQLite gets a fresh in-memory database per app, so it had not shown.

## Decisions and standards changed
- **New decisions:**
  - D-77: deny by default, so every route declares its permission.
  - D-78: the plain array is capped at 100.
  - D-79: foreign and missing ids get the same 404 and the same log line.
  - D-80: per-user rate limit on the events routes.
  - D-81: boundary tests.
  - D-82: permissions are loaded on every request.
  - D-83: a plain user object on the request.
  - D-84: one scope function, applied in SQL.
  - D-85: search escaping and case.
  - D-86: strict query parameters.
  - D-87: deterministic order.
  - D-88: our own guard rather than `@nestjs/authorization`.
- **Amended:** D-1, D-6, D-11, D-21, D-63, D-72 (notes pointing to the new decisions).
- **Key decisions table:** rows for D-77, D-79, D-84.
- **Standards:**
  - `security.md`: "Authorization".
  - `backend.md`: Structure, Input, Access control, Database. During T11, Input gained the `__proto__` rule and Access control the per-user limit and the guards filtering by name.
  - `testing.md`: "Authorization tests".
- **Also updated:** `api-spec.md` (events section, 403 body, 429 row), `roadmap.md`, `docs/threat-model.md`.
- No new decision came up during implementation; the two deviations above implement D-86 and D-80 without changing them.

## Documentation gaps
Found while shaping and now closed:
- The 403 body and the events 429 in `api-spec.md`.
- Behaviour of repeated and empty query parameters (D-86).
- Search case and wildcard behaviour on both databases (D-85).
- Ordering ties (D-87).
- Which module owns user data (D-72).

Still open:
- `GET /api/auth/me` does not return `permissions` (spec 2 AC-43 kept unchanged). The frontend cannot hide navigation by permission without it (see the spec 5b notes).
- Unauthenticated requests to the events routes get 401 before the per-user limit runs, and no IP limit applies to them. Each costs one JWT verification and no database read (for an invalid token). This is acceptable for now; it is listed as a known limitation.
- `README.md` does not yet describe authorization (see below; spec 6).

## Known limitations
- **Rate limits are in memory.** As in spec 2, counters reset on restart and are not shared between instances.
- **The per-user counter is shared by every route that uses `UserThrottlerGuard`.** Its key is `user|<id>`, so if spec 4 adds the guard to the users routes, they share the 120-a-minute budget with events.
- **Search ignores case for ASCII only** on SQLite (D-85). The seed has no non-ASCII letters.
- **AC-10 compares status, body and headers, not timing.** Foreign and missing ids run the same single scoped query, so no timing difference is expected, but none was measured.

## Notes for spec 4 (user management)
- **Permission.** Protect the routes with `@RequirePermissions('users:manage')`, which only the admin role has. Never check `role === 'admin'` (D-6).
- **Data access.** `UsersService` is the only way to reach `User` and `RolePermission` (D-72). Add methods there. The boundary test fails on a value import of those entities from another module.
- **Changes apply on the next request.** Role, status and permissions are loaded per request (D-82). Disabling or deleting a user gives 401 on their next request. Revoking their sessions is still needed for the refresh token (`RefreshTokenService`).
- **Route list test.** Add every new route to the AC-5 map in `authorization.e2e-spec.ts`. The test fails until you do, on purpose.
- **Logging.** `user.create` and `user.update` already exist in `SecurityLogService`'s event list.
- **Rate limit.** Adding `UserThrottlerGuard` shares the budget with events (see Known limitations); decide whether that is wanted.

## Notes for spec 5b (frontend events and navigation)
- **Filters.**
  - Parameter names: `severity` (`HIGH`, `MEDIUM`, `LOW`), `search` (1-200 characters), `tag` (`^[a-z0-9-]{1,50}$`), `page` (1-10000), `pageSize` (1-100).
  - Omit a filter that is empty. `?search=` gets a 400, and so does any unknown or repeated parameter.
- **Two response shapes.** Without `page` or `pageSize` the response is a plain array, at most 100 events, newest first. With either one it is `{ items, total, page, pageSize }`; the missing value defaults to 1 or 20. Use the paged form for the table. A page past the end is 200 with `items: []`.
- **404 handling.** `GET /api/events/:id` returns 404 `{ "error": "Event not found" }` both for a missing event and for one the user may not see. Show "not found"; never suggest the event exists.
- **Tags.** Tags are a sorted array of strings on every event. The tag filter matches one tag exactly.
- **Errors.**
  - 403 `{ "error": "Forbidden" }`: the user lacks the permission. Show a message; don't retry.
  - 429 with `Retry-After`: after 120 events requests a minute per user. Debounce search input.
- **Nav links by permission.** `/me` returns `{ id, email, role, status }` without `permissions`. Choose one of two options in spec 5b:
  - Add `permissions` to `/me`. This changes spec 2's contract and needs a decision.
  - Derive the links from the role on the client. That is display only, since the server enforces every check.

## Suggested README content: "How authorization is enforced" (A-5.3, A-7.3)
- **Two global guards run on every route.**
  - `AuthGuard` verifies the token and loads the user, their status and their role's permissions from the database on every request (D-82).
  - `PermissionsGuard` then refuses any route that does not declare `@Public()`, `@Authenticated()` or `@RequirePermissions(...)`. Deny by default (D-77).
- **Permissions live in the database.** The `role_permissions` table holds them, and the code checks permissions, never role names (D-6). A role or permission change takes effect on the next request, with no new login.
- **Ownership is enforced in SQL, not after the query.** One function turns the caller's permissions into all, own or none. Every events query (list, count, by id, tags) starts from that scope, so filters, search, paging and `total` cannot reveal other users' events (D-84).
- **Another user's event looks exactly like a missing one.** Both get the same 404 and the same log line (D-79).
- **Input is strict.** The query parameters are a closed list of single non-empty strings, and numbers must match an exact pattern (D-86). Search escapes `%`, `_` and `\` and uses bound parameters only (D-85).
- **Abuse limits.** Each user gets 120 events requests a minute. Lists are capped at 100 (D-78, D-80).
- **Logging.** Refusals are logged without secrets or event content: `access.denied`, `events.not_found`, `api.rate_limited`.
- **Tests guard the design.**
  - A route-list test fails when a new route appears without a declared requirement.
  - Boundary tests keep user data inside `UsersModule`.
  - Mutation checks confirmed that removing the scope, the marker check, the escaping or the rate limit makes tests fail.
