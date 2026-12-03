# Spec 2 — Acceptance report

Run on 2026-12-04, Node.js 26.13.1, npm 11.20.0, from `backend/` on a fresh build (`dist/` deleted first). No `.env` file was used; tests set their own test-only values (`test/setup-env.ts`).

## Commands
```
npm run build              exit 0
npm run lint               exit 0   (oxlint, type-aware, warnings fail)
npm test                   exit 0   3 files, 31 tests
npm run test:e2e           exit 0   13 files, 137 tests (SQLite)
npm run test:e2e:postgres  exit 0   13 files, 137 tests (postgres:18-alpine in Docker, pinned by digest)
npm audit                  found 0 vulnerabilities
npm audit --omit=dev       found 0 vulnerabilities
```

`git status` after the run shows no `.env`, database or `dist/` file.

Mutation checks (done by hand, then reverted): removing the `typ` check in the guard fails AC-36; removing `algorithms: ['HS256']` from the verify options fails AC-34.

The migration was also run on a copy of an existing development database (spec 1 schema with data): it applied, cleared `refresh_tokens` and added `sessionExpiresAt` as NOT NULL.

## Acceptance criteria
Test files are in `backend/test/` unless they end in `.spec.ts` (unit tests next to the code). Every test name starts with its AC id.

