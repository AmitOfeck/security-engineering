# Spec 2 — Authentication

Shape: `shape.md`. Standards: `security.md` (Tokens and cookies), `backend.md` (Access control), `testing.md` (Authentication tests). Decisions: D-2, D-3, D-4, D-14, D-15, D-17, D-21, D-60 to D-71.

## Goal
Users log in with email and password, stay authenticated across pages through a short access token and a rotating refresh cookie, and log out. Every route requires a valid access token unless it is explicitly public. Guessing, token forgery, token theft and cross-site requests are resisted on the server, and every relevant event is logged without secrets.

## Requirements traced
| ID | How this spec satisfies it |
|---|---|
| A-2.1 | `POST /api/auth/login` with email (D-4) and password, argon2id verify (AC-5 to AC-12) |
| A-2.2 | Refresh cookie + `POST /api/auth/refresh` keep the user signed in across pages and reloads (AC-17 to AC-27) |
| A-2.3 | Global guard: every non-public route returns 401 without a valid token (AC-30 to AC-42) |
| B-2.4 | Logout (AC-28, AC-29); session limits (AC-21, AC-22); reuse detection (AC-23 to AC-25) |
| C-2.5 | The three contract endpoints, plus refresh (D-3) |
| C-3.3 | 401, 403 and 429 in the uniform error shape (AC-48) |
| C-5.5 | `/me` and login return no hash (AC-43, AC-48) |
| B-8.3 | Security table below |

## Design

### Endpoints
| Route | Access | Behaviour |
|---|---|---|
| `POST /api/auth/login` | public, rate limited (3 limits) | Body `{ email, password }`. 200 `{ token, user: { id, email, role } }` and sets the cookie. 401 `Invalid email or password`. |
| `POST /api/auth/refresh` | public (cookie), rate limited (per IP) | 200 `{ token, user: { id, email, role } }` and rotates the cookie. 401 `Authentication required` and clears the cookie on any failure. |
| `POST /api/auth/logout` | public (cookie), rate limited (per IP) | Always 200 `{ message: "Logged out" }`; revokes the session if the cookie identifies one; clears the cookie. |
| `GET /api/auth/me` | authenticated | 200 `{ id, email, role, status }` of the user the guard loaded. |
| `GET /api/health` | public | Unchanged; now marked `@Public()`. |

### Login
1. Throttler (D-63) runs first, so blocked requests never reach the hash.
2. DTO: `email` is a valid email of at most 254 characters; `password` is a string of 1 to 128 characters. Unknown fields are rejected (global pipe). The email is lowercased before lookup (D-4).
3. Load the user by email. Verify the password against the user's hash, or against the dummy hash when there is no user. The dummy hash is made once at startup with `hashPassword` on random bytes, so its parameters always match (≈20 ms either way).
4. Unknown user, wrong password and disabled user all return the same 401 after a full verify (D-15). Log `auth.login` failure (`actorId` = user id when the user exists, otherwise null; the email is never logged).
5. On success: delete refresh tokens of expired sessions (D-71), start a new session (D-61), issue the tokens, log `auth.login` success.

