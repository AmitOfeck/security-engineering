# Tasks — Spec 2: Authentication

Commits follow the task groups (D-59): at least one commit per group, and a security change to existing behaviour gets its own commit. After every task the backend builds and starts, `GET /api/health` answers, and `npm run build`, `npm run lint`, `npm test` and `npm run test:e2e` pass. Commands run in `backend/` on Node.js 26. Every test name starts with its AC id, and every test that captures the log asserts that no secret appears in it (AC-47).

## Group 0 — Documents

- [x] **T0: Shape, spec, decisions and standards**
  Already written during shaping: `shape.md`, `spec.md`, this file, D-60 to D-71, D-3 and D-17 amendment notes, Key decisions rows, api-spec, roadmap, threat model, requirements, and the three standards sections.
  Verify: links in the Key decisions table resolve to their headings; `git diff` touches only documents.
  Commits: `docs: add standards for tokens, the auth guard and auth tests`, then `docs: shape and specify authentication (D-60 to D-71)`.

## Group A — Configuration and passwords

- [x] **T1: `JWT_SECRET` and `TRUST_PROXY`**
  Add both to `Environment` with the rules in the spec (base64, ≥ 32 decoded bytes; `loopback` or 1-5). `configureApp` sets Express `trust proxy` when `TRUST_PROXY` is present. `.env.example` gets both with comments. `test/setup-env.ts` sets a random secret per run (`crypto.randomBytes(32)`) and `TRUST_PROXY=loopback`.
  ACs: AC-1, AC-2, AC-4.
  Verify: unit tests in `environment.spec.ts` (missing, non-base64, 31 bytes, 32 bytes, `TRUST_PROXY=true`, `*`, `0`, `6`, `loopback`, `2`); messages name the variable and never contain the value; built app without `JWT_SECRET` exits naming it; e2e still green with no `.env`.

- [x] **T2: Seed passwords need 15 characters (D-60)**
  `Length(15, 128)` for the four seed-password variables; spec 1's AC-8 tests move to 14 and 129 characters.
  ACs: AC-3.
  Verify: unit tests 14 rejected, 15 accepted, 128 accepted, 129 rejected; the leaked-sample test (D-32) still passes.

- [x] **T3: Password verification and the dummy hash**
  `verifyPassword(hash, password)` in `auth/password.ts`; a dummy hash created once at startup with `hashPassword` on random bytes, so its parameters match real hashes.
  ACs: AC-9 (unit part).
  Verify: unit tests: correct password → true, wrong → false, dummy hash never matches; the dummy hash has the same `$argon2id$v=19$m=65536,t=3,p=4$` parameters as a seeded hash.

Commits: T1 and T3 together (`feat: add token configuration and password verification`); T2 alone (`security: require 15-character passwords for seed users`).

## Group B — Sessions

- [x] **T4: Session expiry column**
  Migration `AddSessionExpiry` adds `refresh_tokens.sessionExpiresAt` (varchar 24, not null) with the schema API; entity updated; migration registered.
  ACs: AC-50 (partial).
  Verify: e2e: the column exists on a fresh database and no migration is pending; `npm run test:e2e:postgres` passes (first schema change since spec 1).

- [x] **T5: Refresh-token service**
  `RefreshTokenService`: `startSession(userId)` (new family, 8 h absolute, 1 h idle), `rotate(token)` (lookup by SHA-256 hash, reuse → revoke family, expiry checks, conditional update in a transaction, successor), `revokeFamily(familyId)`, `revokeByToken(token)`, `isSessionActive(familyId)`, `deleteExpiredSessions()`. Returns plain values; no HTTP here. Constants in `auth.constants.ts`.
  ACs: AC-12, AC-20, AC-21, AC-22, AC-23 (service part), AC-25 (service part).
  Verify: e2e-level tests against the real database with `vi.setSystemTime`: rotation revokes the old token; reuse revokes the family; idle and absolute limits; `expiresAt` never passes `sessionExpiresAt`; two parallel rotations → exactly one succeeds; cleanup removes only sessions past absolute expiry; stored hash is 64 hex characters and the plain value is in no table.

Commit: `feat: store refresh-token sessions with rotation and reuse detection`.

## Group C — Endpoints and the global guard

- [x] **T6: Auth module, JWT and decorators**
  `@nestjs/jwt` registered with `registerAsync` from `ConfigService`: HS256 on sign and verify, issuer, audience, 15 minutes. `@Public()` and `@CurrentUser()` in `auth.decorators.ts`. `HealthController` marked `@Public()` (no effect until T10).
  Dependency: `@nestjs/jwt` (official NestJS JWT module, D-65).
  Verify: build, lint and all tests pass; health unchanged.

