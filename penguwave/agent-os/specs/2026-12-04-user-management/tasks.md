# Tasks — Spec 4: User management API

Commits follow the task groups (D-59): at least one commit per group, and a security change gets its own commit. After every task the backend builds and starts, `GET /api/health` answers, and `npm run build`, `npm run lint`, `npm test` and `npm run test:e2e` pass. Commands run in `backend/` on Node.js 26 (`/opt/homebrew/opt/node@26/bin`; the shell's default is older). Every test name starts with its AC id; every test that captures the log ends with `expectLogFreeOf`, including the passwords the test sent (AC-30). Tests remove the users and events they add and restore rows they change, because on Postgres the apps of one file share a database. The users routes share the per-user rate limit with events (D-97), so a test file that sends many requests as one admin uses a fresh admin or its own app.

## Group 0 — Documents

- [x] **T0: Standards, shape, spec, decisions**
  Already committed: `backend.md`, `security.md`, `testing.md` additions; `shape.md`, D-90 to D-100 and the amendment notes; `spec.md`, `api-spec.md`, `roadmap.md`, `docs/threat-model.md`. This file is committed with the first code group.
  Commits: `docs: add standards for user management, races and admin logging`, `docs: shape user management (D-90 to D-100)`, `docs: specify the user management API`.

## Group A — Structure (D-90, D-91)

- [x] **T1: Sessions module and password hashing in `common/`**
  `git mv` `auth/entities/refresh-token.entity.ts` and `auth/services/refresh-token.service.ts` into `src/sessions/`; new `sessions.module.ts` (registers `RefreshToken`, exports only `RefreshTokenService`); `SESSION_IDLE_MS` and `SESSION_ABSOLUTE_MS` move from `auth.constants.ts` to `sessions/sessions.constants.ts`. `git mv` `auth/services/password.ts` and `password.spec.ts` to `src/common/`. `AuthModule` imports `SessionsModule` and registers no entity. Import paths in `database`, `seed` and tests follow. `architecture.spec.ts` gains the check that only `sessions/` and `database/` import the `RefreshToken` entity as a value.
  ACs: AC-1, AC-2 (password part), AC-3 (no `index.ts`).
  Verify: build, lint, unit and e2e tests pass with no test changed except import lines; `git diff -M --stat` shows renames; `git diff -M` shows only import lines, the new module file, the moved constants and the new boundary check; adding a value import of `RefreshToken` in `src/auth/` makes the boundary test fail (checked by hand, reverted); `npm run test:e2e:postgres` passes.
  Commit (alone): `refactor: give sessions their own module and move password hashing to common`.

## Group B — Listing and creating users (D-96 to D-100)

- [x] **T2: `GET /api/users`, the controller and its guards**
  `UsersController` with `@RequirePermissions('users:manage')` and `@UseGuards(UserThrottlerGuard)`; `UsersService.list()` ordered by email, then id; `toUserResponse` in `user.response.ts`; `UserIdParam` (used from T5). The spec 3 route list test (AC-5 there) gains `GET /api/users`.
  ACs: AC-4 (this route), AC-5, AC-6, AC-7, AC-9, AC-31 (list), AC-32.
  Verify: e2e: admin gets the four seed users with exactly four keys, in order; analyst and viewer → forbidden and `access.denied` logged; no token, disabled-after-login and deleted-after-login → 401; `users:manage` added to the analyst role → 200 on the next request, removed from the admin role → forbidden (rows restored); 120 events requests then `GET /api/users` → 429 with `Retry-After`, another admin unaffected.

- [x] **T3: `POST /api/users`**
  `CreateUserDto`; `UsersService.create()` with `randomUUID`, lowercased email, `hashPassword`, `status: 'active'`; `database/unique-violation.ts` (`isUniqueViolation`, with a unit test of both codes and of other errors); 409 `Email already exists`. `SecurityEvent` gains the typed optional `changes`; `user.create` logged. Route list test gains `POST /api/users`.
  ACs: AC-4 (this route), AC-6, AC-8 (POST), AC-10 to AC-15, AC-29 (create), AC-30, AC-31 (create).
  Verify: e2e: 201 with exactly four keys, v4 UUID, lowercased email, `$argon2id$` hash in the row, login works; mixed-case duplicate → 409, count unchanged; 10 parallel pairs of creates → one 201 and one 409 each, never 500; every invalid and extra-field body → 400 with nothing written; 15 and 128 characters accepted; analyst with an invalid body → forbidden; log line with `changes: { role, status: 'active' }`, and neither the password nor the new email anywhere in the log; `npm run test:e2e:postgres` for the race.

Commit for T2 and T3: `feat: list and create users`.

## Group C — Changing and deleting users (D-15, D-92, D-93)

- [x] **T4: End every session of a user**
  `RefreshTokenService.revokeAllForUser(userId)`: one update that sets `revokedAt` on every unrevoked token of the user. `UsersModule` imports `SessionsModule`.
  ACs: AC-17 (service part).
  Verify: e2e in `refresh-tokens.e2e-spec.ts`: two sessions of one user and one of another; after the call, both sessions of the first are inactive (`isSessionActive` false), the other user's session is untouched.

- [x] **T5: `PATCH /api/users/:id`**
  `UpdateUserDto` (at least one of `role`, `status`, D-100); `UsersService.update()`: 404, self-action 400, the last-admin conditional `UPDATE` with `EXISTS` on an active user holding `users:manage` (D-93) when the change takes that permission from an active user, 409 on `affected = 0`, `revokeAllForUser` on a change to `disabled`, `user.update` with `changes` (new values of changed fields) or `denied`. Route list test gains the route.
  ACs: AC-4 (this route), AC-6, AC-8 (PATCH), AC-16 to AC-20, AC-24, AC-25, AC-26 (role and status), AC-29 (update, self, 409), AC-30, AC-31 (update).
  Verify: e2e: role change applies on the target's next request with the same token and keeps their refresh cookie; disabling a user with two sessions kills both tokens and cookies, and re-enabling does not bring them back; every invalid body → 400 with the row unchanged; unknown and 65-character ids; same values → 200 with `changes: {}`; self role, status and both → 400 with the self message, self with `{}` → the validation message. Service-level test with an actor that is not an active admin: demoting or disabling the only active admin → 409 and logged `denied`; a disabled admin or a non-admin can still be changed; a role given `users:manage` counts.

- [x] **T6: `DELETE /api/users/:id`**
  `UsersService.remove()`: 404, self-action 400, conditional `DELETE` with the same `EXISTS` when the target is an active admin, 409 on `affected = 0`, `user.delete` logged. Route list test complete (all four routes).
  ACs: AC-4 (complete), AC-6, AC-8 (DELETE), AC-21 to AC-23, AC-24 (delete), AC-26 (delete), AC-29 (delete), AC-30, AC-31 (delete).
  Verify: e2e: 200 `{ "message": "User deleted" }`; the user's access token and refresh cookie → 401 and no `refresh_tokens` row remains; events of a deleted user (inserted by the test) stay visible to the admin by id, and a new user with the same email gets another id and sees none of them; second delete → not found; self → 400; service-level test: deleting the only active admin with an actor that is not one → 409.

Commit for T4 to T6: `feat: change and delete users with the safety rules`.

## Group D — Concurrency (D-94)

- [x] **T7: Serialize changes that can remove the last admin**
  First the test (AC-27): two active admins remove each other through HTTP with `Promise.all`, 20 rounds each for role change, disable and delete; after every round at least one active user holds `users:manage`, no response is a 500, at least one is 200. Run it on Postgres without the lock and record the failure. Then `UsersService.serialized()`: a private promise chain around `update` and `remove` that releases on failure.
  ACs: AC-27, AC-28.
  Verify: AC-27 fails on Postgres before the lock (output quoted in the report) and passes after it on SQLite and Postgres; all earlier tests pass. Mutation checks by hand, then reverted: lock removed → AC-27 fails on Postgres; `EXISTS` condition removed → AC-26 fails.
  Commit (alone): `security: keep an active admin when admins change each other at once`.

## Group E — Verification, report and QA

- [ ] **T8: Full check and report**
  Fresh build (`dist/` deleted); `npm run build`, `lint`, `npx prettier --check src test`, `npm test`, `npm run test:e2e`, `npm run test:e2e:postgres`, `npm audit`, `npm audit --omit=dev`. Check every AC with its evidence. Write `report.md`: results, mutation checks, deviations, decisions and standards changed, documentation gaps, known limitations (one instance for D-94, ASVS deviations of D-95, 7.4.5), notes for spec 5b (the four endpoints, their errors and messages, the admin's own row, confirming destructive actions, what happens to sessions, `/me` and the nav after a role change), and the README content (managing users safely, the last-admin rule, sessions on account changes).
  ACs: AC-33, and AC-30 and AC-31 confirmed across the suite.
  Verify: every command exits 0 and its output is quoted in the report; `git status` shows no `.env`, database or `dist/` file.
  Commit: `docs: add spec 4 acceptance report`.

- [ ] **T9: Black-box QA (D-89)**
  Run `/qa-feature 2026-12-04-user-management` once the command is on `main` (today it is only on `qa/feature-qa-command`). Bring the findings to the user before fixing anything; each fix then goes through this workflow with a regression test, a security fix in its own commit. The QA report and what was and was not fixed are added to `report.md`.
  Verify: `qa-report.md` in the spec folder; each finding marked fixed (with its commit) or not (with the reason).