### Tokens
- **Access token (D-3, D-64, D-68):** HS256 with `JWT_SECRET`; header `typ: at+jwt`; claims `sub`, `sid`, `iss: penguwave`, `aud: penguwave-api`, `iat`, `exp` = 15 minutes. Signed and verified with `@nestjs/jwt` (D-65); verification passes `algorithms: ['HS256']`, `issuer` and `audience`, and the guard checks `typ`, `sub`, `sid` and `iat` itself.
- **Refresh token (D-3):** 32 random bytes, base64url. Stored as a SHA-256 hex hash in `refresh_tokens.tokenHash`; the plain value exists only in the cookie.
- **Session (D-61):** one family per login. `sessionExpiresAt` = login + 8 hours, copied to each rotated token. Each token's `expiresAt` = `min(now + 1 hour, sessionExpiresAt)`.
- **Cookie (D-66):** `__Secure-refresh_token`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth`, `Max-Age` = seconds until the token's `expiresAt`. Cleared with the same attributes and an expired date. Set and read through NestJS's built-in cookie support.

### Refresh
1. No cookie → 401.
2. Look up the hash. Unknown → 401.
3. Already revoked → **reuse**: revoke every unrevoked token in the family, log `auth.refresh_reuse` (failure, `actorId` = user id), 401.
4. `expiresAt` or `sessionExpiresAt` passed → 401.
5. User missing or disabled → revoke the family, 401.
6. In one transaction: revoke the old token with a conditional update (`WHERE id = :id AND revokedAt IS NULL`). If no row changed, another request rotated it first: handle as reuse (step 3). Insert the successor in the same family.
7. Issue a new access token with the same `sid`, set the new cookie, return 200.
Every 401 here also clears the cookie. Concurrent tabs are coordinated in the client (D-62); the server never relaxes step 3.

### Logout
`@Public()`. If the cookie matches a stored token (in any state), revoke every unrevoked token in its family and log `auth.logout` (success, `actorId` = user id). Always clear the cookie and return 200. A request without a cookie returns 200 and logs nothing. CSRF protection (D-67) prevents forced logout from another site.

### Global guard (`APP_GUARD`)
1. Route or controller marked `@Public()` → allow.
2. `Authorization` must be `Bearer <token>`; otherwise 401 `Authentication required`.
3. Verify the token (algorithm, signature, `iss`, `aud`, `exp`), then check `typ === 'at+jwt'` and that `sub`, `sid` and `iat` are present. Expired → 401 (not logged). Any other failure → 401 and log `auth.token_rejected` (failure, `ip`).
4. Load the user by `sub`. Missing or disabled → 401.
5. The session `sid` must have a token with `revokedAt IS NULL` and `sessionExpiresAt` in the future (D-64). Otherwise 401.
6. Attach the user entity to the request; `@CurrentUser()` returns it. Spec 3 reads permissions from here.
All guard failures use the same message, so a client cannot tell which check failed.

### Rate limiting (D-63)
`ThrottlerModule` with three named throttlers. A subclass of `ThrottlerGuard`, applied with `@UseGuards` on the auth controller only, maps a block to `429 { "error": "Too many requests" }` with `Retry-After`, and logs `auth.rate_limited` (`ip`, `actorId` null).
| Name | Routes | Key | Limit |
|---|---|---|---|
| `ip` | login, refresh, logout | `req.ip` | 20 per 60 s |
| `login-ip-email` | login | `req.ip` + lowercased `email` | 5 per 15 min |
| `login-email` | login | lowercased `email` | 100 per 60 min |
The email key reads the raw body before validation; a missing or non-string email falls back to the IP. In-memory storage.

### CSRF and proxy (D-67, D-69)
`configureApp` calls `app.enableCsrfProtection()` (shared by `main.ts` and tests) and sets Express `trust proxy` from `TRUST_PROXY` when present.

### Configuration (added to `backend/.env.example`)
| Variable | Rule |
|---|---|
| `JWT_SECRET` | Required. Base64; at least 32 bytes after decoding. The error names the variable, never the value. Example comment: `openssl rand -base64 32` |
| `TRUST_PROXY` | Optional. `loopback` or an integer 1-5. `true`, `*` and anything else are rejected. |
Changed: seed passwords must be 15-128 characters (D-60).
Tests: `setup-env.ts` sets a random `JWT_SECRET` per run and `TRUST_PROXY=loopback`, so tests can give each simulated client its own `X-Forwarded-For` address. CI needs no secrets.

### Data model
New migration `AddSessionExpiry`: `refresh_tokens.sessionExpiresAt` (varchar 24, ISO-8601, not null). No other schema change; `familyId` and `tokenHash` are already indexed.

### Code layout
- `src/auth/`: `auth.module.ts`, `auth.controller.ts`, `auth.service.ts` (login, logout, user lookup), `refresh-token.service.ts` (sessions, rotation, reuse, cleanup), `auth.guard.ts`, `auth.decorators.ts` (`@Public()`, `@CurrentUser()`), `auth-throttler.guard.ts`, `login.dto.ts`, `password.ts` (adds `verifyPassword`), `auth.constants.ts` (lifetimes, limits, cookie name, claims).
- `src/common/security-log.service.ts`: event names `auth.logout`, `auth.rate_limited`, `auth.token_rejected` added.
- `src/health/health.controller.ts`: `@Public()`.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| Unauthenticated access to an endpoint | Global guard, deny by default; public routes listed by a test | `AuthGuard` (`APP_GUARD`), `auth.decorators.ts`, AC-30, AC-42 |
| Password guessing, credential stuffing | Three rate limits before the hash; argon2id | `AuthThrottlerGuard`, `ThrottlerModule`, `password.ts` |
| Targeted lockout | No account lock; per-IP+email limit strict, per-email limit high and logged | Throttler config (D-63) |
| User enumeration by message, status or timing | One 401 message; dummy-hash verify; disabled user verified before rejection; 429 identical for any email | `AuthService.login` |
| `alg: none`, algorithm confusion, wrong key | Algorithm pinned on sign and verify | `JwtModule` options, `AuthGuard` |
| Token of another type, issuer or audience | `typ`, `iss`, `aud` checked | `AuthGuard` |
| Expired or tampered token | Signature and `exp` verified; tampering logged | `AuthGuard` |
| Access after logout, reuse or disable | Session check on every request; user loaded on every request | `AuthGuard` (D-64) |
| Stolen refresh token | `HttpOnly`, `Secure`, `__Secure-`, `SameSite=Strict`, `Path=/api/auth`; hashed at rest; rotation; reuse revokes the family | `RefreshTokenService`, cookie options |
| Rotation race used to fork a session | Conditional update inside a transaction | `RefreshTokenService.rotate` |
| Endless sessions | 1 h idle and 8 h absolute, checked on the server | `RefreshTokenService`, `AuthGuard` |
| CSRF on refresh and logout | `SameSite=Strict` + built-in origin check + POST only | `configureApp`, cookie options |
| Weak or missing signing secret | Validated at startup (≥ 32 bytes) | `environment.ts` |
| Client IP spoofing through `X-Forwarded-For` | `trust proxy` only from config, never `true` | `environment.ts`, `configureApp` |
| Secrets in logs or responses | Typed log fields; explicit response mapping; leak tests | `SecurityLogService`, controller mappers, AC-47, AC-48 |
| Memory exhaustion through argon2 | Rate limits before hashing; 128-character maximum | Throttler, `LoginDto` |
| Response caching of tokens | `Cache-Control: no-store` (spec 1, global) | `configureApp` |

## Acceptance criteria
Test names start with the AC id. "Clean 401" means status 401 and body exactly `{ "error": "Authentication required" }`.

**Configuration**
- **AC-1** Missing `JWT_SECRET`, a non-base64 value, or one shorter than 32 bytes stops startup with a message naming `JWT_SECRET` and not containing the value.
- **AC-2** `TRUST_PROXY=true` (or any value other than `loopback` or 1-5) stops startup naming `TRUST_PROXY`.
- **AC-3** A seed password of 14 characters is rejected and one of 15 is accepted (D-60); spec 1's AC-8 is updated to these lengths.
- **AC-4** `.env.example` lists `JWT_SECRET` (empty, with the generation command) and `TRUST_PROXY` (commented); `npm run test:e2e` passes with no `.env` file and no repository secret.

**Login**
- **AC-5** Correct credentials for each active seed user → 200 `{ token, user: { id, email, role } }`; `user` has exactly those three keys.
- **AC-6** Email in mixed case logs in (D-4).
- **AC-7** The login response sets `__Secure-refresh_token` with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth` and a `Max-Age` of 3600.
- **AC-8** Wrong password, unknown email and the disabled seed user each → 401 with body exactly `{ "error": "Invalid email or password" }` and no cookie.
- **AC-9** Unknown email still runs one argon2 verify (spied in a unit test), and its mean response time is within 50% of a wrong-password attempt over 10 tries each (e2e, loose bound to avoid flakiness).
- **AC-10** Missing email, invalid email, email over 254 characters, missing password, password over 128 characters, and an unknown field → 400 `{ "error": string }`.
- **AC-11** The access token's header is `{ alg: HS256, typ: at+jwt }`; its payload has exactly `sub`, `sid`, `iss`, `aud`, `iat`, `exp`, with `exp - iat = 900`; no role, status or email.
- **AC-12** A successful login deletes refresh tokens of sessions past their absolute expiry and keeps all others, including revoked tokens of live sessions (D-71).

