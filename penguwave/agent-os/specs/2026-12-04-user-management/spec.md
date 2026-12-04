# Spec 4 — User management API

Shape: `shape.md`. Standards: `security.md` (Authorization, Logging), `backend.md` (Structure, Input, Errors, Database, Security logging), `testing.md` (Authorization tests, Business rules and races, Logging tests, Test data and isolation). Decisions: D-4, D-6, D-15, D-20, D-21, D-60, D-64, D-72 to D-77, D-79, D-80, D-82, D-83, D-91 to D-101.

## Goal
Admins (holders of `users:manage`) list, create, change and delete users; everyone else is refused before anything about the request is examined. No response or log line ever carries a password or hash. The safety rules hold under concurrent requests on SQLite and Postgres: no admin changes or deletes themselves, and the system always keeps an active user who can manage users. Disabling or deleting a user ends their access at once and for good. Before the features, sessions get their own module and password hashing moves to `common/`, without changing behaviour.

## Requirements traced
| ID | How this spec satisfies it |
|---|---|
| C-5.4 | The four routes require `users:manage`; others get 403 (AC-5 to AC-9) |
| C-5.5 | Responses mapped to `{ id, email, role, status }`; leak checks on every body and log (AC-10, AC-31, AC-30) |
| B-5.6 | List, create, update role and status, delete (AC-10 to AC-23) |
| A-3.1 | The backend manages users (all of the above) |
| A-5.2 | Function-level check on every route; no mass assignment; self-actions and the last-admin rule (AC-6, AC-8, AC-14, AC-18, AC-24 to AC-28) |
| C-3.3 | 400, 401, 403, 404, 409, 429 in the uniform error shape (AC-31) |
| B-8.3 | Security table below |

## Design

### Endpoints
All four: `@RequirePermissions('users:manage')` on the controller (D-77) and `UserThrottlerGuard` (per-user budget shared with events, D-98). User shape: exactly `id`, `email`, `role`, `status`.

| Route | Body / param | Success | Errors |
|---|---|---|---|
| `GET /api/users` | — | 200, array of every user, ordered by `email`, then `id` (D-99) | — |
| `POST /api/users` | `CreateUserDto` | 201, the created user, `status: "active"` | 400 validation; 409 `Email already exists` (D-100) |
| `PATCH /api/users/:id` | `UserIdParam`, `UpdateUserDto` | 200, the updated user | 400 validation; 404 `User not found`; 400 `You cannot change your own role or status`; 409 `At least one active admin must remain` |
| `DELETE /api/users/:id` | `UserIdParam` | 200 `{ "message": "User deleted" }` | 400 validation; 404 `User not found`; 400 `You cannot delete your own account`; 409 `At least one active admin must remain` |

Every route also answers 401 (no or invalid token, disabled or deleted caller), 403 `Forbidden` (no `users:manage`) and 429 `Too many requests`.

**Order of checks.** Middleware first, for every caller alike: JSON parsing (400 `Malformed JSON body`), body size (413), origin check (403). Then `AuthGuard` (401) → `PermissionsGuard` (403) → `UserThrottlerGuard` (429) → validation pipe (400) → service: target exists (404) → self-action (400) → last-admin rule (409). A non-admin therefore gets 403 whatever the body or id, and never learns whether a user exists.

### DTOs (D-101; hand-written, `users/`)
- `CreateUserDto`: `email` `@IsEmail()`, `@MaxLength(254)`; `password` `@IsString()`, `@Length(15, 128)` (D-60, D-96); `role` `@IsIn(ROLES)`. All required. Any other key (including `status`, `id`, `passwordHash`) → 400 through `forbidNonWhitelisted`.
- `UpdateUserDto`: `role?` `@IsIn(ROLES)`; `status?` `@IsIn(USER_STATUSES)`. At least one: `@ValidateIf((o) => o.status === undefined)` + `@IsDefined({ message: 'role or status is required' })` on `role`, `@IsOptional()` on `status`. `email`, `password` and anything else → 400.
- `UserIdParam`: `id` `@IsString()`, `@Length(1, 64)`, like the column.

### Structure first (D-91, D-92)
A commit of moves and import paths only:
- `src/sessions/` (new, flat): `sessions.module.ts` (`TypeOrmModule.forFeature([RefreshToken])`, provides and exports only `RefreshTokenService`), `refresh-token.service.ts`, `refresh-token.entity.ts`, `sessions.constants.ts` (`SESSION_IDLE_MS`, `SESSION_ABSOLUTE_MS`, moved out of `auth.constants.ts`).
- `src/common/password.ts` and `password.spec.ts` (from `auth/services/`).
- `AuthModule` imports `SessionsModule` and registers no entity. `database`, `seed` and tests follow the paths.
- `architecture.spec.ts`: no value import of `sessions/refresh-token.entity.js` outside `sessions/` and `database/` (tests in `test/` may).

