# Testing Standard

Tests prove the acceptance criteria of each spec, especially the negative ones. Sources: NestJS testing documentation, OWASP ASVS 5.0 (used as a checklist of what to test, not as a certification target).

## Tools and layout
- Vitest and supertest (D-36). Mocks use `vi.fn()`.
- Unit tests sit next to the code as `*.spec.ts`. End-to-end tests live in `backend/test/` as `*.e2e-spec.ts`.
- Commands: `npm run build`, `npm run lint`, `npm test`, `npm run test:e2e`. All must pass before every commit. CI runs them, plus the Postgres suite and `npm audit`, on every pull request (D-51).

## What to test
- Every acceptance criterion has at least one test. The test name starts with its id, e.g. `it('AC-4: rejects unknown body fields with 400')`.
- Negative cases are required wherever they apply: no token, invalid or expired token, reused refresh token, wrong permission, another user's data, invalid input, unknown fields, oversized body.
- Leak checks: error bodies are exactly `{ "error": string }`; no response contains a password, password hash, token hash or stack trace.
- Security logging: tests capture the log output and assert both that the expected event is logged and that no secret appears in it.
- Prefer end-to-end tests through HTTP for security behavior, because they exercise the real guards, pipes and filters. Use unit tests for pure logic.

## Authentication tests
- Get real tokens through the login endpoint. Build forged tokens (wrong secret, `alg: none`, wrong `typ` or `aud`, missing `exp`) by hand inside the test, never by weakening the app.
- Control time with `vi.setSystemTime()` (fake `Date` only) to expire tokens and sessions. Never wait in real time.
- Read `Set-Cookie` from the response and send it back with supertest. Assert every attribute (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path`, `Max-Age`), and that clearing sends an expired cookie.
- Every authentication test that captures the log also asserts that no password, hash, token or cookie value appears in it.
- Rate-limit tests use the real limits. The test environment trusts the loopback proxy (`TRUST_PROXY=loopback`), so each simulated client gets its own `X-Forwarded-For` address; tests that are not about rate limits use a fresh address per login so they never hit a limit. Each test file boots its own app, so counters start empty.

## Authorization tests
- A matrix of role × endpoint, written with `it.each`, using real tokens from login for every seed role (admin, analyst, viewer) plus the disabled user. Each cell asserts the status and the whole body.
- Another user's object by id is compared with a missing id: same status, same body.
- Every filter, paging and count is checked against a direct database count of what the caller may see. For each one, a value that matches only another user's objects returns nothing and a `total` of 0.
- Changes made directly in the database (a user's role, a `role_permissions` row) are visible on the very next request.
- A test lists every route with what it requires (public, `@Authenticated()` or the permissions); a new route fails it until the list is updated on purpose.
- The scope function has unit tests for each permission combination. The report records a manual mutation check: removing the scope condition must fail the e2e tests.
- For admin endpoints, the matrix also covers a non-admin sending an invalid body or an unknown id: the answer is still 403, so nothing about the objects leaks.
- Write endpoints are tested with every field the caller may not set (server-owned fields, fields of another operation): 400, and the database row is unchanged afterwards.

## Business rules and races
- Rules that protect the system (self-actions, the last active admin) get a test for each path that could break them.
- A rule that must hold under concurrency gets a real parallel test: the competing requests are sent together with `Promise.all` through HTTP, and the test asserts the invariant in the database (for example, at least one active admin remains), not only the status codes. It runs on SQLite and Postgres (D-95).
- A uniqueness race (two creates with the same value at once) ends with exactly one 201 and one 409, never a 500.

## Logging tests
- Every test that captures the log asserts that no secret appears in it, including the passwords the test itself sent in a request body.

## Black-box QA
- After a spec's tasks are done, `/qa-feature` checks it against the built app over real HTTP, with a plan written from the documents only (D-89). The report is `qa-report.md` in the spec folder.
- Every QA finding that gets fixed comes with an e2e test that would have caught it.

## Test data and isolation
- End-to-end tests boot the real `AppModule` against a fresh temporary database, run migrations and the seed, and use test-only passwords set in the test setup. Real `.env` values are never used.
- Do not mock the database or the security pipeline in end-to-end tests.
- Tests do not depend on each other or on their order. No `.only` or `.skip` is committed.
- On Postgres, all the apps in one test file share one database. A test removes the rows it added (users, events) and restores rows it changed, so a later test still sees the seed (spec 3 report).

## Database portability
- The same suite runs against Postgres by setting the database environment variables (D-1). The command is documented in the README.

## Frontend tests
- Vitest, React Testing Library, `user-event` and `jest-dom` in jsdom (D-49). Tests live in a `tests/` folder beside the code they check, as `*.spec.ts(x)` (D-118); names start with the AC id.
- Query elements the way a user finds them: by role and accessible name first, then label, then text. No test ids unless nothing else works.
- The API is mocked at one level only: the global `fetch`, through the helper in `src/test/` (D-108). The API client, the query client, the router and the auth provider are real. Every request a test does not expect fails the test.
- Page access is a matrix of role × page, written with `it.each`, for admin, analyst, viewer and a signed-out visitor: what is shown, what is hidden, and what happens when the API answers 401 or 403.
- Every data view has tests for its loading, empty and error states.
- Security checks in the browser layer: hostile text (`<img onerror>`, `<script>`) from the API is shown as text; no token or password appears in `localStorage`, `sessionStorage`, the URL or the console; after logout the query cache is empty; a burst of 401s causes exactly one refresh.
- jsdom has no `HTMLDialogElement.showModal` and no `navigator.locks`; the setup file stubs them. What jsdom cannot show (focus trapped by the browser, the inert background, two real tabs) is checked in the browser and recorded in the report.

