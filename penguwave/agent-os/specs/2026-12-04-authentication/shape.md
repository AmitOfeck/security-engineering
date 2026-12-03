# Shape: Spec 2 — Authentication

Status: approved by the user on 2026-12-04. Q1-Q5 answered with the recommended option; recorded as D-60 to D-64. The folded recommendations are D-65 to D-71.

## Summary
Users log in with email and password and get a 15-minute access token (JWT) in the response body and a rotating refresh token in an `httpOnly` cookie scoped to `/api/auth` (D-3). `POST /api/auth/refresh` exchanges the cookie for a new access token and a new cookie; reuse of an old refresh token revokes the whole session. `POST /api/auth/logout` ends the session. `GET /api/auth/me` returns the current user. One global guard requires a valid access token on every route unless the route is marked `@Public()`. Login, refresh and logout are rate limited. Disabled users cannot log in, refresh or use an existing access token.

## Requirements covered
A-2.1, A-2.2 and A-2.3 (server side), B-2.4, C-2.5. Also C-3.3 (401 and 429 in the uniform error shape), C-5.5 (no hash in `/me`), B-8.3.
Decisions served: D-2, D-3, D-4, D-14, D-15 (login part), D-17, D-21, D-22; constraints from D-10, D-23, D-43, D-51, D-59.
Threat-model rows: No real login, Stolen session, Password guessing, Leaked secrets.

## Out of scope (later specs)
- Permission guard, scope function, events API (spec 3). Spec 2's guard only authenticates; it loads the user so spec 3 can read permissions.
- User management, revoking tokens on disable and delete, password policy for new users (spec 4).
- Any frontend change, including the Vite proxy and the login gate (spec 5b).
- MFA, password reset, session listing (threat model "Out of scope"; README next steps).

