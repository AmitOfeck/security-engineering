# Spec 4 — Acceptance report

Run on 2026-12-04 with Node.js 26.13.1 and npm 11.20.0, from `backend/`, on a fresh build (`dist/` was deleted first). No `.env` file was used; the tests set their own test-only values (`test/setup-env.ts`).

## Commands
```
npm run build              exit 0
npm run lint               exit 0   (oxlint, type-aware, warnings fail)
npx prettier --check src test   All matched files use Prettier code style!
npm test                   exit 0   7 files, 48 tests
npm run test:e2e           exit 0   16 files, 325 tests (SQLite)
npm run test:e2e:postgres  exit 0   16 files, 325 tests (postgres:18-alpine in Docker)
npm audit                  found 0 vulnerabilities
npm audit --omit=dev       found 0 vulnerabilities
```

These are the results of the final run, after merging `main` (the spec 3 QA fixes) and after the QA fixes below, on a fresh build. The first run, before both, had 309 e2e tests on each database; merging `main` added 11, and the QA regression tests 5.

After the run, `git status` shows no `.env`, database or `dist/` file inside `penguwave/`.

### The race before the fix (AC-27)
AC-27 was written and run before `serialized()` existed. On SQLite it passed, because the single connection runs one statement at a time. On Postgres all three cases failed in the first two rounds: both admins got 200 and no active admin remained.
```
× AC-27: two active admins sending a role change of each other at once leave at least one active admin
× AC-27: two active admins sending a disable of each other at once leave at least one active admin
× AC-27: two active admins sending a delete of each other at once leave at least one active admin
AssertionError: round 1: 200, 200: expected +0 to be 1 // Object.is equality
AssertionError: round 0: 200, 200: expected +0 to be 1 // Object.is equality
Tests  3 failed | 306 passed (309)
```
With `serialized()` the same test passes on both databases (commit `1bff0d2`).

### Mutation checks
Each check edited a file, ran the tests named, then wrote the saved original back. `git diff` was clean afterwards apart from the work in progress.

| Mutation | Result |
|---|---|
| `serialized()` absent (the code before commit `1bff0d2`) | AC-27 fails on Postgres in all three cases (output above) |
| `EXISTS` condition removed from `requireOtherActiveManager` | 2 tests fail: AC-26 "demoting, disabling or deleting the only active admin" and AC-26 "a role given users:manage counts" |
| Value import of `RefreshToken` added in `src/auth/auth.module.ts` (T1) | The boundary test in `architecture.spec.ts` fails |

## Acceptance criteria
Test files are in `backend/test/` unless they end in `.spec.ts` (unit tests next to the code). Every test name starts with its AC id.