Then, in the feature commits: `RefreshTokenService.revokeAllForUser(userId)` (one `UPDATE … SET revokedAt WHERE userId AND revokedAt IS NULL`), and `UsersModule` imports `SessionsModule`.

### `users/` (ten source files, flat, D-73)
`users.module.ts`, `users.service.ts`, `users.controller.ts`, `permissions.ts`, `user.entity.ts`, `role-permission.entity.ts`, `create-user.dto.ts`, `update-user.dto.ts`, `user-id.param.ts`, `user.response.ts` (`toUserResponse`, field by field).

### `UsersService` (new methods)
- `list()`: `find({ order: { email: 'ASC', id: 'ASC' } })`.
- `create(actor, dto, ip)`: `id = randomUUID()`, `email` lowercased (D-4), `passwordHash = hashPassword(dto.password)`, `status: 'active'`, `createdAt = updatedAt = now`. `insert`; a unique violation (`isUniqueViolation(error)` from `database/unique-violation.ts`) → `ConflictException('Email already exists')`. Logs `user.create`.
- `update(actor, id, dto, ip)` and `remove(actor, id, ip)`, both inside `serialized(...)` (D-95):
  1. Load the target by id; missing → 404 `User not found`.
  2. `target.id === actor.id` → log `denied`, 400.
  3. Work out whether the change takes `users:manage` away from an active user: the target is active and its role grants `users:manage` now, and after the change it is disabled, deleted, or its new role lacks `users:manage` (read from `role_permissions`, D-94).
  4. If so, run the change as one conditional statement:
     `UPDATE users SET … WHERE id = :id AND EXISTS (SELECT 1 FROM users o INNER JOIN role_permissions rp ON rp.role = o.role WHERE rp.permission = 'users:manage' AND o.status = 'active' AND o.id <> :id)` (or the same `DELETE`). `affected = 0` → log `denied`, 409.
     Otherwise run it by id alone; `affected = 0` → 404 (deleted meanwhile).
  5. On a change to `disabled`: `revokeAllForUser(id)` (D-93). Deleting needs no call: `ON DELETE CASCADE` removes the tokens.
  6. Log `user.update` (with `changes`: the new values of the fields that differ from before; same values → `{}`) or `user.delete`. Return the mapped user, or `{ message: 'User deleted' }` from the controller.
- `serialized(fn)`: a private promise chain, so that changes run one after the other within the process. A failure releases the chain. No transaction anywhere (D-95).

### `database/unique-violation.ts` (D-100)
`isUniqueViolation(error)`: `error instanceof QueryFailedError` and `code` is `23505` or `SQLITE_CONSTRAINT_UNIQUE`.

### Security log (D-97)
`SecurityEvent` gains `changes?: { role?: Role; status?: UserStatus }` (types imported with `import type`).

| Event | When | `changes` | `result` |
|---|---|---|---|
| `user.create` | 201 | `{ role, status: 'active' }` | `success` |
| `user.update` | 200 | new values of changed fields | `success` |
| `user.update` | self-action 400, last-admin 409 | — | `denied` |
| `user.delete` | 200 | — | `success` |
| `user.delete` | self-action 400, last-admin 409 | — | `denied` |

`actorId` = the admin, `targetId` = the user id, `ip` = the client address. Not logged: `GET /api/users`, validation errors, 404s on users, duplicate emails. 403s are already `access.denied` (D-79).

