# Shape: Spec 4 — User management API

Status: approved by the user on 2026-12-04. Q1-Q5 answered with the recommended option; the folded recommendations were accepted with them. Recorded as D-91 to D-101. (D-89 is taken by the QA command on the `qa/feature-qa-command` branch, not yet on `main`.)

## Summary
Holders of `users:manage` (admins) list, create, update and delete users through `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id` and `DELETE /api/users/:id`. Everyone else gets 403 before anything about the request or the target is looked at. New users get a random UUID, a lowercased email and an argon2id hash of an admin-set password (15-128 characters); a duplicate email gets 409, also when two creates race. PATCH changes only `role` and `status`. An admin cannot change their own role or status or delete themselves (400), and no request, alone or racing another, may leave the system without an active user who holds `users:manage` (409). Disabling a user ends all their sessions; deleting removes them through the existing cascade. Every action is logged with who did what to whom, and never with a password, hash or email. Before any of this, sessions move into their own module and password hashing into `common/`, so `users` can end sessions and hash passwords without a dependency cycle.

## Requirements covered
C-5.4, C-5.5, B-5.6, A-3.1 (manages users), A-5.2 (actions a user is not authorized for). Also C-3.3 (400, 403, 404, 409 in the uniform error shape) and B-8.3.
Decisions served: D-4, D-6, D-14, D-15, D-17, D-60, D-20, D-21, D-64, D-70, D-72 to D-77, D-79, D-80, D-82, D-83; constraints from D-1, D-23, D-43, D-51, D-59.
Threat-model rows: Access beyond your role (`"role": "admin"` in a body, the admin API called by others); Admin mistakes or abuse (last admin, changes without a trace); Stolen session (keep working after being disabled); Leaked secrets (passwords in logs or responses); Password guessing (length rule for new passwords).

## Out of scope
- The users page in the frontend, confirming destructive actions, hiding actions on the admin's own row (spec 5b; this spec's report lists what 5b needs).
- Self-service password change, password reset, invitations, MFA, a self-service profile (not in the roadmap).
- A breached or common password check (D-96), forcing a change of the admin-set password (D-96).
- An endpoint to end a user's sessions without disabling them (ASVS 7.4.5; noted as a limitation).
- Adding `permissions` to `/me` (open for spec 5b, spec 3 report).
- Editing `role_permissions` through the API.

## Builds on specs 1-3 (changed, not rebuilt)
| Area | Change |
|---|---|
| `src/auth/entities/refresh-token.entity.ts`, `src/auth/services/refresh-token.service.ts`, session constants in `auth.constants.ts` | Move to a new `src/sessions/` module that exports `RefreshTokenService` (D-91). Moves only, in their own commit |
| `src/auth/services/password.ts` (+ spec) | Moves to `src/common/password.ts` (D-92). Same commit |
| `AuthModule` | Imports `SessionsModule`; no longer registers `RefreshToken` |
| `src/architecture.spec.ts` | New check: only `sessions/` and `database/` import the `RefreshToken` entity as a value (D-91) |
| `RefreshTokenService` | New method that revokes every session of a user (D-93) |
| `UsersModule`, `UsersService` | Imports `SessionsModule`; write methods; controller, DTOs, response mapper. Stays flat at ten source files (D-73) |
| `SecurityLogService` | Optional typed `changes` field (D-97); `user.delete` already listed |
| `test/authorization.e2e-spec.ts` (AC-5 of spec 3) | The four new routes with `users:manage` |
| Import paths | `seed`, `database`, tests follow the moved files |

No new dependency, no migration, no new environment variable.

