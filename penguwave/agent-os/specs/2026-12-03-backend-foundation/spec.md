# Spec 1 — Backend foundation

Shape: `shape.md`. Standards: `security.md`, `backend.md`, `testing.md`, `tech-stack.md`.

## Goal
A runnable NestJS backend that stores users, permissions, events and refresh tokens persistently, seeds them safely on every start, and puts every request through one security pipeline (body limit, strict validation, security headers, uniform errors). It exposes only a public health check; later specs add the real endpoints on top of this pipeline without changing it.

## Requirements traced
| ID | How this spec satisfies it |
|---|---|
| A-0.1 | NestJS backend in `backend/`, started with `npm run start` |
| A-6.1, B-6.2 | Users and events live in a database file (SQLite) or Postgres; data survives restarts (AC-5) |
| C-3.3 | One global exception filter: every error is `{ "error": string }` with the contract's status codes plus documented 413 (AC-15 to AC-21) |
| B-4.5 | Events served from our own storage, seeded from `mock_events.json` (AC-4) |

## Design

### Request pipeline (in order)
1. JSON body parser, limit 10 kB (D-27).
2. `helmet` defaults, plus `Cache-Control: no-store` on every response (API data must not be cached by browsers or proxies; OWASP REST Security Cheat Sheet).
3. Global prefix `/api`. No CORS (D-10).
4. Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`).
5. Controller → service → repository.
6. Global exception filter (`APP_FILTER`) catches everything, including body-parser errors, and writes `{ "error": string }`.

### Modules
- `config` — `ConfigModule` with a class-validator schema; app does not start on invalid config.
- `database` — the only place that knows the database type. TypeORM options from config, `synchronize: false`, `migrationsRun: true` (D-31).
- `seed` — runs after migrations on application bootstrap, inside one transaction (D-26).
- `common` — exception filter, security-log service (D-30).
- `health` — `GET /api/health` → `{ "status": "ok" }` (D-25).

### Configuration (`backend/.env.example`)
| Variable | Rule |
|---|---|
| `PORT` | integer 1-65535, default 3001 |
| `DB_TYPE` | `sqlite` or `postgres`, required |
| `DB_PATH` | SQLite file path, required when `sqlite` (default suggestion `data/penguwave.sqlite`, gitignored) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | required when `postgres` |
| `SEED_EVENTS_FILE` | path to the events JSON, default `../frontend/data/mock_events.json`; the file moves into `backend/` in spec 5b (D-33, D-38) |
| `SEED_ADMIN_PASSWORD`, `SEED_ANALYST_PASSWORD`, `SEED_VIEWER_PASSWORD`, `SEED_DISABLED_PASSWORD` | optional in config; required by the seed only when it creates that user, 12-128 characters (D-17, D-26) |

Secrets have no defaults. Error messages name the variable, never its value.

### Data model (one initial migration, TypeORM schema API)
All ids and enums are strings; all timestamps are `toISOString()` strings (D-28).

- **users** — `id` PK, `email` unique (lowercase, ≤ 254), `passwordHash`, `role` (`admin|analyst|viewer`), `status` (`active|disabled`), `createdAt`, `updatedAt`.
- **role_permissions** — PK (`role`, `permission`). Seeded: admin → `users:manage`, `events:read:all`; analyst, viewer → `events:read:own` (D-6, D-8).
- **events** — `id` PK, `userId` (indexed, no foreign key, D-20), `timestamp` (indexed), `severity` (`HIGH|MEDIUM|LOW`), `title`, `description`, `assetHostname`, `assetIp`, `sourceIp`.
- **event_tags** — PK (`eventId`, `tag`), index on `tag`, FK `eventId` → events, cascade delete (D-29).
- **refresh_tokens** — `id` PK, `userId` FK → users cascade delete, `familyId`, `tokenHash` unique, `expiresAt`, `revokedAt` nullable, `createdAt`.

### Seed (insert-only, one transaction)
- **Events:** each record is validated before anything is written: exactly the ten known keys; `id` ≤ 64; `title` ≤ 200; `description` ≤ 5000; `assetHostname` ≤ 253; `assetIp` and `sourceIp` valid IPs or the word `unknown` (D-44); `severity` in the enum; `timestamp` valid ISO-8601 (stored normalized); `tags` ≤ 20, each matching `^[a-z0-9-]{1,50}$`; `userId` ≤ 64. One invalid record fails the whole seed and nothing is written. Events whose id exists are skipped.
- **Users:** the four users of D-19, created only if their id does not exist, with argon2id hashes (D-22).
- **Permissions:** missing rows inserted.

### Security logging
`SecurityLogService.log({ event, actorId, targetId, ip, result })` writes one JSON line through the built-in `ConsoleLogger` in JSON mode (D-30). The parameter type allows only these fields, so a password or token cannot be passed by mistake. Spec 1 provides the service; specs 2-4 call it.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| Oversized body | 10 kB JSON limit → 413 | `main.ts` body parser, exception filter |
| Malformed JSON returns an HTML error page with a stack trace | Body-parser errors go through the exception filter | Exception filter |
| Mass assignment, prototype pollution via extra keys | Unknown fields → 400 | Global `ValidationPipe` |
| Internal details in errors | Non-HTTP errors → generic 500; details logged only | Exception filter |
| SQL injection | Repositories and bound parameters only; no raw SQL | `database`, all services (code review + lint) |
| Hostile or malformed seed data | Strict per-record validation, all-or-nothing transaction | `seed` |
| Weak or leaked seed passwords | 12-128 characters; leaked samples are all shorter (D-32) | `seed` |
| Plain-text passwords at rest | argon2id hash only | `seed` |
| Secrets in the repository | `.env` and database files gitignored; `.env.example` placeholders only | `.gitignore`, review |
| Misconfiguration starts an insecure app | Config validated at startup, fail fast | `config` |
| Log forging, secrets in logs | JSON-encoded fields; typed field list | `SecurityLogService` |
| Fingerprinting, sniffing, framing, caching | `helmet` defaults, `Cache-Control: no-store` | `main.ts` |
| Cross-origin reads | CORS not enabled | `main.ts` |
| Health check leaks internals | Fixed body `{ "status": "ok" }` | `health` |

## Acceptance criteria
Test names start with the AC id (`testing.md`).

**Startup and configuration**
- **AC-1** `npm run build`, `npm run lint`, `npm test` and `npm run test:e2e` pass on Node.js 26; `package.json` declares `engines.node` `>=26` (D-35).
- **AC-2** With an invalid config value (e.g. `DB_TYPE=mysql`) or a missing required one, the app does not start, and the error names the variable without printing any value.
- **AC-3** On first start against an empty database, the migration creates all five tables; `synchronize` is off.

**Seed and persistence**
- **AC-4** After first start: 50 events, 151 `event_tags` rows, 4 users matching D-19 (ids, emails, roles, statuses), and the role permissions above.
- **AC-5** A second start adds no rows, and a change made to a seeded user in the database is still there afterwards (insert-only, data survives restart).
- **AC-6** Every stored password is an argon2id hash (`$argon2id$` prefix); no seed password appears anywhere in the database.
- **AC-7** If a seed password is missing when its user must be created, startup fails with a message naming the variable.
- **AC-8** A seed password of 11 characters or of 129 characters is rejected (covers the leaked samples, D-32).
- **AC-9** When all users already exist, startup succeeds with no seed passwords set.
- **AC-10** An events file with one invalid record (bad severity, unknown key, invalid IP, invalid tag, missing field — one test each) fails startup with a clear message, and no event is written.
- **AC-11** Stored timestamps match the `toISOString()` format (`2025-02-18T14:32:01.000Z`).
- **AC-12** Deleting a user row deletes their refresh tokens but keeps their events (D-20); deleting an event deletes its tags.

**Request pipeline**
- **AC-13** `GET /api/health` → 200 with body exactly `{ "status": "ok" }`, without authentication.
- **AC-14** `GET /api/does-not-exist` → 404 `{ "error": "Not found" }`.
- **AC-15** A body with an unknown field → 400 `{ "error": string }` naming the field.
- **AC-16** A body with a wrong type or a too-long string → 400 with a single string message.
- **AC-17** Malformed JSON → 400 `{ "error": string }`, with no HTML and no stack trace.
- **AC-18** A JSON body over 10 kB → 413 `{ "error": "Payload too large" }`.
- **AC-19** An unexpected exception → 500 `{ "error": "Internal server error" }`; the response has no stack trace; the details appear in the log.
- **AC-20** In every error test above, the body has exactly one key, `error`, of type string.
- **AC-21** Responses include `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` and a `Content-Security-Policy`, and do not include `X-Powered-By`.
- **AC-22** A request with an `Origin` header from another site gets no `Access-Control-Allow-Origin` header.

**Logging**
- **AC-23** `SecurityLogService` writes exactly one valid JSON line per call with `time`, `event`, `actorId`, `targetId`, `ip`, `result`; a value containing a newline stays on that one line.
- **AC-24** Application log output is JSON lines.

**Portability, dependencies, repository**
- **AC-25** The e2e suite passes with `DB_TYPE=postgres` against a local Postgres. If that cannot be run, the README says portability is designed for but not verified (D-1).
- **AC-26** `npm audit` reports no unresolved high or critical findings; anything else is listed in the spec's final report.
- **AC-27** `backend/.env.example` lists every variable above with placeholders only; `git status` shows no `.env` or database file after a full run.

## Out of scope
Authentication endpoints, guards and rate limiting (spec 2); events API and tag filter (spec 3); user management (spec 4); frontend changes (specs 5a and 5b); full README and one-command start of both apps (spec 6).