## Builds on spec 1 (changed, not rebuilt)
| File | Change |
|---|---|
| `app.module.ts` | Global auth guard and throttler; `AuthModule` |
| `app.setup.ts` | Built-in CSRF protection; `trust proxy` from config |
| `config/environment.ts`, `.env.example` | `JWT_SECRET`, `TRUST_PROXY` |
| `auth/password.ts` | `verifyPassword` and the dummy hash |
| `health/health.controller.ts` | `@Public()` |
| `common/security-log.service.ts` | New event names |
| `test/setup-env.ts`, `test/test-app.ts` | Random test-only secret; same CSRF and proxy setup as production |
| New migration | One column on `refresh_tokens` (the session's absolute expiry) |

Everything else is new: `auth/` controller, service, guard, decorators, DTOs, and e2e tests.

## Attacker-controlled input
Request bodies (email, password), the `Authorization` header and the JWT inside it (header, payload, signature), the refresh cookie, `Origin`, `Sec-Fetch-Site` and `X-Forwarded-For` headers, and request timing and volume.

## Threats and planned mitigations
| Threat | Mitigation |
|---|---|
| Password guessing and credential stuffing | Rate limits per IP, per IP+email and per email (Q4); slow argon2id hash; no account-existence hints |
| User enumeration by message or timing | One 401 message for unknown email, wrong password and disabled user; unknown email verifies against a dummy hash with the same parameters (≈20 ms either way, measured); disabled user is rejected only after a full verify |
| Forged access token (`alg: none`, HS/RS confusion, wrong secret) | HS256 pinned on sign and verify; `typ`, `iss`, `aud`, `exp`, `iat` required and checked |
| Stolen access token | 15 minutes, memory only (5b); tied to its session, so logout and reuse detection kill it (Q5) |
| Stolen refresh token | `httpOnly`, `Secure`, `SameSite=Strict`, `__Secure-` prefix, `Path=/api/auth`; stored as SHA-256; rotated on every use; reuse revokes the session and is logged |
| Endless sessions | Idle and absolute limits on the server, not only cookie expiry (Q2) |
| CSRF on refresh and logout (cookie-authenticated) | `SameSite=Strict` plus NestJS's built-in `enableCsrfProtection()` (Fetch Metadata with `Origin` fallback); POST only |
| Disabled or deleted user keeps access | The guard loads the user on every request and rejects missing or disabled users; refresh does the same |
| Weak or leaked signing secret | Required, at least 32 random bytes, validated at startup; test runs use a random per-run value; never logged |
| Secrets in logs or responses | Typed security-log fields only; responses mapped explicitly; tests assert no password, hash, token or cookie in body or log |
| Memory exhaustion through argon2 (64 MiB per verify) | Rate limits run before the hash; password max 128 characters |
| Rate limit bypass or self-DoS behind a proxy | `trust proxy` set explicitly from config, never `true` |
| Targeted lockout of a real user | No hard account lock; the per-email limit is high (NIST ≤ 100) and short-lived; the strict limit is per IP+email (Q4) |
| Race between two tabs refreshing | Strict server, coordinated client (Q3) |

## Sources checked (2026-12-04)
OWASP Cheat Sheets (Authentication, Password Storage, Session Management, JSON Web Token, Credential Stuffing Prevention, CSRF Prevention); OWASP ASVS 5.0.0 (V3.3, V3.5, V6, V7, V9, Appendix C); NIST SP 800-63B-4 (Aug 2025); RFC 8725; RFC 9700; draft-ietf-httpbis-rfc6265bis-22; NestJS 12.6 docs and type definitions; npm registry. Section numbers are in the spec.

### Where sources disagree with our decisions
1. **Password length (D-17: 12).** NIST 800-63B-4 §3.1.1.2: at least 15 when the password is the only factor; OWASP Authentication Cheat Sheet calls shorter than 15 weak without MFA. → Q1.
2. **Logout (D-3).** ASVS 7.4.1 (L1) and NIST §5.1 expect logout to invalidate the session on the server; a stateless JWT stays valid up to 15 minutes. → Q5.
3. **Session limits (D-3 sets none).** NIST AAL2: ≤ 24 h overall, ≤ 1 h inactivity; OWASP Session Management: 4-8 h absolute for an office app; ASVS 7.3.1/7.3.2 require both to be set and documented. → Q2.
4. **CSRF (D-3, D-10 rely on `SameSite=Strict`).** OWASP and ASVS 3.5.1 (L1): `SameSite` is defense in depth; also check origin. → folded into the recommendation (built-in, no dependency).
5. **Cookie prefix (D-3 names none).** ASVS 3.3.1 (L1) requires `__Secure-` or `__Host-`; NIST prefers `__Host-` with `Path=/`, which conflicts with D-3's `Path=/api/auth`. → folded: `__Secure-` keeps the path.
6. **JWT claims (D-3: `exp`, `iat`).** RFC 8725 §3.8, §3.9, §3.11 and ASVS 9.2.2/9.2.3: also `iss`, `aud`, explicit `typ`. → folded.
7. **Breached and common password check.** ASVS 6.2.4 (L1) and NIST require a blocklist; D-17 and D-32 leave it to production. Not part of login; noted for spec 4, where passwords are created.
8. **MFA.** ASVS 6.3.3 (L2) expects it; the threat model puts it out of scope. Documented only.
9. **Concurrent refresh.** RFC 9700 §4.14.2 says nothing about races or grace periods; our handling is our own decision. → Q3.

### Checked and fine
- argon2 0.45.2 defaults (m = 64 MiB, t = 3, p = 4) exceed the OWASP minimum (19 MiB, t = 2) and ASVS Appendix C (46 MiB, t = 1). Measured on Node 26.13.1: verify ≈ 20 ms, dummy verify ≈ 23 ms, 128-character verify ≈ 21 ms.
- `__Secure-`, `__Host-` and plain `Secure` cookies are accepted on `http://localhost` by Chromium 156 (tested in this session; a 2023 report said otherwise) and by Firefox. Safari added loopback support in WebKit in April 2026; not tested here.
- `Path=/api/auth` scoping: the cookie reached `/api/auth/refresh` and not `/other` (same test).

## Recommendations folded into the shape (no separate question)
Each becomes its own D-n entry when recorded.
- **Libraries:** `@nestjs/jwt` 12.0.5 for signing and verifying, and our own small guard with a `@Public()` decorator, as the NestJS authentication docs used to show. Not Passport (an extra layer for one strategy). Not the new official `@nestjs/authentication` 0.1.8: first released 2026-09-29, still 0.x, hashes with scrypt instead of argon2id (D-17), and covers far more than we need (TOTP, OIDC, magic links); D-2 says we implement authentication ourselves.
- **Rate limiting:** `@nestjs/throttler` 6.8.0, in-memory storage (one instance; Redis in production, README).
- **Cookies:** NestJS 12.6's built-in cookie support (`setCookie`, `@Cookies()`); no `cookie-parser`. Cookie name `__Secure-refresh_token`, `HttpOnly`, `Secure` always (no flag to turn it off), `SameSite=Strict`, `Path=/api/auth`, `Max-Age` = the token's remaining lifetime. Cleared on logout and on any refresh failure.
- **CSRF:** `app.enableCsrfProtection()` (built into NestJS 12.6, Fetch Metadata with `Origin`/`Host` fallback) for the whole API, plus `SameSite=Strict`. Works behind the Vite proxy because it keeps the `Host` header.
- **Access token:** HS256, header `typ: at+jwt`; claims `sub` (user id), `sid` (session = refresh family id), `iss: penguwave`, `aud: penguwave-api`, `iat`, `exp` (15 min). Verify pins `algorithms: ['HS256']`, `issuer`, `audience`, and checks `typ` explicitly. The token carries no role or status.
- **`JWT_SECRET`:** required, base64, at least 32 bytes after decoding; the error names the variable only. `.env.example` shows how to generate one (`openssl rand -base64 32`). Tests generate a random one per run, so CI needs no secrets.
- **`TRUST_PROXY`:** optional; `loopback` or a hop count, never `true`. Default: not set (`req.ip` is the socket address). Spec 5b sets `xfwd: true` on the Vite proxy so per-IP limits see the real client in development.
- **Refresh token:** 32 random bytes (base64url) from `crypto.randomBytes`; SHA-256 stored; lookup by hash. Rotation sets `revokedAt` on the old token and inserts the successor in the same family, in one transaction.
- **Reuse:** a presented token that is already revoked → revoke every token in its family, log `auth.refresh_reuse` (failure), 401, clear cookie.
- **Concurrent sessions:** unlimited per user (one family per login), documented as ASVS 7.1.2 asks.
- **`GET /api/auth/me`:** `{ id, email, role, status }`, mapped from the user loaded by the guard; never the entity.
- **Login DTO:** `email` (valid email, ≤ 254, lowercased before lookup, D-4) and `password` (string, 1-128). Length policy is not checked at login, only at creation (spec 4).
- **Security log events:** existing `auth.login` (success/failure), `auth.refresh_reuse`; new `auth.logout`, `auth.rate_limited`, and `auth.token_rejected` for a token with a bad signature, algorithm, type or claims (not for a missing or expired one, which is routine). Successful refreshes are not logged (one every 15 minutes per user would bury the signal).
- **429:** `{ "error": "Too many requests" }` with `Retry-After`; identical whether the email exists.
- **Cleanup:** on every successful login, delete refresh tokens whose session has passed its absolute expiry. Revoked tokens are kept until then, because reuse detection needs them. No scheduler dependency.

## Questions for the user
**Q1. Minimum password length.**
- A. Keep 12 (D-17). Fewer changes; below NIST 800-63B-4 for password-only login.
- B. **Raise to 15 (recommended).** Matches NIST -4 and OWASP for single-factor login. Changes D-17 and spec 1's seed rule (`environment.ts`, AC-8 test values 14/129). Test seed passwords are already 18-21 characters. The leaked samples stay blocked (D-32).
Login itself never checks length beyond the 128 maximum.

**Q2. Session lifetimes (refresh token).**
- A. **Idle 1 hour, absolute 8 hours (recommended).** Idle matches NIST AAL2; absolute is one working day (OWASP 4-8 h) and well under NIST's 24 h. An active user refreshes every 15 minutes, so idle expiry only hits someone who left.
- B. Idle 1 hour, absolute 24 hours (NIST AAL2 maximum).
- C. No idle limit, absolute 7 days (convenient, weak for a security tool).
How: each refresh token expires at `min(now + idle, sessionExpiresAt)`; `sessionExpiresAt` is set at login and copied on rotation (new column, one migration). The server checks both; the cookie lifetime only mirrors them (NIST says cookie expiry must not be relied on).

**Q3. Two tabs refreshing at the same moment.** Both send the same cookie; the second request looks like reuse and would revoke the session.
- A. **Strict server, coordinated client (recommended).** The server stays strict: any reuse revokes the session. Spec 5b serializes refresh across tabs with the browser's Web Locks API (`navigator.locks`); because the cookie jar is shared, the waiting tab sends the new cookie. Reuse detection is not weakened. Residual risk: if a refresh response is lost on the network, the next refresh logs the user out (fails safe).
- B. Grace window on the server: an old token reused within ~10 seconds of its rotation gets a new sibling token instead of a revocation. Survives any client; weakens detection inside the window, and needs extra state per token.
- C. Strict server, no client coordination: opening two tabs at once can log the user out.

**Q4. Rate limits on authentication.**
- A. **Three limits (recommended).** Per IP on login, refresh and logout: 20 requests per minute. On login per IP+email: 5 attempts per 15 minutes (stops guessing from one source without letting others lock you out). On login per email from all IPs: 100 per hour (NIST's ceiling of 100 failures; the only lever for a targeted lockout, it costs an attacker 100 requests an hour and is logged). Blocked requests get 429 for the rest of the window. No permanent lock.
- B. Per IP only (simplest; does nothing against distributed guessing, and behind a misconfigured proxy every user shares one IP).
- C. Per-account failure counter in the database with lockout (the classic approach; needs a migration and makes targeted lockout easy).
The throttler counts attempts, not failures; at these numbers a real user never notices.

**Q5. What logout does to the access token.**
- A. **Tie the access token to its session (recommended).** The token carries `sid` (the refresh family id). The guard, which already loads the user on every request (D-3), also checks that the session is not revoked: one indexed lookup. Logout, reuse detection and (in spec 4) disabling a user then end access immediately, as ASVS 7.4.1 and NIST expect.
- B. Keep the access token stateless; it stays valid up to 15 minutes after logout. Documented as accepted residual risk.

## New dependencies
| Package | Why |
|---|---|
| `@nestjs/jwt` 12.0.5 | Official NestJS JWT module (wraps `jsonwebtoken` 9.0.3); ESM, Nest 12 |
| `@nestjs/throttler` 6.8.0 | Official NestJS rate limiting; Nest 12 |

Neither has an install script, so `allowScripts` (D-43) does not change.

## Documentation gaps found while shaping
1. The prompt asked for one commit per task; D-59 says per task group. Resolved by the user: per task group.
2. No document addresses the client IP behind the Vite proxy or a production reverse proxy (`trust proxy`).
3. `SecurityEventName` has no logout, rate-limit or rejected-token events; D-21 does not say whether a 401 is logged.
4. The api-spec does not define the 429 body.
5. D-3 sets no refresh-token lifetimes; D-14 sets no rate-limit thresholds.
6. The `refresh_tokens` schema has no session expiry column.
7. `requirements.md` ends with "D-1 to D-59", which goes stale with every spec.
8. D-3 and D-17 predate NIST 800-63B-4 and ASVS 5.0 on password length, logout, cookie prefix, CSRF and JWT claims (listed above).
9. NestJS 12.6 now has built-in security headers (`useSecurityHeaders`) that could replace `helmet` from spec 1; out of scope here.
