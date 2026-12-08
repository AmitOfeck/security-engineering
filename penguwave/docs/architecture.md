# Architecture

How PenguWave is built, from the browser down to the database. Read it top to bottom: each section zooms in one level, the way you would explain the system on a whiteboard.

- **Why** each choice was made lives in [`decisions.md`](../agent-os/product/decisions.md). The D-n numbers below point there.
- **What we defend against** lives in [`threat-model.md`](threat-model.md).
- **How to run it** lives in the [README](../README.md).

---

## The whiteboard

Two drawings. If you get one marker in an interview, draw these two and talk through them.

### Drawing 1: the components

The frontend, then the backend in three parts: the pipeline every request passes, the feature modules (one job each), and the shared pieces.

```text
FRONTEND  (React + Vite, runs in the browser)  - shows things, decides nothing -
+----------------------------------------------------------------------------------------------------+
| +--------------------+   +--------------------+   +--------------------+   +--------------------+  |
| | Pages              |-->| Hooks + cache      |-->| API client         |-->| Session            |  |
| |--------------------|   |--------------------|   |--------------------|   |--------------------|  |
| | Login, Events,     |   | TanStack Query:    |   | request(): the     |   | token in a JS var  |  |
| | Event detail,      |   | loading, errors,   |   | only fetch, adds   |   | refresh on reload  |  |
| | Users (admin)      |   | cache in memory    |   | Bearer, 401->retry |   | guards = UI only   |  |
| +--------------------+   +--------------------+   +--------------------+   +--------------------+  |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
                    |
                    |  /api/*  same origin  (Vite proxy in dev, reverse proxy in prod)
                    |  access token in header, refresh token in HttpOnly cookie
                    v
BACKEND  (NestJS, port 3001)  - every security decision is made here -
+----------------------------------------------------------------------------------------------------+
| 1) PIPELINE - runs on EVERY request, in this order                                                 |
| +----------------+  +----------------+  +----------------+  +----------------+  +----------------+ |
| | Middleware     |->| AuthGuard      |->| Permissions    |->| Validation     |->| Controller     | |
| |----------------|  |----------------|  |----------------|  |----------------|  |----------------| |
| | headers, CSRF, |  | WHO are you?   |  | MAY you?       |  | is INPUT ok?   |  | HTTP only,     | |
| | body <= 10kb   |  | JWT only,      |  | route needs a  |  | DTO class,     |  | calls the      | |
| +----------------+  | no database    |  | permission;    |  | unknown field  |  | module service | |
|                     | else 401       |  | admin: DB      |  | else 400       |  +----------------+ |
|                     +----------------+  | else 401/403   |  +----------------+                     |
|                                         +----------------+                                         |
|                                                                                                    |
| 2) FEATURE MODULES - one job each, each owns its tables                                            |
| +--------------------+   +--------------------+   +--------------------+   +--------------------+  |
| | AuthModule         |   | SessionsModule     |   | UsersModule        |   | EventsModule       |  |
| |--------------------|   |--------------------|   |--------------------|   |--------------------|  |
| | login / refresh /  |   | refresh tokens:    |   | admin: add, edit,  |   | list + get events  |  |
| | logout / me        |   | rotate on refresh, |   | delete users;      |   | filters, paging,   |  |
| | rate limits        |   | reuse = theft      |   | last-admin rule    |   | SCOPE IN THE SQL   |  |
| |                    |   |                    |   |                    |   |                    |  |
| | tables: none       |   | refresh_tokens     |   | users,             |   | events,            |  |
| +--------------------+   +--------------------+   | role_permissions   |   | event_tags         |  |
|                                                   +--------------------+   +--------------------+  |
|                                                                                                    |
| 3) SHARED - used by everyone                                                                       |
| +--------------------+   +--------------------+   +--------------------+   +--------------------+  |
| | ExceptionFilter    |   | SecurityLog        |   | Config             |   | Database + Seed    |  |
| |--------------------|   |--------------------|   |--------------------|   |--------------------|  |
| | any error ->       |   | JSON audit lines   |   | env checked at     |   | migrations, then   |  |
| | { error: ... }     |   | no secrets         |   | start, or stop     |   | insert-only seed   |  |
| +--------------------+   +--------------------+   +--------------------+   +--------------------+  |
+----------------------------------------------------------------------------------------------------+
                                              |
                                              |  TypeORM, bound parameters only
                                              v
                              +--------------------------------------+
                              | DATABASE  SQLite | Postgres          |
                              |--------------------------------------|
                              | users, role_permissions, events,     |
                              | event_tags, refresh_tokens           |
                              +--------------------------------------+
```