| AC | Result | Evidence |
|---|---|---|
| AC-1 | Pass | `src/sessions/` holds the entity and service; `architecture.spec.ts`: only `sessions/` and `database/` import `RefreshToken` as a value; `AuthModule` registers no entity. Commit `ee03bb5`: `git diff -M` shows renames, import lines, the new module, the moved constants and the boundary check; every spec 1-3 test passed with import changes only |
| AC-2 | Pass | `src/common/password.ts`; under `src/users/` the only imports from `src/auth/` are `auth/decorators/auth.decorators.js` and `auth/decorators/permissions.decorators.js` (in `users.controller.ts`) |
| AC-3 | Pass | `src/users/` has exactly ten non-test source files and no subfolder; `find src -name index.ts` finds nothing |
| AC-4 | Pass | `authorization.e2e-spec.ts`: the route map now includes `GET`, `POST /api/users` and `PATCH`, `DELETE /api/users/:id` → `users:manage` |
| AC-5 | Pass | `users.e2e-spec.ts`: the four seed users, exactly four keys each, in email order |
| AC-6 | Pass | `users.e2e-spec.ts` (`it.each`, 8 cases): analyst and viewer × four routes with valid bodies and a real target → forbidden; `access.denied` with `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id` or `DELETE /api/users/:id`; every user row (including the hash) unchanged |
| AC-7 | Pass | `users.e2e-spec.ts`: no token → 401 on all four routes; admins disabled and deleted after login → 401 on all four, and the target is unchanged; the seed disabled user cannot log in |
| AC-8 | Pass | `users.e2e-spec.ts`: analyst with `{}`, an invalid role and extra fields on POST, and with `{}`, `role: root`, an extra field, an unknown id and a 65-character id on PATCH and DELETE → forbidden every time |
| AC-9 | Pass | `users.e2e-spec.ts`: `users:manage` added to analyst → 200; removed from admin → forbidden; rows restored by `cleanUp` |
| AC-10 | Pass | `users.e2e-spec.ts`: 201, four keys, v4 UUID, lowercased email, `$argon2id$` hash that does not contain the password, login works and `/me` returns the same object |
| AC-11 | Pass | `users.e2e-spec.ts`: `ANALYST@PenguWave.io` → 409 `Email already exists`, count unchanged |
| AC-12 | Pass | `users.e2e-spec.ts`: 10 rounds of two parallel creates in different case → `[201, 409]` each round, one row per email, on SQLite and Postgres |
| AC-13 | Pass | `users.e2e-spec.ts` (11 cases) → 400, nothing written; 15 and 128 characters → 201 |
| AC-14 | Pass | `users.e2e-spec.ts`: `status`, `id`, `passwordHash`, `permissions`, `createdAt` and a raw `__proto__` key → 400, nothing written |
| AC-15 | Pass | `users.e2e-spec.ts`: two different ids, neither a seed id |
| AC-16 | Pass | `users.e2e-spec.ts`: analyst → admin: same token gets `GET /api/users` 200 and 50 events; back to analyst → forbidden; the refresh cookie works after both changes |
| AC-17 | Pass | `refresh-tokens.e2e-spec.ts`: `revokeAllForUser` ends both sessions of one user and none of another's, and a revoked token counts as reuse. `users.e2e-spec.ts`: disable with two sessions → both tokens and cookies 401, every token row revoked; after re-enabling they stay 401 and a new login works |
| AC-18 | Pass | `users.e2e-spec.ts` (8 cases plus `__proto__`) → 400, every row unchanged; `{ role: viewer, status: disabled }` → 200 with both applied |
| AC-19 | Pass | `users.e2e-spec.ts`: unknown id → not found; 65 characters → 400 |
| AC-20 | Pass | `users.e2e-spec.ts`: current values → 200, unchanged, one `user.update` line with `changes: {}` |
| AC-21 | Pass | `users.e2e-spec.ts`: 200 `{ message: 'User deleted' }`; gone from the list; token and cookie 401; no `refresh_tokens` row left |
| AC-22 | Pass | `users.e2e-spec.ts`: two events of a created analyst survive the delete, the admin reads both and the paged total is unchanged; a new user with the same email gets another id, a total of 0, and 404 on both events |
| AC-23 | Pass | `users.e2e-spec.ts`: unknown id → not found; same id twice → 200 then not found; 65 characters → 400 |
| AC-24 | Pass | `users.e2e-spec.ts`: self role, status, both → 400 with the self message; self delete → 400 with its message; rows unchanged and the session still works |
| AC-25 | Pass | `users.e2e-spec.ts`: self with `{}` → `role or status is required`; self with an extra field → the validation message, never the self message |
| AC-26 | Pass | `users.e2e-spec.ts`, on `UsersService` with the analyst as actor: demoting, disabling and deleting the only active admin → 409, rows unchanged, one `denied` line each; a disabled admin and a non-admin can be changed and deleted; with `users:manage` given to the viewer role the seed admin can be demoted and the viewer is then protected |
| AC-27 | Pass | `users.e2e-spec.ts`: 20 rounds each of role change, disable and delete between two active admins through HTTP with `Promise.all`; after every round exactly one active user holds `users:manage`, at least one response is 200, and every response is 200, 401, 403 or 409. Passes on SQLite and Postgres; failed on Postgres before the lock (above) |
| AC-28 | Pass | Mutation checks above |
| AC-29 | Pass | `users.e2e-spec.ts`: exact lines for create, update (`changes: { role: 'admin' }`), self update and self delete (`denied`), delete, and the 409s (AC-26); a list, a 400, a 404 and a duplicate email write no `user.*` line |
| AC-30 | Pass | Every block of `users.e2e-spec.ts` ends with `expectLogFreeOf` over every password sent, seed passwords, every hash in the table, access tokens, refresh cookie values and created emails |
| AC-31 | Pass (see deviations) | Success bodies checked by exact keys or `toEqual`; error bodies by `toEqual` or `expectErrorBody` (keys exactly `['error']`); `expectNoSecrets` on list, create, update and invalid bodies: no `"passwordHash":` key, no `$argon2`, no password value sent by any test |
| AC-32 | Pass | `users.e2e-spec.ts`: 120 requests over events and users → the next `GET /api/users` 429 with `Retry-After` and `api.rate_limited`; another admin unaffected |
| AC-33 | Pass | All commands above; AC-12 and AC-27 pass on both databases; `package.json` and `package-lock.json` unchanged from `main`; `allowScripts` unchanged; 0 vulnerabilities |