**Rate limiting**
- **AC-13** The 6th login attempt within 15 minutes for the same IP and email → 429 `{ "error": "Too many requests" }` with a `Retry-After` header; a different IP with the same email is not blocked.
- **AC-14** After 100 attempts for one email from different IPs in an hour, the next attempt from a new IP → 429; another email from that IP succeeds.
- **AC-15** The 21st request within a minute from one IP to refresh or logout → 429; another IP is not affected.
- **AC-16** The 429 response is identical for an existing and a non-existing email, and a correct password does not bypass an active block.

**Refresh**
- **AC-17** A valid cookie → 200 with a new access token and user; the response sets a new cookie with a different value; the old token is marked revoked in the database.
- **AC-18** The new access token has the same `sid` as the old one.
- **AC-19** No cookie, an unknown cookie value, or an empty value → clean 401, and the response clears the cookie.
- **AC-20** The refresh token value is never stored: its row holds only a 64-character SHA-256 hex hash, and the cookie value appears in no table.
- **AC-21** With the clock moved 61 minutes after the last rotation → clean 401 (idle limit).
- **AC-22** A user who refreshes every 50 minutes is refused at the first refresh after 8 hours from login (absolute limit); every cookie's `Max-Age` never exceeds the time left in the session.
- **AC-23** Presenting a rotated (old) refresh token → clean 401; the family's current token is revoked too, so refreshing with it → clean 401; one `auth.refresh_reuse` failure line with the user id is logged.
- **AC-24** After reuse is detected, an access token of that session → clean 401 on `/api/auth/me` (D-64).
- **AC-25** Two refresh requests with the same cookie sent in parallel: exactly one succeeds; the other is treated as reuse and the session is revoked (server stays strict, D-62).
- **AC-26** Refresh for a user who was disabled after login (status changed directly in the database) → clean 401, and the family is revoked.
- **AC-27** Refresh for a user deleted after login → clean 401.

