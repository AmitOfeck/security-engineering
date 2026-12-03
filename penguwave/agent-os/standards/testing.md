# Testing Standard

Tests prove the acceptance criteria of each spec, especially the negative ones. Sources: NestJS testing documentation, OWASP ASVS 5.0 (used as a checklist of what to test, not as a certification target).

## Tools and layout
- Vitest and supertest (D-36). Mocks use `vi.fn()`.
- Unit tests sit next to the code as `*.spec.ts`. End-to-end tests live in `backend/test/` as `*.e2e-spec.ts`.
- Commands: `npm run build`, `npm run lint`, `npm test`, `npm run test:e2e`. All must pass before every commit. CI runs them, plus the Postgres suite and `npm audit`, on every pull request (D-46).

## What to test
- Every acceptance criterion has at least one test. The test name starts with its id, e.g. `it('AC-4: rejects unknown body fields with 400')`.
- Negative cases are required wherever they apply: no token, invalid or expired token, reused refresh token, wrong permission, another user's data, invalid input, unknown fields, oversized body.
- Leak checks: error bodies are exactly `{ "error": string }`; no response contains a password, password hash, token hash or stack trace.
- Security logging: tests capture the log output and assert both that the expected event is logged and that no secret appears in it.
- Prefer end-to-end tests through HTTP for security behavior, because they exercise the real guards, pipes and filters. Use unit tests for pure logic.

## Test data and isolation
- End-to-end tests boot the real `AppModule` against a fresh temporary database, run migrations and the seed, and use test-only passwords set in the test setup. Real `.env` values are never used.
- Do not mock the database or the security pipeline in end-to-end tests.
- Tests do not depend on each other or on their order. No `.only` or `.skip` is committed.

## Database portability
- The same suite runs against Postgres by setting the database environment variables (D-1). The command is documented in the README.