## Black-box QA (D-89)
`/qa-feature` ran against the built app over real HTTP: 122 cases from a plan written from the documents only (`qa-report.md`). 119 passed, one was blocked (the 16-minute token expiry, covered by spec 2), and three findings came up. All three are fixed, each with a regression test that failed before the fix:

| Finding | Severity | Fix | Commit |
|---|---|---|---|
| F-1: a deleted seed user came back on the next start, with the seed password and its old events | high | Seed users only while the users table is empty (D-102) | `1dc4861` |
| F-2: the app did not start after a deleted seed user's email was reused | medium | Same change as F-1 | `1dc4861` |
| F-3: `PATCH` accepted `"status": null` as if absent | low | `status` validated whenever sent; rule added to `backend.md` | `90af539` |

The four notes (look-alike emails, password length in code points, a malformed `X-Forwarded-For` logged as is, 400 for an over-long login password) are not fixed; see `qa-report.md`. N-1 and N-2 are listed under documentation gaps.

## Deviations from the spec and task list
- **AC-31 checks the `passwordHash` key, not the word.** A validation error names the field it refuses (`property passwordHash should not exist`, or a message about `password`). That is not a leak, so the check looks for a `"passwordHash":` key, an argon2 hash and the text of every password a test sent.
- **AC-27 uses two fresh admins per round, with the seed admin disabled for the test.** The spec says A is the seed admin. Disabling ends the target's sessions and deleting removes them, so every round needs new admins and new logins anyway; fresh admins also keep each one well inside the per-user rate limit. The check is stricter than the spec: exactly one active admin remains, not "at least one".
- **AC-26's actor is the seed analyst.** Any id that is not an active admin works; the analyst keeps the log line realistic.
- **AC-6 compares every user row, hash included,** instead of only the count.
- **A flaky test fixed.** `app.e2e-spec.ts` AC-2 (spec 1: the built app exits on an invalid configuration) timed out twice at 3 seconds while the whole suite ran, because `runBuiltApp` killed the process after 3 seconds and several built-app processes start in parallel. The default is now 15 seconds, like the other callers use (commit `4ba5288`); two full runs afterwards passed.
- **Decisions renumbered to D-91 to D-101.** While this branch was open, `main` received D-89 (black-box QA) and D-90 (no NUL character) from the spec 3 QA. Merging `main` into this branch moved this spec's decisions up by one in every document and code comment. The commit messages written before the merge (`0a0483c`, `0284664`, `1bff0d2`) still use the old numbers, D-90 to D-100.
- **`user-id.param.ts` was added in T2** and first used in T5, as the task list said.

## Decisions and standards changed
- **New decisions:**
  - D-91: sessions get their own module.
  - D-92: password hashing lives in `common/`.
  - D-93: disabling ends every session; a role change does not; deleting relies on the cascade.
  - D-94: an "active admin" is an active user whose role grants `users:manage`.
  - D-95: the last-admin rule is one conditional statement under an in-process lock; one instance only.
  - D-96: admin-set passwords are 15-128 characters, with no blocklist and no forced change; ASVS deviations documented.
  - D-97: admin actions are logged with the changed fields, without email or secrets.
  - D-98: the users routes share the per-user rate limit with events.
  - D-99: the user list is complete and ordered by email, then id.
  - D-100: a duplicate email is decided by the unique constraint.
  - D-101: one hand-written DTO per operation.
  - D-102: seed users are created on the first start only (from the QA, F-1 and F-2).
- **Amended:** D-26 (by D-102), D-15, D-21, D-60, D-78, D-79, D-80 (notes pointing to the new decisions).
- **Key decisions table:** rows for D-93 and D-95.
- **Standards:**
  - `backend.md`: one DTO per operation, PATCH needs at least one field, 409 from the constraint, no transactions in request paths, conditional statement plus lock, admin logging. After the QA, also: an optional body field is validated whenever it is sent (`@ValidateIf`, not `@IsOptional`).
  - `security.md`: three lines on user management.
  - `testing.md`: "Business rules and races", "Logging tests", and Postgres cleanup.
- **Also updated:** `api-spec.md` (Users section), `roadmap.md`, `docs/threat-model.md` ("Admin mistakes or abuse", "Stolen session").
- No new decision came up during implementation; the lock and the race test follow D-95 as written. The QA led to D-102.

## Documentation gaps
Found while shaping and now closed:
- Error bodies and messages of the four users routes, and the 409 cases, in `api-spec.md`.
- What happens to sessions on disable, delete and role change (D-93).
- What counts as an admin for the last-admin rule (D-94).
- Which module may end sessions (D-91).