### Drawing 2: the data (ERD)

The five tables, their important fields, and how they link. `PK` = primary key, `FK` = foreign key, `UK` = unique.

```text
                                  +--------------------------------+    +----------------------------+
                                  | users                          |    | role_permissions           |
                                  |--------------------------------|    |----------------------------|
                                  | PK  id                         |    | PK  role                   |
                                  | UK  email      (normalized)    |    | PK  permission             |
                                  |     passwordHash (argon2id)    |    |                            |
                                  |     role       admin, analyst, |>--<| admin   -> users:manage,   |
                                  |                or viewer       |    |            events:read:all |
                                  |     status     active|disabled |    | analyst -> events:read:own |
                                  +--------------------------------+    +----------------------------+
                                        | 1         | 1
 FK, ON DELETE CASCADE:                 |           |                        users.role = role
 delete a user and                      |           | userId, NO FK:         (read at login/refresh,
 their sessions go too                  |           | events outlive users    no FK)
                +-----------------------+           |
                |                                   |
                | N                                 | N
+--------------------------------+    +------------------------------+      +------------------------+
| refresh_tokens                 |    | events                       |      | event_tags             |
|--------------------------------|    |------------------------------|      |------------------------|
| PK  id                         |    | PK  id                       |      | PK FK eventId          |
| FK  userId                     |    |     userId     the owner     |1----N| PK    tag  (indexed)   |
|     familyId   = one session   |    |     timestamp  (indexed)     |      +------------------------+
| UK  tokenHash  (SHA-256 only)  |    |     severity                 |
|     expiresAt  (1h idle)       |    |     title, description       |      FK, ON DELETE CASCADE
|     sessionExpiresAt (8h)      |    |     assetHostname, assetIp   |      one row per tag, so
|     revokedAt  null = usable   |    |     sourceIp                 |      ?tag= is a SQL filter
+--------------------------------+    +------------------------------+
```

---

## 1. The big picture

PenguWave is a security operations portal. Analysts read security events. Admins also manage users. Drawing 1 above shows the whole picture.

Three parts:

1. **Frontend** (`frontend/`): React + Vite. Shows pages and calls the API. It holds no secrets and makes no security decisions. Hiding a button is only for display.
2. **Backend** (`backend/`): NestJS. Every security decision happens here: who you are, what you may do, which rows you may see.
3. **Database**: SQLite for local runs, Postgres for production. Only the backend talks to it.

One more folder, `shared/types/`, holds the TypeScript types both sides use (`Me`, `SecurityEvent`, `Permission`, ...). If the API's shape changes, both apps stop compiling until they agree.

**Same origin.** The browser only ever calls `/api/...` on the address it loaded the app from. In development, Vite forwards `/api` to `localhost:3001` (`frontend/vite.config.ts`). In production, a reverse proxy does the same job. So there is no CORS to configure, and the refresh cookie stays first-party (D-10).

---

## 2. The frontend, in one minute

The frontend is layered. Each layer only talks to the one below it.

| Layer | Where | Job |
|---|---|---|
| Pages | `src/pages/<Page>/` | Screens: Login, Events, Event detail, Users |
| Hooks | `src/pages/<Page>/hooks/` | Data for a page, through TanStack Query (cache, loading, errors) |
| API functions | `src/pages/<Page>/api/` | One function per endpoint, e.g. `listEvents(filters, page)` |
| HTTP client | `src/lib/api/client.ts` | `request()`, the **only** function that calls `fetch` |
| Session | `src/lib/auth/` | Login, logout, refresh, the current user |