**Logout**
- **AC-28** Logout with a valid cookie → 200 `{ "message": "Logged out" }`, clears the cookie, revokes the family; refreshing with the old cookie → clean 401; the session's access token → clean 401 on `/me`; one `auth.logout` line is logged.
- **AC-29** Logout without a cookie, with an unknown cookie, or twice in a row → 200 `{ "message": "Logged out" }` each time; no Bearer token needed.

**Guard**
- **AC-30** `GET /api/auth/me` without an `Authorization` header → clean 401.
- **AC-31** `Authorization` with another scheme (`Basic …`), `Bearer` with no token, and a malformed token (`abc`, three random segments) → clean 401.
- **AC-32** A token with a valid structure signed with a different secret → clean 401, and `auth.token_rejected` is logged.
- **AC-33** A token with `alg: none` and no signature, carrying a seed user's `sub` and a live `sid` → clean 401, logged.
- **AC-34** A token signed with the correct secret but `alg: HS512` → clean 401, logged.
- **AC-35** A token with a modified payload (role or `sub` changed, original signature) → clean 401, logged.
- **AC-36** Correct secret but wrong `typ`, wrong `iss`, wrong `aud`, or missing `sid`, `iat` or `exp` (one test each) → clean 401, logged.
- **AC-37** With the clock moved 16 minutes after login → clean 401, and nothing is logged for it.
- **AC-38** A valid token whose user has since been disabled (database change) → clean 401.
- **AC-39** A valid token whose user has since been deleted → clean 401.
- **AC-40** A valid token for a session past its absolute expiry → clean 401.
- **AC-41** The same request with a valid token → 200, proving the guard lets real users through.
- **AC-42** A test lists every registered route with `@Public()`; the list is exactly login, refresh, logout and health. `GET /api/health` works without a token.

**`/me`, CSRF, logging, leaks**
- **AC-43** `GET /api/auth/me` with a valid token → 200 with exactly `{ id, email, role, status }` from the database (a role changed in the database after login is reflected).
- **AC-44** `POST /api/auth/refresh` and `/logout` with `Sec-Fetch-Site: cross-site`, or with no Fetch Metadata and a foreign `Origin` → 403 `{ "error": string }`; the session is untouched. Same-origin requests (`Sec-Fetch-Site: same-origin`, or a matching `Origin`) work.
- **AC-45** `GET` on refresh or logout → 404 (POST only).
- **AC-46** Login success and failure, reuse, logout, rate-limit hits and rejected tokens each write one security-log line with the fixed fields and the client IP; a successful refresh writes none.
- **AC-47** Across all tests above, the captured log never contains a password, a password hash, an access token, a refresh token value or hash, the cookie header, or a login email.
- **AC-48** Every error body in this spec has exactly one key, `error`, of type string; no response body contains `passwordHash`, `tokenHash` or a stack trace.
- **AC-49** With `TRUST_PROXY=loopback`, rate limits and log lines use the `X-Forwarded-For` client address; without `TRUST_PROXY`, a forged `X-Forwarded-For` header is ignored.

**Portability, dependencies, CI**
- **AC-50** `npm run build`, `lint`, `test`, `test:e2e` and `test:e2e:postgres` pass; the new migration runs on SQLite and Postgres.
- **AC-51** `npm audit` reports no high or critical production finding; anything else is listed in the report. `allowScripts` is unchanged.

## Out of scope
Permissions and the events API (spec 3); user management, password policy for new users, revoking sessions on disable and delete, breached-password checks (spec 4); the frontend, the Vite `xfwd` setting and Web Locks (spec 5b); MFA, password reset, session listing (README next steps); replacing `helmet` with NestJS's built-in headers (not planned).
