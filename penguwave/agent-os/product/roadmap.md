# Roadmap

Specs in build order. Each one ends with a runnable system and builds on the previous one. Do not build parts of a later spec early. The one exception is spec 5a, which needs no new API and may run in parallel with specs 2 to 4 (D-38).

Already done: requirements, API spec, decisions D-1 to D-21, threat model (`docs/threat-model.md`). Decisions D-22 to D-33 came from shaping spec 1; D-35 to D-37 from starting its first task and moved a few items between specs.

| # | Spec | Scope | Requirements | Decisions |
|---|------|-------|--------------|-----------|
| 1 | Backend foundation | NestJS project in `backend/` (NestJS 12, Node 26); config from env with `.env.example`; SQLite + TypeORM; entities (users, role permissions, events, event tags, refresh tokens); insert-only seed run on start (events + 4 users, argon2id-hashed passwords); public health endpoint; global validation rejecting unknown fields; uniform error format; security headers; body size limit; structured security logging; test setup; database portability check against Postgres (D-1) | A-0.1, A-6.1, B-6.2, C-3.3, B-4.5 | D-1, D-7, D-9, D-19, D-20, D-21, D-22 to D-33, D-35 to D-37 |
| 2 | Authentication | login, refresh, logout, me; argon2id verify + dummy hash; JWT hardening; refresh rotation and reuse detection; auth rate limiting; deny-by-default auth guard; disabled users rejected | A-2.1-2.3, B-2.4, C-2.5 | D-2, D-3, D-4, D-14, D-15, D-17 |
| 3 | Authorization and events API | permission guard; single scope function; `GET /api/events` with filters (incl. tag, D-29) and pagination; `GET /api/events/:id` with 404 for others' events | A-4.1, C-4.3, C-4.4, A-5.1, A-5.2 | D-5, D-6, D-11, D-13, D-29 |
| 4 | User management API | users CRUD; safety rules; token revocation on disable/delete; 409 conflicts | C-5.4, C-5.5, B-5.6 | D-15, D-20 |
| 5a | Frontend review, fixes and base components (parallel with 2-4, D-38) | Code review against `frontend.md` first, new findings numbered from K22 (D-34); fixes that need no API, one commit each (at least K4, K5, K8, K16, K18, K19, K20; final list in the shape): plain-text descriptions, relative `/api` base path and Vite proxy, remove the banner; base component library with variants and tokens in `src/components/ui/` (D-39), plain CSS and CSS Modules (D-40), component tests instead of Storybook (D-41). Still runs on the mock data | B-8.1, B-8.2, F2, F10, F11 | D-10, D-16, D-18, D-34, D-38 to D-41 |
| 5b | Frontend integration (after 4) | State-management approach decided in the shape (B-8.2); in-memory token, refresh on load, route guard, logout; events and users pages from the API, rebuilt on the base components; edit role/status; remaining K1-K21 and K22+ findings (one commit each); move `mock_events.json` into `backend/` (D-33) | A-3.2, A-4.2, B-3.4, B-8.2, A-2.3, F1-F11 | D-3, D-33, D-38, D-39 |
| 6 | Documentation and delivery | README (run, authentication, authorization, secure production deployment); one-command run; check `.env.example` is complete (D-23); dependency updates (K13); root README | A-7.1-7.4, A-D1-D4 | — |

Every spec carries its own tests, including negative authorization cases; there is no separate testing spec.