Still open:
- Emails are lowercased but not Unicode-normalised, so a look-alike such as a fullwidth `ａnalyst@penguwave.io` can be created next to `analyst@penguwave.io` (QA N-1). Only an admin can create users; NFKC normalisation or ASCII-only emails would each be a decision.
- The API spec does not say that password length counts characters (code points), not bytes (QA N-2).
- `GET /api/auth/me` does not return `permissions` (since spec 3). The users page and the nav link need a way to know the caller may manage users (see the spec 5b notes).
- `README.md` does not yet describe user management (see below; spec 6).
- The test files are not type-checked by `npm run build`: `npx tsc --noEmit` reports two errors in `events.e2e-spec.ts` and `seed-users.e2e-spec.ts`, both from earlier specs and untouched here. A `tsconfig` for tests would close this; it is outside this spec.

## Known limitations
- **One instance only (D-95).** The lock lives in the process. Two instances on Postgres could still remove each other's last admin at the same moment. Running several instances needs a database lock (`SELECT … FOR UPDATE` or an advisory lock) instead; the README must say so.
- **ASVS deviations of D-96.** Admin-set passwords are not checked against common (6.2.4) or breached (6.2.12) passwords, are not system-generated or forced to change on first login (6.4.1), and the admin knows them (6.4.6). There is no self-service change yet.
- **No "end sessions" action without disabling (ASVS 7.4.5).** An admin can end a user's sessions only by disabling them; re-enabling does not bring the old sessions back.
- **A role change keeps the refresh token (D-93).** The new permissions apply on the next request, so this is safe, but the session is not renewed as the Session Management Cheat Sheet suggests.
- **Rate limits are in memory** and shared between events and users per user (D-98).

## Notes for spec 5b (frontend users page)
- **Endpoints.** `GET /api/users` (array, ordered by email), `POST /api/users` `{ email, password, role }` → 201, `PATCH /api/users/:id` `{ role?, status? }` (at least one) → 200 with the user, `DELETE /api/users/:id` → 200 `{ message: 'User deleted' }`. Every user is exactly `{ id, email, role, status }`.
- **Errors to show.**
  - 400 `{ error }` with the validation message: show it next to the form.
  - 400 `You cannot change your own role or status`, `You cannot delete your own account`.
  - 404 `User not found`: the list is stale; reload it.
  - 409 `Email already exists`, `At least one active admin must remain`.
  - 403 `Forbidden`: the caller lost `users:manage`; reload `/me` and leave the page.
  - 429 with `Retry-After`: shared with the events page (120 a minute per user).
- **The admin's own row.** Hide or disable the role, status and delete controls on it. The server refuses them anyway.
- **Confirm destructive actions.** Ask before delete and disable, naming the user. Say that disabling logs the user out everywhere, and that deleting cannot be undone (their events stay).
- **Passwords.** 15-128 characters, any characters. Never keep the password in state after the request, and never show it again.
- **After a role change.** It applies on the user's next request. The page should refetch the list after every change. If the current user's own access changes (another admin demotes them), the next users request gives 403: refetch `/me` and update the nav.
- **Nav link.** `/me` has no `permissions` (see Documentation gaps). Either add them to `/me` (a contract change that needs a decision) or show the link by role on the client, which is display only.

## Suggested README content (spec 6)
**Managing users safely**
- Only users whose role grants `users:manage` (the admin role) can list, create, change or delete users. The check is on the permission, never on the role name, and it reads the database on every request.
- Each operation accepts only its own fields. Create takes `email`, `password` and `role`; change takes `role` and `status`. Anything else, including `id`, `passwordHash` or `__proto__`, gets 400, and nothing is written.
- Responses are mapped field by field to `{ id, email, role, status }`, so a hash cannot leak. The log records who changed whom, from where, and the new role or status, but never an email, password, hash or token.

**The last-admin rule**
- An admin cannot change their own role or status, or delete themselves.
- A change that would leave no active user holding `users:manage` is refused with 409.
- Check and change are one SQL statement, and these changes run one at a time inside the process, so two admins removing each other at the same moment cannot both succeed. A test proves this on SQLite and Postgres, and it failed on Postgres before the lock was added.
- This holds for one backend instance. Several instances need a database lock instead.

**Sessions on account changes**
- Disabling a user ends every session at once: their access tokens and refresh cookies stop working on the next request, and re-enabling does not bring them back.
- Deleting a user removes their sessions with them. Their events stay, visible to admins only. A new user with the same email gets a new id and sees none of them.
- A role change applies on the user's next request, without a new login.