### Configuration and data
No migration, no environment variable, no dependency. `.env.example` and `allowScripts` unchanged.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| Non-admin calls a user route (BFLA) | `@RequirePermissions('users:manage')`; global guard before pipes | `PermissionsGuard`; AC-4 to AC-9 |
| Role-name checks drifting from data | Permission checked, never `role === 'admin'`; last-admin counts the permission | `PermissionsGuard`, `UsersService`; AC-9, AC-26 |
| Mass assignment (`role` on create by others, `status`/`id`/`passwordHash`/`email`) | One DTO per operation; unknown fields → 400; nothing written | DTOs, `StrictValidationPipe`; AC-14, AC-18 |
| Password or hash in a response | Explicit mapping | `toUserResponse`; AC-10, AC-31 |
| Password, hash or email in the log | Typed fields; id instead of email | `SecurityLogService`; AC-29, AC-30 |
| Duplicate account by case or race | Lowercase; unique constraint decides → 409 | `UsersService.create`, `isUniqueViolation`; AC-11, AC-12 |
| Admin locks themselves out | Self role, status, delete → 400 | `UsersService`; AC-24, AC-25 |
| Two admins remove each other | Conditional statement + in-process lock | `UsersService.serialized`; AC-26, AC-27, AC-28 |
| Disabled user keeps or regains access | Guard check (spec 2); every session revoked on disable | `AuthGuard`, `RefreshTokenService.revokeAllForUser`; AC-17 |
| Deleted user keeps access | Guard; tokens removed by cascade | `AuthGuard`, migration FK; AC-21 |
| New user inherits a deleted user's events | Random UUIDs, never reused | `UsersService.create`; AC-22 |
| Weak password | 15-128 characters | `CreateUserDto`; AC-13 |
| Hashing as a resource sink | Per-user rate limit; 10 kB body | `UserThrottlerGuard`; AC-32 |
| Changes without a trace | `user.*` lines with actor, target, changes | `UsersService`; AC-29 |
| Module cycle or boundary erosion | `SessionsModule`; boundary test | `architecture.spec.ts`; AC-1 to AC-3 |

## Acceptance criteria
Test names start with the AC id. "Forbidden" means 403 and exactly `{ "error": "Forbidden" }`; "not found" means 404 and exactly `{ "error": "User not found" }`. Seed users: D-19. Tests remove the users they add and restore rows they change (Postgres shares one database per file).

**Structure**
- **AC-1** `RefreshToken` and `RefreshTokenService` live in `src/sessions/`; no file outside `sessions/` and `database/` imports the entity as a value; `AuthModule` registers no entity. `git diff -M` of the move commit shows renames and import lines only, and every spec 1-3 test passes unchanged apart from import paths.
- **AC-2** `password.ts` lives in `src/common/`; no file under `src/users/` imports anything from `src/auth/` except the decorators in `auth/decorators/`.
- **AC-3** `src/users/` has at most ten non-test source files and no subfolder; no `index.ts` exists under `src/`.