What to know about the session:

- **The access token lives in a JavaScript variable only** (`lib/auth/token.ts`). Never in `localStorage`, a cookie or the URL. A script injected into the page cannot find it in storage (D-3).
- **A reload loses the token on purpose.** `main.tsx` calls `startSession()` before the first render. It asks `/api/auth/refresh`, and the browser sends the refresh cookie on its own.
- **A 401 triggers one refresh, then one retry** (`client.ts`). All parallel requests share that one refresh. Tabs take turns through a Web Lock (`session.ts`). Why so careful? The server treats a refresh token used twice as stolen and ends the session (D-62).
- **Routes are guarded for display only.** `RequireAuth` and `RequirePermission` (`App.tsx`) hide pages. The server still checks every request.

---

## 3. The backend: the modules

NestJS groups code into **modules**. A module owns its tables and exposes only a service to others. Drawing 1 at the top shows them. In a table:

| Module | Owns table(s) | Exposes | Main files |
|---|---|---|---|
| `AuthModule` | none | the global `AuthGuard` and `PermissionsGuard`; `/api/auth/*` | `auth/` |
| `SessionsModule` | `refresh_tokens` | `RefreshTokenService` | `sessions/` |
| `UsersModule` | `users`, `role_permissions` | `UsersService`; `/api/users/*` | `users/` |
| `EventsModule` | `events`, `event_tags` | `/api/events/*` | `events/` |
| `SeedModule` | none (writes once at startup) | nothing | `seed/` |
| `DatabaseModule` | none | the database connection | `database/` |
| `SecurityLogModule` | none (writes to stdout) | `SecurityLogService` | `common/security-log.service.ts` |

Two rules keep this map honest:

- **One owner per table** (D-72, D-76). Only `UsersService` reads the `users` table. Auth asks `UsersService`; it never queries users itself.
- **No cycles.** `SessionsModule` depends on nothing, so both Auth (login) and Users (disable a user, end their sessions) can use it.

Inside each module, the classic three layers:

| Layer | Job | Example |
|---|---|---|
| **Controller** | HTTP only: route, parameters, status code. No logic. | `events.controller.ts` |
| **Service** | Business rules. | `events.service.ts`, `users.service.ts` |
| **Repository** | SQL, through TypeORM. Only services use it. | `Repository<SecurityEvent>` |

---

## 4. Life of a request

The most useful drill-down: follow one request from the browser to the database and back.

**The request:** an analyst opens the events page.

```
GET /api/events?severity=high&page=1&pageSize=20
Authorization: Bearer <access token>
```

Step by step. Each step can stop the request; the right column says how.

| # | Step | Where | What it does | If it fails |
|---|---|---|---|---|
| 1 | **Middleware** | `app.setup.ts` | `helmet` adds security headers. `Cache-Control: no-store`. CSRF check (Fetch Metadata). JSON body parser: 10 kB limit, rejects a `__proto__` key. | 403 / 400 / 413 |
| 2 | **Authentication guard** (global) | `auth/guards/auth.guard.ts` | Skips `@Public()` routes. Reads `Bearer <token>`. Verifies the JWT: signature, HS256 only, type `at+jwt`, issuer, audience, expiry. **No database:** builds a plain `user` object from the token's claims (id, email, role, permissions) and puts it on the request (D-150). | 401 `Authentication required` (same message for every reason) |
| 3 | **Permissions guard** (global) | `auth/guards/permissions.guard.ts` | Reads the route's marker. `@RequirePermissions('events:read:all', 'events:read:own')` passes if the caller has one of them. A route with **no** marker is refused (deny by default, D-77). **Admin routes** (`users:manage`) are checked against the database instead of the token: user active, session alive, permission in `role_permissions` now (D-150). | 401 if the user or session is gone; 403 `Forbidden`, logged as `access.denied` |
| 4 | **Rate limit guard** (per controller) | `common/user-throttler.guard.ts` | 120 requests a minute per user id (D-80). Login uses its own guard (see §5). | 429 + `Retry-After` |
| 5 | **Validation pipe** (global) | `common/strict-validation.pipe.ts` | Turns the query string into a `ListEventsQuery` (`events/list-events.query.ts`). Unknown fields are **refused**, not dropped. `page` must be 1-10000, `pageSize` 1-100, `severity` from a fixed list. No NUL characters. | 400 with the reason |
| 6 | **Controller** | `events/events.controller.ts` | Gets `@CurrentUser()` and the validated query. Calls the service. Nothing else. | — |
| 7 | **Service** | `events/events.service.ts` | Starts from `scoped(user)`: the caller's visibility **inside the SQL**. Adds filters as bound parameters. Sorts newest first, `id` as tie-breaker. Counts, then reads one page. Loads tags only for the rows it got. | — |
| 8 | **Database** | SQLite or Postgres | Runs one parameterized query. | 500 (details go to the log only) |
| 9 | **Response mapping** | `events/event.response.ts` | Builds the JSON field by field. `userId` (the owner) is never sent (D-13). | — |
| 10 | **Exception filter** (global) | `common/all-exceptions.filter.ts` | Any error anywhere becomes `{ "error": "<message>" }`. A 500 never shows a stack trace or SQL. | — |

