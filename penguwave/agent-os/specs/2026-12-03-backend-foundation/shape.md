# Shape: Spec 1 — Backend foundation

## Summary
A NestJS backend in `backend/`, listening on port 3001 under `/api`. Settings come from environment variables and are validated at startup. On every start, migrations run and an insert-only seed loads the 50 mock events, the role permissions and the four seed users (D-19). Every request passes the same security pipeline: body size limit, validation that rejects unknown fields, security headers, and one uniform error shape. A security logger writes JSON lines for later specs to use. The only endpoint is a public health check. The test suite also runs once against Postgres to check portability (D-1).

## Requirements covered
A-0.1, A-6.1, B-6.2, C-3.3, B-4.5.
Decisions served: D-1, D-7, D-9, D-19, D-20, D-21, and new D-22 to D-32.

## Out of scope (later specs)
- Login, refresh, logout, me; password verification and the dummy hash; JWT; auth guard; rate limiting (spec 2).
- Permission guard, scope function, events endpoints, tag filter endpoint (spec 3).
- User management endpoints (spec 4).
- Any frontend change (specs 5a and 5b). README beyond what spec 1 needs to run (spec 6).

## Attacker-controlled input
- Request bodies, query strings, headers and cookies on any endpoint.
- The content of `frontend/data/mock_events.json` (event text often quotes attacker content).
- Any string that later reaches a log line.

## Threats and planned mitigations
| Threat | Mitigation |
|---|---|
| Oversized or deeply nested body exhausts the server | Global 10 kB JSON limit, 413 in the uniform error shape (D-27) |
| Extra fields (`"role": "admin"`, `__proto__`) for mass assignment | Global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted` (D-1) |
| Errors leak stack traces or database messages | One exception filter; non-HTTP errors become a generic 500 (`backend.md`) |
| Malformed or hostile mock data | Seed validates every event (fields, severity enum, lengths, IPs, tag format) and fails clearly; text is stored as is, rendering is protected in spec 5a (D-18) |
| Weak or leaked seed passwords | Seed requires 12-128 characters (D-17). The three leaked sample passwords are all shorter than 12, so they are rejected by the same rule; no denylist (D-9, D-26, D-32) |
| Forged log lines | Logged values are JSON fields, never concatenated (D-21, D-30) |
| Server fingerprinting, MIME sniffing, framing | `helmet` defaults; `X-Powered-By` removed |
| Health endpoint discloses internals | Returns only `{ "status": "ok" }` (D-25) |
| Cross-origin reads | CORS not enabled; single origin through the Vite proxy (D-10) |
| Secrets in the repository | Only `backend/.env.example` with placeholders is committed (D-9, D-23) |

## Decisions made in this shape
Approved by the user on 2026-12-03, recorded in `agent-os/product/decisions.md`:
- **D-22** Seed hashes passwords with argon2id in spec 1; verify and dummy hash stay in spec 2.
- **D-23** Each spec adds its own variables to `backend/.env.example`.
- **D-24** Node.js 22 LTS instead of 18+.
- **D-25** Public `GET /api/health`; a test-only controller exercises the pipeline.
- **D-26** Seed is insert-only; passwords required only when a user is created.
- **D-27** JSON body limit of 10 kB.
- **D-28** Timestamps stored as ISO-8601 UTC strings.
- **D-29** Event tags in a separate `event_tags` table; a tag filter is added to the events API in spec 3.
- **D-30** Security logging through NestJS's built-in JSON logger.
- **D-31** Migrations and seed run automatically on every start.
- **D-32** Leaked sample passwords are blocked by the length rule, not a denylist.

## Defaults (no separate decision)
- SQLite driver: `better-sqlite3` (maintained, supported by TypeORM, no legacy build chain).
- `role_permissions (role, permission)` with a composite primary key; no `roles` table.
- `events.userId` has no foreign key, so events survive user deletion (D-20).
- `event_tags.eventId` and `refresh_tokens.userId` are foreign keys with cascade delete.
- `refresh_tokens`: `id, userId, familyId, tokenHash, expiresAt, revokedAt, createdAt`. Spec 2 may extend it with a migration.
- Seeded permissions: admin → `users:manage`, `events:read:all`; analyst and viewer → `events:read:own` (D-6, D-8).

## New dependencies
| Package | Why |
|---|---|
| `@nestjs/config` | Validated configuration from the environment (framework module) |
| `@nestjs/typeorm`, `typeorm` | ORM with parameterized queries (D-1) |
| `better-sqlite3` | SQLite driver |
| `pg` | Postgres driver for the portability check (D-1) |
| `class-validator`, `class-transformer` | DTO validation through `ValidationPipe` |
| `helmet` | Security headers, recommended by the NestJS docs |
| `argon2` | Password hashing in the seed (D-17, D-22) |