**Route requirements and roles**
- **AC-4** The route list test (spec 3 AC-5) also expects `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `DELETE /api/users/:id` → `users:manage`.
- **AC-5** Admin: `GET /api/users` → 200, the four seed users, each with exactly `id`, `email`, `role`, `status`, ordered by email then id.
- **AC-6** Analyst and viewer (`it.each` over role × the four routes, with valid bodies and a real target id) → forbidden; `access.denied` logged with the route template; the users table is unchanged.
- **AC-7** No token → 401 on all four. A user disabled after login, and a user deleted after login → 401 on all four. The seed disabled user cannot log in (spec 2, unchanged).
- **AC-8** Analyst with an invalid body (`{}`, `{ "role": "root" }`, extra fields), an unknown id, and a 65-character id → forbidden on POST, PATCH and DELETE, never 400 or 404.
- **AC-9** With `users:manage` added to the analyst role in `role_permissions`, the analyst's next request to `GET /api/users` → 200; with it removed from the admin role, the admin's next request → forbidden (D-6, D-82). Rows restored afterwards.

**Create**
- **AC-10** Valid create → 201, exactly the four keys, `id` a version-4 UUID, `status: "active"`, `email` lowercased. The stored `passwordHash` is an argon2id hash (`$argon2id$`) and not the password; the new user can log in with it and `GET /api/auth/me` returns the same object.
- **AC-11** Creating `ANALYST@PenguWave.io` → 409 `{ "error": "Email already exists" }`; the users count is unchanged.
- **AC-12** Two creates with the same email in different case, sent in parallel (repeated 10 times on fresh emails) → each time exactly one 201 and one 409, never a 500; one row per email. Same on Postgres.
- **AC-13** → 400, nothing written: missing `email`, `password` or `role`; `not-an-email`; a 255-character email; a password of 14 and of 129 characters; a password that is not a string; `role` of `Admin`, `root` or `null`. A 15- and a 128-character password → 201.
- **AC-14** A valid body plus one of `status`, `id`, `passwordHash`, `permissions`, `createdAt`, or a `__proto__` key → 400, nothing written.
- **AC-15** Two created users get different ids; neither id equals a seed id.

**Update**
- **AC-16** Admin sets the analyst's role to `admin` → 200 `{ id, email, role: "admin", status }`; with the access token they already had, the analyst's next `GET /api/users` → 200 and `GET /api/events` → 50. Setting it back → their next `GET /api/users` → forbidden. The analyst's refresh cookie still works after both changes (no revocation on a role change, D-93).
- **AC-17** A user with two sessions (two logins) is disabled → 200; both access tokens → 401 on their next request; both refresh cookies → 401; every `refresh_tokens` row of the user has `revokedAt` set. After the admin re-enables them, the old access tokens and refresh cookies still → 401, and a new login works.
- **AC-18** → 400 and the row unchanged: `{}`; `{ "role": null }`; `{ "status": "locked" }`; `{ "role": "Admin" }`; a valid field plus `email`, `password`, `passwordHash`, `id` or `__proto__`. `{ "role": "viewer", "status": "disabled" }` → 200 with both applied.
- **AC-19** Unknown id → not found; a 65-character id → 400.
- **AC-20** A PATCH that sets the current values → 200, the user unchanged, logged with `changes: {}`.

**Delete**
- **AC-21** Delete → 200 `{ "message": "User deleted" }`; the user is gone from `GET /api/users`; their access token → 401; their refresh cookie → 401; no `refresh_tokens` row of theirs remains.
- **AC-22** A created analyst's events (inserted by the test) remain after the delete; the admin reads each by id → 200, and the list total for the admin is unchanged. A new user created with the same email gets a different id and sees none of those events.
- **AC-23** Unknown id → not found; deleting the same id twice → 200, then not found.

**Self-actions (D-15)**
- **AC-24** Admin PATCHes themselves with `role`, with `status`, and with both → 400 `{ "error": "You cannot change your own role or status" }`; DELETE themselves → 400 `{ "error": "You cannot delete your own account" }`. Their row is unchanged and their session still works.
- **AC-25** Admin PATCHes themselves with an invalid body (`{}` or an extra field) → 400 with the validation message, not the self-action message (validation runs first).

**Last active admin (D-94, D-95)**
- **AC-26** Called on `UsersService` directly with an actor that is not an active admin (so the caller does not count, which HTTP cannot produce): making the only active admin an analyst, disabling them, or deleting them → 409 `At least one active admin must remain`, row unchanged, logged `denied`. Changing a disabled admin, or another non-admin, succeeds in the same setup. A role given `users:manage` in `role_permissions` counts as an admin.
- **AC-27** Two active admins, A (seed) and B (created), each send a request removing the other at the same moment, through HTTP with `Promise.all`, 20 rounds each for role change, disable and delete: after every round at least one active user holds `users:manage`, no response is a 500, and at least one request returned 200. The loser gets 409, or 401/403 if the winner's change reached it before its guard ran. Same on Postgres.
- **AC-28** Mutation check, recorded in the report: with `serialized` removed, AC-27 fails on Postgres; with the `EXISTS` condition removed, AC-26 fails.

**Logging and leaks**
- **AC-29** Create, update, delete, a self-action and a 409 each write exactly the line in the table above (`actorId` the admin, `targetId` the user id, the client `ip`, `changes` as listed). `GET /api/users`, a 400, a 404 and a duplicate email write no `user.*` line.
- **AC-30** Every log-capturing block ends with `expectLogFreeOf`: the passwords sent to `POST /api/users`, seed passwords, password hashes, access tokens, refresh cookies, and the emails of created users.
- **AC-31** Every user object in every response has exactly `id`, `email`, `role`, `status`; no response body of the four routes contains `password` or `passwordHash`, or the text of a password sent in the request; every error body is exactly `{ "error": string }`.

**Rate limit, portability, CI**
- **AC-32** An admin's 120 requests within a minute across `GET /api/events` and `GET /api/users` exhaust one budget: the next `GET /api/users` → 429 `{ "error": "Too many requests" }` with `Retry-After`, logged as `api.rate_limited`; another admin is not affected.
- **AC-33** `npm run build`, `lint`, `test`, `test:e2e` and `test:e2e:postgres` pass; AC-12 and AC-27 pass on both databases. No new dependency, `allowScripts` unchanged, `npm audit` has no high or critical production finding.

## Out of scope
The frontend users page and confirmations (spec 5b); self-service password change, reset, invitations, MFA, profile; a common or breached password check and forced change (D-96); ending a user's sessions without disabling them (ASVS 7.4.5); several instances on Postgres (D-95, README); editing `role_permissions` through the API; `permissions` in `/me`; paging the user list (D-99).
