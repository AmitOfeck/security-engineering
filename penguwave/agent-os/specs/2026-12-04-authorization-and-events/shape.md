# Shape: Spec 3 — Authorization and events API

Status: approved by the user on 2026-12-04. Q1-Q5 answered with the recommended option; recorded as D-77 to D-81. The folded recommendations are D-82 to D-88.

## Summary
Signed-in users read security events through `GET /api/events` (filters: severity, search, tag; optional paging) and `GET /api/events/:id`. Holders of `events:read:all` see every event; holders of `events:read:own` see only events they own; another user's event looks exactly like a missing one (404). Every non-public route declares the permission it needs, and one global guard checks it on every request with permissions read from the database, so a role change takes effect on the next request. Before any of this, user data moves into a `UsersModule` that `auth` reads through `UsersService` (D-72), and `auth/` is split into subfolders by kind (D-73).

## Requirements covered
A-4.1, C-4.3, C-4.4, A-5.1, A-5.2 (read side and function-level checks; user management actions are spec 4). Also C-3.3 (400, 403, 404, 429 in the uniform error shape), B-8.3.
Decisions served: D-5, D-6, D-8, D-11, D-13, D-21, D-28, D-29, D-1 and D-45 (portability), D-72 to D-76; constraints from D-23, D-43, D-51, D-59.
Threat-model rows: Access beyond your role; Injection and overload; No real login (data only through the API); the export line (export covers only events the user may see).

## Out of scope (later specs)
- User management endpoints, safety rules, token revocation on disable or delete (spec 4). Spec 3 gives spec 4 `UsersService` and `@RequirePermissions('users:manage')`.
- Any frontend change: calling these endpoints, filters in the URL, nav links by permission (spec 5b).
- README sections on authorization (spec 6); this spec's report lists what they need.
- Returning the owner id to admins (D-13), new permissions, a viewer/analyst difference (D-8).

## Builds on specs 1 and 2 (changed, not rebuilt)
| Area | Change |
|---|---|
| `src/auth/` | Files move into `controllers/`, `services/`, `guards/`, `decorators/`, `dto/`, `entities/` (D-73), in a moves-only commit |
| `AuthModule`, `AuthGuard`, `AuthService` | Read users through `UsersService`; no longer register the `User` entity (D-72); the request carries a plain user with permissions, not the entity (D-83) |
| `auth/refresh-token.entity.ts` | TypeORM relation to `User` removed; the foreign key and cascade stay in the migration (D-81) |
| `AuthModule` providers | Second `APP_GUARD`, `PermissionsGuard`, after `AuthGuard` (D-77) |
| `SecurityLogService` | Event names `events.not_found`, `api.rate_limited`; `access.denied` used for the first time (D-79, D-80) |
| `test/guard.e2e-spec.ts` (AC-42) | Extended: every route and what it requires |
| Import paths | `health`, `seed`, `database` and tests follow the moved files |

New: `src/users/users.module.ts`, `users.service.ts`; `src/events/` module, controller, service, scope function, DTOs; permission decorators and guard; e2e and unit tests.