| AC | Result | Evidence |
|---|---|---|
| AC-1 | Pass | `environment.spec.ts`: missing, non-base64, 31 bytes rejected, 32 accepted; messages name `JWT_SECRET` and never the value. `app.e2e-spec.ts`: the built app exits naming it, for a missing and a short secret |
| AC-2 | Pass | `environment.spec.ts`: `true`, `*`, `0`, `6` rejected naming `TRUST_PROXY`; `loopback` and `2` accepted |
| AC-3 | Pass | `environment.spec.ts`: 14 and 129 rejected, 15 and 128 accepted. `seed-users.e2e-spec.ts`: the built app refuses a 14-character seed password |
| AC-4 | Pass | `environment.spec.ts`: `.env.example` lists every known variable, `JWT_SECRET` empty with the `openssl rand -base64 32` command, `TRUST_PROXY` commented. The whole suite runs with no `.env` and no repository secret |
| AC-5 | Pass | `auth.e2e-spec.ts`: each active seed user → 200; `user` has exactly `id`, `email`, `role` |
| AC-6 | Pass | `auth.e2e-spec.ts`: mixed-case email logs in |
| AC-7 | Pass | `auth.e2e-spec.ts`: `__Secure-refresh_token` with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth`, `Max-Age=3600` |
| AC-8 | Pass | `auth.e2e-spec.ts` (`it.each`): wrong password, unknown email, disabled user → 401 `{ "error": "Invalid email or password" }`, no cookie |
| AC-9 | Pass | `password.spec.ts`: dummy hash has the seed parameters and never matches. `auth.e2e-spec.ts`: verify is spied for an unknown email; mean timings over 10 tries are within 50% |
| AC-10 | Pass | `auth.e2e-spec.ts`: six invalid bodies → 400 `{ "error": string }` |
| AC-11 | Pass | `auth.e2e-spec.ts`: header `{ alg: HS256, typ: at+jwt }`; payload keys exactly `sub, sid, iss, aud, iat, exp`; `exp - iat = 900` |
| AC-12 | Pass | `refresh-tokens.e2e-spec.ts` and `auth.e2e-spec.ts`: login deletes only sessions past absolute expiry; revoked tokens of live sessions stay |
| AC-13 | Pass | `rate-limit.e2e-spec.ts`: 6th attempt → 429 with `Retry-After`; another IP with the same email is not blocked |
| AC-14 | Pass | `rate-limit.e2e-spec.ts`: 100 attempts from 100 IPs, the next from a new IP → 429; another email from that IP succeeds |
| AC-15 | Pass | `rate-limit.e2e-spec.ts`: 21st refresh and 21st logout from one IP → 429; another IP unaffected |
| AC-16 | Pass | `rate-limit.e2e-spec.ts`: same 429 for an existing and an unknown email; the correct password stays blocked |
| AC-17 | Pass | `auth.e2e-spec.ts`: new token and cookie with a different value; old row revoked |
| AC-18 | Pass | `auth.e2e-spec.ts`: same `sid` after refresh |
| AC-19 | Pass | `auth.e2e-spec.ts`: no, unknown and empty cookie → 401 that clears the cookie |
| AC-20 | Pass | `refresh-tokens.e2e-spec.ts`: stored hash is 64 hex characters; the plain value is in no table |
| AC-21 | Pass | `auth.e2e-spec.ts`, `refresh-tokens.e2e-spec.ts`: 61 minutes idle → 401 (clock controlled with `vi.setSystemTime`) |
| AC-22 | Pass | `auth.e2e-spec.ts`: refresh every 50 minutes is refused after 8 hours; every `Max-Age` ≤ time left in the session |
| AC-23 | Pass | `auth.e2e-spec.ts`: old token → 401; the current token is revoked too; one `auth.refresh_reuse` line with the user id |
| AC-24 | Pass | `guard.e2e-spec.ts`: after reuse, the session's access token → 401 on `/me` |
| AC-25 | Pass | `auth.e2e-spec.ts`, `refresh-tokens.e2e-spec.ts`: two parallel refreshes → exactly one 200; the session is revoked. Also passes on Postgres |
| AC-26 | Pass | `auth.e2e-spec.ts`: user disabled after login → 401, family revoked |
| AC-27 | Pass | `auth.e2e-spec.ts`: user deleted after login → 401 |
| AC-28 | Pass | `auth.e2e-spec.ts`, `guard.e2e-spec.ts`: 200 `{ "message": "Logged out" }`, cookie cleared, refresh → 401, access token → 401, one `auth.logout` line |
| AC-29 | Pass | `auth.e2e-spec.ts`: no cookie, unknown cookie, twice in a row → 200 each time, no Bearer token |
| AC-30 | Pass | `guard.e2e-spec.ts`: no header → 401 |
| AC-31 | Pass | `guard.e2e-spec.ts` (`it.each`): `Basic`, empty Bearer, `abc`, three random segments → 401 |
| AC-32 to AC-35 | Pass | `guard.e2e-spec.ts`: other secret, `alg: none`, `HS512`, modified payload → 401 and `auth.token_rejected` logged. Tokens are built in the test with `createHmac` |
| AC-36 | Pass | `guard.e2e-spec.ts` (`it.each`): wrong `typ`, `iss`, `aud`; missing `sid`, `iat`, `exp` → 401, logged |
| AC-37 | Pass | `guard.e2e-spec.ts`: 16 minutes later → 401, nothing logged |
| AC-38 to AC-40 | Pass | `guard.e2e-spec.ts`: disabled user, deleted user, session past absolute expiry → 401 |
| AC-41 | Pass | `guard.e2e-spec.ts`: valid token → 200 |
| AC-42 | Pass | `guard.e2e-spec.ts`: routes found through `DiscoveryModule`; `@Public()` set is exactly login, refresh, logout, health |
| AC-43 | Pass | `guard.e2e-spec.ts`: exactly `{ id, email, role, status }`; a role changed in the database is reflected |
| AC-44 | Pass | `csrf.e2e-spec.ts`: `cross-site` and a foreign `Origin` → 403 `{ "error": string }`, session still works; `same-origin` and a matching `Origin` → 200 |
| AC-45 | Pass | `csrf.e2e-spec.ts` (`it.each`): `GET` on refresh and logout → 404 |
| AC-46 | Pass | `auth.e2e-spec.ts`, `guard.e2e-spec.ts`, `rate-limit.e2e-spec.ts`: one line per event with the fixed fields and the client IP; a successful refresh writes none |
| AC-47 | Pass | `expectLogFreeOf` (`auth-helpers.ts`) runs after every log-capturing test file: passwords, hashes, access and refresh tokens, cookie values and login emails. Added to `rate-limit.e2e-spec.ts` during this check (it was missing); the built-app test checks its output for seed passwords |
| AC-48 | Pass | Every error assertion in the spec 2 tests compares the whole body (`toEqual({ error: … })` or keys `['error']`); success bodies are compared by exact keys, so no `passwordHash`, `tokenHash` or stack can appear |
| AC-49 | Pass | `rate-limit.e2e-spec.ts`: with `TRUST_PROXY=loopback` the limits and log use `X-Forwarded-For`; the built app without `TRUST_PROXY` counts forged addresses as one client and logs `127.0.0.1` |
| AC-50 | Pass | All commands above; `database.e2e-spec.ts` checks the column and no pending migration on SQLite and Postgres |
| AC-51 | Pass | 0 vulnerabilities in both audits; `@nestjs/jwt` and `@nestjs/throttler` have no install script, so `allowScripts` is unchanged |

## Deviations from the spec and task list
- **No transaction in `rotate` (spec, Refresh step 6).** SQLite has one connection, so two parallel refreshes failed with "cannot start a transaction within a transaction". The conditional update (`WHERE id AND revokedAt IS NULL`) alone is atomic on both databases and decides which request wins. If inserting the successor fails, the old token is already revoked and the session simply ends. AC-25 passes on SQLite and Postgres.
- **The user is checked after rotation, not before (spec, Refresh step 5).** A missing or disabled user still gets a 401 and the family is revoked, so the result is the same (AC-26, AC-27).
- **`revokeByToken` (T5) became `findSession` plus `revokeFamily`.** Logout needs the user id for the log line anyway.
- **The `AuthModule` was created in T5, not T6**, because the service needed a module to be tested.
- **`/me` came with the guard in T10**, as the task list says, not with the endpoints.
- **AC-49's "no `TRUST_PROXY`" half runs against the built app.** `ConfigModule` reads the environment once per process, so unsetting the variable in a test had no effect.
- **`Max-Age` uses `Math.round`**, not `floor`; with `floor` it came out as 3599.

## Decisions and standards changed
- **New decisions:** D-60 (15-character passwords), D-61 (1 h idle, 8 h absolute), D-62 (strict server; Web Locks in the client), D-63 (three rate limits), D-64 (access token tied to its session), D-65 (`@nestjs/jwt` and our own guard), D-66 (refresh token only in a hardened cookie), D-67 (`enableCsrfProtection`), D-68 (`typ`, `iss`, `aud`), D-69 (`TRUST_PROXY`), D-70 (auth log events), D-71 (cleanup at login).
- **Amended:** D-3 and D-17 (notes pointing to D-60, D-61, D-64, D-66).
- **Key decisions table:** rows for D-63, D-64, D-66.
- **Standards:** `security.md` "Tokens and cookies"; `backend.md` "Access control" (global guard, `@Public`, public-routes test, `@CurrentUser`, throttler, trust proxy); `testing.md` "Authentication tests".
- **Also updated:** `api-spec.md`, `roadmap.md`, `requirements.md`, `docs/threat-model.md`.

## Documentation gaps
Found while shaping and now closed: the 429 body (api-spec), rate-limit thresholds (D-63), refresh lifetimes (D-61), session expiry column (migration), auth log events (D-70), client IP behind a proxy (D-69), stale "D-1 to D-59" in `requirements.md`.

Still open:
- NestJS 12.6 has built-in security headers (`app.useSecurityHeaders()`) that could replace `helmet` from spec 1. Not changed here.
- `README.md` does not yet describe authentication (see below; spec 6).

## Known limitations
- Rate-limit counters are in memory: they reset on restart and are not shared between instances. Production with more than one instance needs a shared store (Redis).
- No MFA and no breached-password check. Single-factor passwords meet NIST 800-63B-4 AAL1 only.
- `enableCsrfProtection` falls back to comparing `Origin` with `Host`, so a reverse proxy must keep the original `Host` header.
- Safari releases before WebKit's April 2026 change do not treat `http://localhost` as secure, so they drop the `__Secure-` cookie in development. Chromium 156 and Firefox keep it (checked).

