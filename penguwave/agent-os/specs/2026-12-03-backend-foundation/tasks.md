# Tasks — Spec 1: Backend foundation

One task = one commit. After every task the backend builds and starts, and `npm run build`, `npm run lint`, `npm test` and `npm run test:e2e` (from T4 on) pass. Commands run in `backend/`. Every test name starts with its AC id.

## Skeleton

- [x] **T1: Scaffold the NestJS project**
  NestJS 12 CLI project in `backend/` (npm, strict TypeScript, ESM, Vitest, oxlint, no git init). `engines.node` `>=26`, `.nvmrc`. Remove the sample controller, service and tests, the Observe and Mau packages, and the generated agent files (D-35 to D-37). Global prefix `/api`, port 3001. Unit tests run with `--passWithNoTests` until T2 adds the first one.
  ACs: AC-1 (partial).
  Verify: `node -v` is 26; `npm run build && npm run lint && npm test && npm run test:e2e` pass; the built app listens and answers under `/api`.
  Commit: `chore: scaffold NestJS backend`

- [x] **T2: Validated configuration and `.env.example`**
  `ConfigModule` with a class-validator schema for every variable in the spec; conditional rules for `sqlite`/`postgres`; error names the variable, never the value. `backend/.env.example` with placeholders and one-line comments.
  Dependencies: `@nestjs/config`, `class-validator`, `class-transformer`.
  ACs: AC-2, AC-27 (partial).
  Verify: unit tests for valid config, `DB_TYPE=mysql`, missing `DB_PATH`, missing Postgres settings; `npm run start` with `DB_TYPE=mysql` exits with a message naming `DB_TYPE`.
  Commit: `feat: load and validate configuration from the environment`

- [x] **T3: JSON logging and the security-log service**
  Built-in `ConsoleLogger` in JSON mode for the whole app. `SecurityLogService` with a typed field list (`event`, `actorId`, `targetId`, `ip`, `result`; `time` added by the service).
  ACs: AC-23, AC-24.
  Verify: unit tests capture output: one parseable JSON line per call; a value with `\n` stays on one line; startup log lines are JSON.
  Commit: `feat: add structured JSON security logging`

## Request pipeline

- [x] **T4: Uniform errors, health endpoint, e2e setup**
  Global exception filter (`APP_FILTER`): HTTP errors keep status and message; anything else → 500 generic, details logged; unknown route → 404 `Not found`. `GET /api/health` → `{ "status": "ok" }`. `test:e2e` script and a helper that boots the real `AppModule`.
  ACs: AC-13, AC-14, AC-19, AC-20 (partial).
  Verify: e2e tests for health, unknown route, and a thrown error from a test-only route (body has no stack; log has details).
  Commit: `feat: return every error in one uniform shape`

- [x] **T5: Strict global validation**
  Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`); validation messages joined into one string. Test-only controller with a small DTO, registered only in e2e tests.
  ACs: AC-15, AC-16, AC-20.
  Verify: e2e — unknown field → 400 naming it; `__proto__` key → 400; wrong type and too-long string → 400 with one string message.
  Commit: `security: reject unknown and invalid request fields`

- [x] **T6: Body size limit and malformed JSON**
  JSON body parser limited to 10 kB; body-parser errors routed through the exception filter (413 `Payload too large`, 400 for malformed JSON).
  ACs: AC-17, AC-18, AC-20.
  Verify: e2e — 11 kB body → 413; `{"a":` → 400 with JSON body, no HTML, no stack trace.
  Commit: `security: limit request body size and handle malformed JSON`

- [x] **T7: Security headers, no caching, no CORS**
  `helmet` defaults, `Cache-Control: no-store` on every response, CORS left disabled.
  Dependency: `helmet`.
  ACs: AC-21, AC-22.
  Verify: e2e — `nosniff`, CSP and `no-store` present, `X-Powered-By` absent; request with a foreign `Origin` gets no `Access-Control-Allow-Origin`.
  Commit: `security: add security headers and disable response caching`

## Data

- [x] **T8: Database module, entities and initial migration**
  TypeORM from config (`synchronize: false`, `migrationsRun: true`). Five entities and one migration written with the schema API (indexes, cascades and the missing FK on `events.userId` as specified). `data/` gitignored.
  Dependencies: `@nestjs/typeorm`, `typeorm`, `better-sqlite3`.
  ACs: AC-3, AC-12.
  Verify: e2e on a fresh temp SQLite file — five tables exist; deleting a user removes their refresh tokens and keeps their events; deleting an event removes its tags. `npm run start` creates `data/penguwave.sqlite`.
  Commit: `feat: add database schema with an initial migration`

- [ ] **T9: Seed permissions and events**
  Bootstrap seed in one transaction, insert-only. Role permissions; events validated record by record (rules in the spec), timestamps normalized to `toISOString()`, tags into `event_tags`.
  ACs: AC-4 (events, tags, permissions), AC-5 (partial), AC-10, AC-11.
  Verify: e2e — 50 events, 151 tag rows, expected permission rows; second start adds nothing; one test per invalid-record case (bad severity, unknown key, invalid IP, invalid tag, missing field) fails startup and writes no event; stored timestamps match the format.
  Commit: `feat: seed role permissions and validated events`

- [ ] **T10: Seed users with argon2id**
  The four D-19 users, created only if missing; password required only on creation, 12-128 characters; argon2id hash.
  Dependency: `argon2`.
  ACs: AC-4 (users), AC-5, AC-6, AC-7, AC-8, AC-9.
  Verify: e2e — users match D-19; hashes start with `$argon2id$` and no test password appears in the database; missing password on first start → startup fails naming the variable; 11 and 129 characters rejected; restart with no passwords succeeds; a role changed directly in the database survives a restart.
  Commit: `feat: seed users with argon2id-hashed passwords from the environment`

## Verification and delivery

- [ ] **T11: Postgres portability check**
  `test:e2e:postgres` script running the same e2e suite with `DB_TYPE=postgres` against a local, disposable test database.
  Dependency: `pg`.
  ACs: AC-25.
  Verify: the suite passes on Postgres. If it cannot run, record why in the spec report and the README note (D-1).
  Commit: `test: run the e2e suite against Postgres`

- [ ] **T12: Audit and acceptance report**
  `npm audit`; fix or list findings. Check AC-1 to AC-27, and write the pass/fail report into this spec folder (`report.md`). Confirm `git status` shows no `.env` or database file.
  ACs: AC-26, AC-27, and the final check of all.
  Verify: `npm audit` output and the full command set, pasted into the report.
  Commit: `docs: add spec 1 acceptance report`