## Attacker-controlled input
Every query parameter of `GET /api/events` (names, values, repetitions, encodings), the `:id` path segment, the access token (already verified by spec 2's guard), request volume. Stored event text is attacker-influenced too (D-18) but is only returned, never interpreted.

## Threats and planned mitigations
| Threat | Mitigation |
|---|---|
| Reading another user's event by id (BOLA, API1) | Lookup goes through the scope function inside the SQL query; a foreign id gives the same 404 body as a missing id |
| Inferring other users' events through search, tag, severity, paging or `total` | List, count and tag loading all start from the same scoped query; tags are loaded only for ids already in scope |
| A route added later without a permission check (BFLA, API5) | Every non-public route must declare `@RequirePermissions(...)` or `@Authenticated()`; undeclared → 403; a test lists every route's requirement |
| Stale permissions after a role or permission change | Permissions read from `role_permissions` on every request; nothing cached, nothing in the token |
| Unknown permission strings in the database granting access | Only values from the fixed `PERMISSIONS` list count |
| SQL injection through search | Bound parameters only; no string-built SQL |
| `%`, `_`, `\` in search widening the match | Escaped, with an explicit `ESCAPE '\'` on both databases |
| Parameter pollution and type confusion (`?page=1&page=2`, `?page=`, `?page=1e2`) | Every parameter must be one non-empty string; numbers matched by a strict pattern before conversion |
| Mass extraction and expensive queries (API4) | Page size ≤ 100, search ≤ 200 characters, plain array capped at 100, per-user rate limit on events routes |
| Owner id or password hash leaking in a response | Explicit mapping; the request no longer carries the user entity |
| Guessable event ids (`evt-001`, ...) | Not relied on: access is decided by the scope, not by the id |

## Sources checked (2026-12-04)
OWASP Cheat Sheets (Authorization, Insecure Direct Object Reference Prevention, Input Validation, SQL Injection Prevention, Logging); OWASP ASVS 5.0.0 (V8; V2.1.3, 2.2.1, 2.2.2, 2.3.2, 2.4.1; V15.1.3, 15.2.2, 15.3.1, 15.3.7; V16.2.1, 16.3.2, 16.3.3, 16.5.3); OWASP API Security Top 10 2023 (API1, API3, API4, API5; still the current edition); NestJS docs (authorization, guards, execution context and `Reflector`, custom decorators, validation) and the installed `@nestjs/*` 12.6.3 source; TypeORM 1.1.4 docs and source; SQLite `lang_expr` and `lang_corefunc`; PostgreSQL pattern matching docs; Express 5.3.0 docs and source. Local experiments: Express query parsing and SQLite `LIKE ... ESCAPE` on Node 26.13.1.

### Where sources disagree with our decisions
1. **Logging authorization failures (D-21 names "permission denials" only).** ASVS 16.3.2 (L2) requires failed authorization attempts to be logged, including a hidden cross-user 404. → Q3, D-79.
2. **Rate limits only on auth (D-63).** API4 and ASVS 2.4.1 (L2) ask for a per-user limit on read APIs, naming data exfiltration. → Q4, D-80.
3. **Plain array without a cap (D-11).** API4: cap the records per response on the server. → Q2, D-78.
4. **Search portability (D-1).** `LOWER(col) LIKE LOWER(:term)` is identical only for ASCII (SQLite's `lower()` and `LIKE` fold ASCII only), and only with an explicit `ESCAPE` (SQLite has no default escape character; Postgres defaults to backslash). No OWASP source covers LIKE wildcards. → D-85.
5. **Parameter pollution.** ASVS 15.3.7 (L2). Express 5's default `simple` parser turns a repeated parameter into an array, and `@Type(() => Number)` turns `''` into `0`, which passes `@IsInt`. → D-86.
6. **Logging validation failures.** ASVS 16.3.3 (L2) asks for it; we do not log 400s, as in spec 2 (the Logging Cheat Sheet's "alarm fog"). Part of D-79.
7. **The NestJS authorization page now points to `@nestjs/authorization`** (0.1.4, first released 2026-09-29, 0.x, requires `@nestjs/authentication`, which D-65 rejected). → D-88.
8. **Changes apply immediately (ASVS 8.3.2, L3).** Met only while nothing is cached. → D-82 says so.

### Checked and fine
- Scoped lookup in the query (IDOR Cheat Sheet, ASVS 8.2.2, API1), explicit response mapping (ASVS 15.3.1, API3), deny by default with a central check (Authorization Cheat Sheet, ASVS 8.2.1, API5). The IDOR Cheat Sheet allows the same 404 for "missing" and "not yours" when existence is sensitive.
- `forbidNonWhitelisted` applies to query DTOs: unknown keys, including Express's literal `a[b]` keys, get 400. NestJS does not change Express's query parser.
- The mock data has no non-ASCII letters (only `—` and `→`) and does contain `%` (evt-040, evt-047), `_` (evt-004, evt-009, evt-011, evt-023) and `\` (evt-011, evt-025): real fixtures for the escaping tests.

## Decisions made
| Question | Answer | Recorded as |
|---|---|---|
| Q1. How a route declares what it needs | `@RequirePermissions(...)` (any of) or `@Authenticated()`; global `PermissionsGuard` after `AuthGuard`; undeclared non-public route → 403; a test lists every route's requirement | D-77 |
| Q2. Plain array without paging | Kept, capped at the 100 newest; documented | D-78 |
| Q3. Logging authorization failures | 403 → `access.denied` with the route template as `targetId`; every 404 on `GET /api/events/:id` → `events.not_found` with the requested id, without telling missing from foreign; 400 not logged | D-79 |
| Q4. Rate limit for events | Per user, 120 requests per minute, events routes only, existing throttler; 429 as in auth; logged | D-80 |
| Q5. Automated checks for D-72 and D-74 | Two unit tests (no `index.ts` under `src/`; no value import of user entities outside `users/`, `seed/`, `database/`); the `RefreshToken` → `User` relation is removed from the entity, the foreign key stays in the migration | D-81 |

## Recommendations folded into the shape (no separate question)
Each is its own D-n entry.
- **D-82 Permissions on every request.** One primary-key lookup in `role_permissions` per request, through `UsersService.permissionsOf(role)`; no cache; unknown strings ignored.
- **D-83 A plain user on the request.** `AuthGuard` attaches `{ id, email, role, status, permissions }`, never the entity; `@CurrentUser()` returns it. `/me` is unchanged.
- **D-84 Scope function shape.** A pure `eventScope(user)` returns `{ kind: 'all' }`, `{ kind: 'own', userId }` or `{ kind: 'none' }`. `EventsService` has one private method that starts every read (list, count, by id) from the scoped query; tags are loaded only for ids from it. `none` gives an empty list or 404 (defense in depth behind the guard).
- **D-85 Search.** `LOWER(col) LIKE LOWER(:term) ESCAPE '\'` over title, description and asset hostname (OR), with `\`, `%` and `_` in the input escaped; 1-200 characters; no trimming. Case-insensitive for ASCII on both databases; non-ASCII letters match case-insensitively on Postgres only (documented limit). Not TypeORM's `ILike`, which emits `UPPER() LIKE UPPER()` without `ESCAPE` on SQLite. Amends D-1's search line.
- **D-86 Query parameter rules.** Closed list; every value one non-empty string (arrays and empty values → 400); `severity` exactly `HIGH|MEDIUM|LOW`; `tag` `^[a-z0-9-]{1,50}$` (the seed's rule); `page` integer 1-10000 and `pageSize` integer 1-100, matched by `^[1-9][0-9]*$` before conversion; paging mode when either is present, defaults `page=1`, `pageSize=20`; a page past the end → 200 with `items: []` and the real `total`. `:id` 1-64 characters, else 400. Amends D-11.
- **D-87 Order of results and tags.** Newest first, then `id` ascending, so pages never overlap or skip; each event's `tags` sorted alphabetically (the table does not keep the file's order).
- **D-88 Our own permission guard, not `@nestjs/authorization`.**

## New dependencies
None. The rate limit reuses `@nestjs/throttler` (D-63); `allowScripts` (D-43) does not change.

## Documentation gaps found while shaping
1. D-72 does not say what to do with a TypeORM relation between entities of two modules (`RefreshToken` → `User`). Resolved by D-81.
2. D-11 and `api-spec.md` do not define: only one of `page`/`pageSize`, defaults, a page past the end, empty or repeated values, an upper bound for `page`, a tie-break in sorting. Resolved by D-86, D-87.
3. `api-spec.md` defines the 403 body only for the user endpoints. The events section gets it in the spec.
4. D-21 says "permission denials" are logged but gives no event name or fields; `access.denied` exists in code and is unused. Resolved by D-79.
5. D-6 does not say where a request's permissions come from; D-3 only implies it. Resolved by D-82.
6. D-1 does not mention escaping `%` and `_` or the ASCII-only case folding of SQLite. Resolved by D-85.
7. The order of `tags` in a response is undefined. Resolved by D-87.
8. Validation of the `:id` path parameter is undefined. Resolved by D-86.
9. The roadmap row for spec 3 omits D-8 and D-21, which apply.
10. The session prompt treats automated checks for D-72 and D-74 as open, while D-76 already says "checks rule 2 automatically where it is cheap to do so". Resolved by D-81.