### What the middleware does

Middleware is the first code that runs on every request, before NestJS even knows which controller the request is for. It does not ask "who are you?". It only asks "is this request safe to process?". It is all set up in one file, `backend/src/app.setup.ts`, and the order matters.

Four things run on every request:

1. **`helmet()`: security headers.** Adds headers that tell the browser to be careful: `nosniff` (do not guess a file's type), no showing the page inside an iframe, and no `X-Powered-By` (do not reveal that this is Express). It runs first, so error responses get these headers too.
2. **`Cache-Control: no-store`.** Responses hold sensitive data, so the browser and any proxy on the way must not keep a copy. Otherwise a second person on the same computer could see the first person's events from the cache.
3. **CSRF protection.** CSRF (cross-site request forgery) is when another website makes your browser send a request to our server, with your cookie attached. `enableCsrfProtection()` reads the `Sec-Fetch-Site` and `Origin` headers and refuses a state-changing request that came from another site, with 403. The refresh cookie is already `SameSite=Strict`, so this is a second, independent check (D-67).
4. **The JSON body parser.** Turns the request body into JSON, with two limits:
   - **At most 10 kB.** The biggest real request is under 1 kB, so a huge body is an attempt to overload the server. It gets 413 (D-27).
   - **A `__proto__` key is refused.** This blocks prototype pollution, a trick that changes the shape of every object in the app. It has to be stopped while parsing, because the validation pipe never sees that key.

Two more settings are applied once at startup, not per request:

- **The `/api` prefix** for every route.
- **`trust proxy`.** Says which proxy may tell us the client's real IP address (through `X-Forwarded-For`). Only a configured proxy is trusted, never everyone, because the IP feeds the rate limits and the security log (D-69).

### The same request, told end to end

The table above is the reference. This is how you would tell it out loud. The story: an analyst opens the events page and filters by `severity=high`.

**In the browser**

1. The page `EventsPage` calls the hook `useEvents`.
2. TanStack Query checks its in-memory cache. If the answer is not there, it calls `listEvents()`.
3. `listEvents()` builds the URL `/api/events?severity=high&page=1&pageSize=20`.
4. `request()`, the only function in the frontend that calls `fetch`, adds `Authorization: Bearer <JWT>`. The JWT lives in a JavaScript variable only.
5. The request leaves the browser. In development, Vite forwards it to port 3001.

**On the server: the pipeline, the same for every request**

6. **Middleware:** security headers, `no-store`, the CSRF check. A `GET` has no body to parse.
7. **`AuthGuard`, "who are you?":**
   - Checks the JWT's signature, algorithm, type and expiry. This is math with the secret key, with no database.
   - Takes the caller from the token: id (`sub`), email, role and permissions (`perms`). The server wrote them there at login or refresh, and the signature proves nobody changed them.
   - Puts a plain `user` object on the request.
   - Any failure gives 401 with the same message, so the caller cannot tell which check failed.
8. **`PermissionsGuard`, "may you?":** the events controller is marked `@RequirePermissions('events:read:all', 'events:read:own')`. The analyst's token says `events:read:own`, so they pass. Otherwise: 403, and the attempt is logged.
   - On **admin routes** (`/api/users`, which need `users:manage`), this guard does not trust the token. It asks the database three questions: does the user still exist and is `active`? Is the session (`sid`) still alive? Does the role have `users:manage` right now? So a disabled, demoted or logged-out admin is refused at once (D-150).
9. **Rate limit:** at most 120 requests a minute per user. Above that: 429.
10. **`ValidationPipe`, "is the input valid?":** the query becomes a `ListEventsQuery` object. `severity` must come from a fixed list, `page` must be a number from 1 to 10000. An unknown parameter, such as `?admin=true`, gets 400.

**In the module**

11. **`EventsController`** only takes the user and the query and passes them to the service. It has no logic.
12. **`EventsService`:**
    - `eventScope(user)` returns `own`, so the query starts with `WHERE userId = 'usr-002'`.
    - It adds `AND severity = :severity` as a bound parameter, never by joining strings, so there is no SQL injection.
    - It sorts newest first, counts the matches, and reads one page.
    - It loads tags only for the events that came back.
13. **The database** runs the query. It physically cannot return another analyst's event.

**On the way back**

14. **Response mapping:** each event is built field by field, and `userId` is never sent. A new column can never leak by accident.
15. The response `200 { items, total, page, pageSize }` goes back with the security headers.
16. **If anything failed at any step,** `AllExceptionsFilter` catches it and returns `{ "error": "..." }`. A server error (500) sends no details; they go to the log only.

**In the browser again**

17. `request()` checks the status. On 401 (the JWT expired after 15 minutes), it calls `/api/auth/refresh` with the cookie, gets a new JWT, and sends the original request once more.
18. TanStack Query keeps the answer in its in-memory cache, and the table shows the events.

**The one-line summary:** each layer asks one question. Middleware: is the request technically safe? `AuthGuard`: who are you? `PermissionsGuard`: may you? `ValidationPipe`: is the input valid? The service: what exactly may you see? That last answer is written into the SQL itself, so there is no place to forget it.

### The key idea: the scope lives in the SQL

`events/event-scope.ts` is a small pure function. It turns the caller's permissions into one of three answers:

| Permission | Scope | SQL condition |
|---|---|---|
| `events:read:all` (admin) | `all` | none |
| `events:read:own` (analyst, viewer) | `own` | `WHERE e.userId = :ownerId` |
| neither | `none` | `WHERE 1 = 0` |

Every read starts from that query: the list, the total count and the lookup by id. So the database never returns a row the caller may not see. There is nothing to "forget to filter" afterwards.

Opening someone else's event: `GET /api/events/evt-999` runs `scoped(user) AND e.id = :id`, finds nothing, and returns **404**, exactly like an id that does not exist. An attacker cannot learn which ids exist (D-5). The attempt is logged as `events.not_found`.

---

## 5. Login and sessions

Two tokens, two jobs (D-3):

| | Access token | Refresh token |
|---|---|---|
| What | A signed JWT: `{ sub, sid, email, role, perms }` | 32 random bytes |
| Lives in | Browser memory (JS variable) | `__Secure-refresh_token` cookie: `HttpOnly`, `Secure`, `SameSite=Strict`, path `/api/auth` |
| Lifetime | 15 minutes | 1 hour idle, 8 hours total |
| Sent to | Every API call, as `Authorization: Bearer` | Only `/api/auth/refresh` and `/api/auth/logout` (the browser sends it) |
| Stored on the server | No | Only its SHA-256 hash, in `refresh_tokens` |

The JWT holds the caller's role and permissions, read from the database at login and refresh. So an ordinary request needs **no database** to know who you are and what you may do. The price: a change (logout, disabling, a new role) reaches ordinary routes only when the access token expires, at most 15 minutes. Admin routes check the database every time, so there it applies at once (D-150).

**What is `familyId`?** It is the session id. Every login starts a new family (a new UUID). Every refresh adds a row to the same family, and the JWT carries it as `sid`. Logout or theft detection revokes the whole family: refresh stops at once, and admin routes check it on every request.

```text
 BROWSER                             API                           DB
    |                                 |                             |
    | POST /api/auth/login            |                             |
    | {email, password} ----------->  | email: trim+NFKC+lowercase  |
    |                                 | find user ------------------->
    |                                 | argon2id verify             |
    |                                 | (dummy hash if no user)     |
    |                                 | new session = family F1 ----->
    |                                 | store SHA-256 of refresh    |
    |<-- access JWT (15 min)          |                             |
    |<-- Set-Cookie: refresh          |                             |
    |    HttpOnly Secure Strict       |                             |
    |                                 |                             |
    | GET /api/events + Bearer -->    | 401: token expired          |
    | POST /api/auth/refresh ----->   | revoke old WHERE revokedAt  |
    | (browser sends the cookie)      | IS NULL --------------------->
    |                                 | insert new hash, same F1 ---->
    |<-- new JWT + new cookie         |                             |
    |                                 |                             |
    | OLD cookie sent again? ----->   | REUSE = THEFT               |
    |                                 | revoke all of F1 ------------>
    |<-- 401, everyone logged out     | log auth.refresh_reuse      |
```

**Login** (`auth/services/auth.service.ts`):

1. The email is normalized: trim, NFKC, lowercase (`common/email.ts`, D-139).
2. The password is **always** checked with argon2id. If the email is unknown, it is checked against a dummy hash. So a wrong email and a wrong password take the same time and give the same `401 Invalid email or password` (D-15).
3. Rate limits run before all this (`auth/guards/auth-throttler.guard.ts`, D-63): 20/min per IP on every auth route, 5 per 15 min per IP+email, 100/hour per email.

**Refresh = rotation.** Every refresh revokes the old token and issues a new one in the same **family** (one family = one login = one session). The revoke is one conditional `UPDATE ... WHERE revokedAt IS NULL`. If two requests race with the same token, only one can win. The loser counts as **reuse**.

**Reuse means theft.** If a revoked token comes back, someone copied it. The server revokes the whole family and logs `auth.refresh_reuse` (D-3). The attacker can no longer refresh. Their current access token still works on ordinary routes until it expires (at most 15 minutes), but not on admin routes, which check the family on every request (D-64, D-150).

**Logout** revokes the family. **Disabling a user** revokes all their families (D-93).

---

## 6. How the data is stored

Drawing 2 at the top shows the tables and how they link.

### Why it looks like this

| Choice | Why |
|---|---|
| **Roles map to permissions in a table** (`role_permissions`), and code checks permissions, never role names | Changing what a role may do is a data change, not a code change (D-6). Seeded from `users/permissions.ts`. |
| **Tags in their own table**, one row per tag | So `?tag=ransomware` is an indexed SQL filter, and paging stays correct (D-29). |
| **No foreign key from `events.userId` to `users`** | Events are evidence. Deleting an analyst must not delete their events; admins still see them (D-20). |
| **Refresh tokens: FK with `ON DELETE CASCADE`** | Deleting a user ends their sessions automatically. |
| **Revoked refresh tokens are kept** until the session's absolute end | Reuse detection needs them. Old sessions are deleted on the next login (D-71). |
| **Only the hash of a refresh token is stored** | A database leak gives no usable tokens. |
| **Timestamps are ISO-8601 strings, ids are strings** | Portable between SQLite and Postgres. ISO strings sort in time order (D-1, D-28). |
| **Uniqueness is enforced by the database** (`users.email UNIQUE`) | Two racing "create user" calls give one user and one 409, never a 500 (`database/unique-violation.ts`, D-100). |

### How the schema and data get there

On every start, in this order:

1. **Configuration is validated** (`config/environment.ts`). A missing or weak value (for example a `JWT_SECRET` under 32 bytes) stops the app.
2. **Migrations run** (`database/migrations/`). The schema comes only from migrations; TypeORM's `synchronize` is never used (D-31).
3. **The seed runs** (`seed/seed.service.ts`), in one transaction. It inserts missing role permissions and the 50 mock events, and creates the four seed users only if the `users` table is empty. It never changes existing rows (D-26, D-102).

### Switching databases

`database/database.module.ts` is the only file that knows which database is used. `DB_TYPE=sqlite` or `DB_TYPE=postgres` in `.env` picks it. All queries go through TypeORM with bound parameters, so the same code runs on both (D-1).

---

## 7. Things every request shares

| Concern | How | Where |
|---|---|---|
| **Errors** | One shape for every error: `{ "error": "..." }`. 5xx details go to the log only. | `common/all-exceptions.filter.ts` |
| **Security log** | One JSON line per security event (`auth.login`, `access.denied`, `user.update`, ...). A fixed list of fields: no passwords, tokens or bodies can be logged by mistake (D-21). | `common/security-log.service.ts` |
| **Configuration** | Validated once at startup; only known variables are read. | `config/environment.ts`, `backend/.env.example` |
| **Input** | Every body, query and path parameter has a DTO class. Unknown fields are refused (D-1). | `*.dto.ts`, `*.query.ts`, `*.param.ts` |
| **Output** | Every response is mapped field by field, so a new column can never leak. | `*.response.ts` |
| **Admin safety** | You cannot change or delete yourself. The last active admin cannot be removed, checked inside the same SQL statement as the change (D-94, D-95). | `users/users.service.ts` |

---

## 8. Whiteboard questions, and short answers

**Where is authorization enforced?**
In two global guards, on every route, plus the scope inside the events SQL. A new route with no permission marker is refused, so forgetting a check fails closed (D-77).

**Do you hit the database on every request?**
No. The JWT is signed, so the server can trust what is in it: who you are and your permissions. Checking it is math, with no database. The trade-off: you cannot take back a JWT before it expires. So a logout or a disabled user still works on ordinary routes for up to 15 minutes. Two things limit that. The refresh token dies at once, so the session cannot be extended. And admin routes, the dangerous ones, check the user, the session and the permissions in the database on every request (D-150). If 15 minutes is too long, shorten the token's life or add a short cache of revoked sessions.

**Why filter events in SQL and not in the service after loading?**
Filtering after loading breaks counts and paging, and one missed `if` leaks data. In SQL, the database cannot return what the caller may not see (D-84).

**Why 404 and not 403 for someone else's event?**
A 403 would confirm the event exists. 404 says nothing (D-5).

**How do you stop SQL injection?**
Every value is a bound parameter. In search, `%` and `_` are escaped so they match literally (`containsPattern`, D-85). Query parameters are validated against strict patterns first (D-86).

**What breaks if you run two backend instances?**
Two things are in memory: the rate-limit counters (D-63) and the queue that makes admin changes run one at a time (D-95). With several instances you would move the counters to Redis and use a database lock for admin changes. Today it is documented as one instance only.

**How would you scale reads?**
The heavy query is the events list. It is already indexed on `userId`, `timestamp` and tag. Next steps: keyset paging instead of `OFFSET`, read replicas for Postgres, and full-text search instead of `LIKE` if events grow large.

**Why both an access token and a refresh token?**
The short access token limits the damage if it leaks (15 minutes). The refresh token sits in a cookie scripts cannot read, and rotation detects theft. Together: short exposure, long sessions (D-3).

---

## 9. Known limits

- **One backend instance.** In-memory rate limits and the admin-change queue (D-63, D-95).
- **Up to 15 minutes to revoke on ordinary routes.** Logout, disabling and role changes reach events and `/me` only when the access token expires. Admin routes and refresh are refused at once (D-150). This is a known gap against ASVS 7.4.1.
- **`OFFSET` paging.** Fine for thousands of events, slower for millions.
- **The full list of limitations** is in the README.