## Attacker-controlled input
The JSON body of POST and PATCH (field names, values, types, extra fields, `__proto__`), the `:id` path segment, the access token (verified by spec 2's guard), request timing and concurrency (two requests at once), request volume. An admin's own token is also attacker-controlled when it is stolen: the safety rules apply to admins too.

## Threats and planned mitigations
| Threat | Mitigation |
|---|---|
| A non-admin calls a user endpoint (BFLA, API5) | `@RequirePermissions('users:manage')` on the controller; the global guard refuses before pipes and handlers run, so a bad body or unknown id still gets 403 and nothing about users leaks |
| `"role": "admin"`, `status`, `id`, `passwordHash` or `email` smuggled into a body (mass assignment, API3) | One DTO per write with only its writable fields; `forbidNonWhitelisted` → 400 and nothing written; entity never bound from input |
| Password or hash in a response (C-5.5) | Explicit response mapping to `{ id, email, role, status }` |
| Password, hash or another person's email in the log | Typed log fields with no place for them; `targetId` is the user id; leak checks include the passwords sent to `POST /api/users` |
| Two creates with the same email (race) → 500 or a duplicate | Unique constraint decides; its violation → 409 on both databases |
| Case variants of an email creating two accounts | Lowercased before storing and comparing (D-4) |
| Two admins demoting or disabling each other at once → no admin left | One conditional statement checked by `affected`, serialized in-process (D-95); a parallel test on SQLite and Postgres |
| An admin locking themselves out | Self role, status and delete → 400 (D-15) |
| A disabled user keeps working, or gets old sessions back when re-enabled | Guard rejects disabled users on the next request (spec 2); disabling revokes every session (D-93) |
| A deleted user keeps working | Guard rejects; refresh tokens deleted by the foreign-key cascade |
| A new user inheriting a deleted user's events | Random UUIDs, never reused (D-20) |
| A weak admin-set password | 15-128 characters (D-60); no composition rules |
| Expensive requests (argon2id with 64 MiB per create) | Per-user rate limit shared with events (D-98); 10 kB body limit (D-27) |
| Changes without a trace | `user.create`, `user.update`, `user.delete` with actor, target, IP, result and the changed fields (D-97) |
| User ids guessed or enumerated | Only admins reach the routes; ids are UUIDs or the fixed seed ids, and access never depends on secrecy of an id |

## Sources checked (2026-12-04)
OWASP ASVS 5.0 (V2.3.3, V6.2.1, 6.2.4, 6.2.12, 6.4.1, 6.4.6; V7.4.1, 7.4.2, 7.4.3, 7.4.5; V8.2.1-8.2.3, 8.3.1, 8.3.2; V15.3.1, 15.3.3, 15.4.2; V16.2.1, 16.2.5, 16.3.2, 16.3.3); OWASP Cheat Sheets (Authorization, Mass Assignment, Authentication, Session Management, Logging, Input Validation); OWASP API Security Top 10 2023 (still the current edition; API1, API3, API4, API5); NIST SP 800-63B-4 (§3.1.1.1, §3.1.1.2, §4.5, §8.1.2.1); NestJS docs (validation and mapped types, circular dependency, modules, events, request lifecycle) and the installed `@nestjs/*` 12.6.3; class-validator 0.15.1 source; TypeORM 1.1.4 source (errors, SQLite and Postgres drivers, query runners, locking); PostgreSQL 18 docs (transaction isolation, explicit locking, application-level consistency); SQLite isolation docs.

Local experiments (scratch scripts, not in the repository), Node 26.13.1:
- A unique violation is a `QueryFailedError` with `code` `SQLITE_CONSTRAINT_UNIQUE` (better-sqlite3) or `23505` (Postgres 18).
- SQLite, one connection: two concurrent `dataSource.transaction()` calls both fail ("cannot start a transaction within a transaction", then "Transaction is not started yet"). The same finding made spec 2 drop its transaction from refresh rotation.
- SQLite: two concurrent single conditional `UPDATE`s → affected `[1, 0]`, one admin left.
- Postgres, READ COMMITTED: the same conditional `UPDATE` in two overlapping transactions → `[1, 1]`, zero admins left; fired as plain parallel statements, 40 of 50 rounds ended with zero admins. With `SELECT … FOR UPDATE` on the active admins first → `[1, 0]`.

### Where sources disagree with our decisions
1. **Common and breached passwords (D-17, D-32).** ASVS 6.2.4 (L1) asks for a check against at least the top 3,000 passwords, 6.2.12 (L2) against breached passwords. → Q4, D-96.
2. **Admin-set passwords.** ASVS 6.4.1 (L1) wants a system-generated initial secret that expires on first use; 6.4.6 (L3) says an admin should never set or know a user's password. The contract (C) has the admin set it, and no self-service change exists. NIST 800-63B-4 discourages changes without evidence of compromise and says nothing about first login. → Q4, D-96.
3. **Ending sessions on a role change.** The Session Management Cheat Sheet renews the session on any privilege change; ASVS 7.4.2 requires it only on disable and delete. → Q2, D-93.
4. **Concurrency of the last-admin rule (D-15, D-1).** ASVS 15.4.2 (L3) and 2.3.3 (L2) want check and action to be one atomic step. With the self-action rule, a single request can never remove the last admin, so the rule matters only under concurrency, where a single statement is not enough on Postgres and a transaction is not usable on SQLite. → Q3, D-95.
5. **Rate limits (D-80) and list caps (D-78).** API4 asks for tighter limits on sensitive operations and a cap on records per response. → D-98, D-99.
6. **What the log says (D-21).** The Logging Cheat Sheet asks for "what" happened and the affected object, and lists email addresses as personal data needing special handling. → Q5, D-97.
7. **Administrators ending a user's sessions (ASVS 7.4.5, L2).** Only possible through disabling. Out of scope; listed as a limitation.
8. **Mapped types.** NestJS documents `PartialType` from `@nestjs/mapped-types`, which is not installed; its added `@IsOptional` would also defeat the "at least one field" rule. → D-101.

### Checked and fine
- Guards run before interceptors and pipes (NestJS request lifecycle), so a non-admin is refused before the body or the id is validated or looked up. Only middleware runs earlier: the JSON parser (malformed body → 400, over 10 kB → 413) and the origin check (cross-site → 403). They answer the same for every caller and reveal nothing about users.
- Deny by default with one global check and explicit allow-listed DTOs (Authorization and Mass Assignment Cheat Sheets, ASVS 8.2.1, 15.3.3, API3, API5).
- Disable and delete must end sessions (ASVS 7.4.2, L1; NIST §4.5): delete already does through `ON DELETE CASCADE` on `refresh_tokens.userId` and the guard's user lookup.

## Decisions made
| Question | Answer | Recorded as |
|---|---|---|
| Q1. How `users` ends sessions without a dependency cycle | Sessions move into their own `SessionsModule` (`RefreshToken` entity, `RefreshTokenService`, session constants), imported by `AuthModule` and `UsersModule`; a boundary test keeps the entity inside it. `forwardRef`, an event and an orchestrating module are rejected. Password hashing moves to `common/` | D-91, D-92 |
| Q2. Which changes end sessions | Disabling revokes every session of the user, so re-enabling never brings old sessions back; deleting removes them through the cascade; a role change does not revoke (permissions are read per request, D-82) | D-93 |
| Q3. The last active admin | An "active admin" is an active user whose role currently grants `users:manage`. Enforced by one conditional `UPDATE` or `DELETE` whose `affected` count decides 409, run under an in-process lock; holds on both databases with one instance; several instances on Postgres need a database lock (README) | D-94, D-95 |
| Q4. Admin-set passwords | 15-128 characters like every password; no blocklist, no forced change; ASVS 6.2.4, 6.2.12, 6.4.1 and 6.4.6 documented as deviations | D-96 |
| Q5. What the log records | `user.create`, `user.update`, `user.delete` with actor, target id, IP, result and a typed `changes` (`role`, `status`, new values only); no email, password or hash; refused self-actions and refused last-admin changes logged as `denied`; duplicate emails, validation errors and reads not logged | D-97 |

## Recommendations folded into the shape (no separate question)
Each is its own D-n entry.
- **D-98 Rate limit.** `UserThrottlerGuard` on the users controller, sharing the 120-a-minute budget with events. A create runs argon2id with 64 MiB of memory, so the route needs a limit; a second budget would need a second named throttler for no clear gain.
- **D-99 The list.** `GET /api/users` returns a plain array of every user, ordered by `email` then `id`, without paging or a cap. A silent cap would hide users from the one person who must manage them; the table grows only through admin action.
- **D-100 Duplicate email.** Decided by the unique constraint, not a lookup first: its violation (`23505` or `SQLITE_CONSTRAINT_UNIQUE`) → 409 `{ "error": "Email already exists" }`. One helper in `database/`, the only module that knows driver details (D-1).
- **D-101 DTOs written by hand.** `CreateUserDto` (`email`, `password`, `role`) and `UpdateUserDto` (`role?`, `status?`), no `@nestjs/mapped-types`. "At least one field" with `@ValidateIf` and `@IsDefined` on one field.
- **Not separate decisions (follow existing ones):**
  - ids from `crypto.randomUUID()` (D-20); email trimmed by validation (`@IsEmail` rejects spaces) and lowercased (D-4);
  - `:id` is 1-64 characters like the column, else 400 (as D-86 for events);
  - order of checks for an admin: body and `:id` validation (400) → target exists (404 `User not found`) → self-action (400) → last-admin rule (409);
  - messages: `You cannot change your own role or status`, `You cannot delete your own account`, `At least one active admin must remain`, `Email already exists`, `User not found`;
  - PATCH without a change (same values) succeeds and is logged with empty `changes`; re-enabling a user needs no revocation.

## New dependencies
None. `allowScripts` (D-43) does not change.

## Documentation gaps found while shaping
1. D-15 does not define "active admin" when permissions are data (D-6). Resolved by D-94.
2. D-15 and `api-spec.md` do not mention concurrency, although with the self-action rule the 409 is reachable only through concurrent requests (or a non-admin role holding `users:manage`). Resolved by D-95.
3. Nothing says that a multi-statement transaction cannot be used in a request on SQLite (one shared connection). Spec 2 found it and recorded it only as a deviation in its report. Resolved by D-95 and `backend.md`.
4. `api-spec.md` does not say whether a role change revokes sessions, how the user list is ordered, or the messages for the self-action 400 and the 409s. Resolved by D-93, D-99 and the messages above; `api-spec.md` is updated in the spec.
5. D-73 does not say whether test files count toward its ten files. Spec 3 did not count them; this spec follows that, and `users/` stays at ten source files.
6. D-21 names "every user-management action" but no event names or fields beyond the fixed ones. Resolved by D-97.
7. `/qa-feature` (D-89) is not on `main` yet, so the QA step of this spec depends on that branch being merged first.