## Notes for spec 5b (frontend authentication)
- The refresh cookie is sent automatically, only to `/api/auth/*`; the frontend never reads or writes it.
- On page load, call `POST /api/auth/refresh`. 200 → signed in; 401 → show login.
- Keep the access token in memory only (React context, D-52). It lasts 15 minutes.
- On a 401 from any API call, refresh once and retry; if refresh fails, go to login.
- Serialize refreshes across tabs with the Web Locks API (D-62). Two parallel refreshes with the same cookie end the session on purpose.
- On a 429, show a message and use `Retry-After` (seconds).
- Login, refresh and logout are `POST`. Login → `{ token, user: { id, email, role } }`; logout → `{ message }`; `GET /api/auth/me` → `{ id, email, role, status }`.
- Cross-site requests get 403; the app must call the API from its own origin (through the Vite proxy).
- Set the Vite proxy `xfwd: true` and the backend `TRUST_PROXY=loopback`, so rate limits see the real client address (D-69).
- On logout, clear the TanStack Query cache (D-52).
- Errors are `{ "error": string }`; show the message, never details.

## Suggested README content (spec 6)
- How to generate `JWT_SECRET` (`openssl rand -base64 32`) and that the app refuses to start without it.
- `TRUST_PROXY`: when to set it (behind the Vite proxy or one reverse proxy) and why not otherwise.
- Session limits (15-minute access token, 1 h idle, 8 h absolute) and the rate limits.
- In-memory rate limits; Redis for more than one instance.
- The origin check and the reverse proxy keeping the `Host` header.
- Next steps: MFA, breached-password check, `@nestjs/authentication` once it matures.
- The Safari-on-localhost note.