- [x] **T7: `POST /api/auth/login`**
  DTO, `AuthService.login` (lowercase email, verify against the user or the dummy hash, reject disabled users after verifying, cleanup, start session), access token with `typ`, `sub`, `sid`, `iss`, `aud`; refresh cookie through the built-in cookie API; `auth.login` success and failure logged. Public route.
  ACs: AC-5, AC-6, AC-7, AC-8, AC-9 (e2e timing), AC-10, AC-11, AC-12 (through login), AC-46 (login part).
  Verify: e2e for each AC, including exact body keys, every cookie attribute, the decoded token header and claims, and a log line with no email or password.

- [x] **T8: `POST /api/auth/refresh`**
  Reads the cookie, calls `rotate`, rejects missing or disabled users (revoking the family), sets the new cookie, returns `{ token, user }`; every failure is a clean 401 that clears the cookie; reuse logged as `auth.refresh_reuse`; successful refresh not logged.
  ACs: AC-17, AC-18, AC-19, AC-21, AC-22, AC-23, AC-25, AC-26, AC-27.
  Verify: e2e for each AC with time control; parallel requests sent with `Promise.all`.

- [x] **T9: `POST /api/auth/logout`**
  Revokes the family of the presented token (any state), always clears the cookie and returns 200; logs `auth.logout` when a session was found. Event name added to `SecurityEventName`.
  ACs: AC-28 (refresh part), AC-29.
  Verify: e2e: logout then refresh → 401; no cookie, unknown cookie and double logout → 200; log line present only when a session existed.

- [x] **T10: Global guard and `GET /api/auth/me`**
  `AuthGuard` as `APP_GUARD`: `@Public()` bypass; Bearer parsing; verify with pinned algorithm, issuer and audience; check `typ`, `sub`, `sid`, `iat`; load user; reject missing or disabled; check the session is active (D-64); attach the user. `auth.token_rejected` logged for forged tokens, not for missing or expired ones. `GET /api/auth/me` returns `{ id, email, role, status }`. Login, refresh, logout and health are `@Public()` in the same commit, so nothing becomes unreachable. The test-only controllers in spec 1's e2e tests are marked `@Public()`.
  ACs: AC-24, AC-28 (access-token part), AC-30 to AC-43, AC-46 (token part).
  Verify: e2e for each AC, with forged tokens built in the test (other secret, `alg: none`, `HS512`, modified payload, wrong `typ`/`iss`/`aud`, missing claims); a test enumerates `@Public()` routes through Nest's discovery and expects exactly login, refresh, logout and health; all spec 1 e2e tests still pass.

Commits: T6 to T9 (`feat: add login, refresh and logout endpoints`); T10 alone (`security: require an access token on every route by default`).

## Group D — Abuse protections

- [x] **T11: Rate limits (D-63)**
  `@nestjs/throttler` with three named throttlers and per-throttler trackers; `AuthThrottlerGuard` (subclass) on the auth controller maps blocks to `429 { "error": "Too many requests" }` with `Retry-After` and logs `auth.rate_limited`; refresh and logout skip the two login throttlers. Test helper gives each login a fresh `X-Forwarded-For` address unless a test is about rate limits.
  Dependency: `@nestjs/throttler` (official NestJS rate limiting, D-63).
  ACs: AC-13, AC-14, AC-15, AC-16, AC-49, AC-46 (rate-limit part).
  Verify: e2e for each AC with the real limits; without `TRUST_PROXY`, a forged `X-Forwarded-For` does not reset the per-IP count (built app or a test module with the variable unset); every earlier test still passes.

- [x] **T12: Origin check (D-67)**
  `app.enableCsrfProtection()` in `configureApp`, so `main.ts` and tests share it. Rejections go through the exception filter.
  ACs: AC-44, AC-45.
  Verify: e2e: cross-site Fetch Metadata and a foreign `Origin` → 403 `{ "error": string }` with the session untouched; same-origin requests and requests without browser headers (supertest) keep working; `GET` on refresh and logout → 404.

Commits: T11 (`security: rate limit login, refresh and logout`); T12 (`security: reject cross-site requests to cookie-authenticated routes`).

## Group E — Verification and report

- [x] **T13: Full check and report**
  Run every command including `npm run test:e2e:postgres` and `npm audit` / `npm audit --omit=dev`; check every AC with its evidence; write `report.md` (results, deviations, decisions added, documentation gaps, notes for spec 5b, README notes); add a short README checklist of what spec 6 must document.
  ACs: AC-47, AC-48 (confirmed across the suite), AC-50, AC-51.
  Verify: all commands exit 0 and their output is quoted in the report; `git status` shows no `.env` or database file.
  Commit: `docs: add spec 2 acceptance report`.
