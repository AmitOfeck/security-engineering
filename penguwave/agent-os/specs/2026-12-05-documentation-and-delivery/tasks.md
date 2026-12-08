# Tasks — Spec 6

Run every check on Node.js 26. Each group is at least one commit (D-59); each commit waits for the user's approval.

## Group A — Configuration checks (backend)
- [x] T1: `.env.example` completeness test (AC-6). Verify: `npm test -- environment`; remove a line from a copy of the logic and see it fail.
- [x] T2: `engine-strict` in `backend/.npmrc` (AC-11, backend part). Verify: `npm ci` on Node 22 fails with `EBADENGINE`, and on Node 26 passes.

## Group B — Look-alike emails (security fix, D-139)
- [x] T3: `common/email.ts` and its unit test. Use it in `UsersService` and `AuthThrottlerGuard`. Add e2e tests AC-2 to AC-4 and the architecture check AC-5. Update `api-spec.md` (D-139, D-140) and `backend.md`. Verify: `npm run build && npm run lint && npm test && npm run test:e2e`.

## Group C — Out-of-range page (fix, D-141)
- [x] T4: clamp the page on the events page, with tests AC-7 and AC-8, and add the rule to `frontend.md`. Verify: `npm test` in `frontend/`.

## Group D — Frontend dependencies and runtime (K13, K34, D-143, D-144)
- [x] T5: `engines`, `.nvmrc`, `.npmrc` and `allowScripts` in the frontend (AC-11, AC-12). Verify: `npm ci` on Node 22 and on Node 26.
- [x] T6: in-range updates in the frontend and backend, keeping only versions at least 7 days old (AC-9). Verify: both audits exit 0, and every check passes.
- [x] T7: the CI uses `node-version-file`, and the production audit blocks (AC-10). Verify: read the workflow diff; the PR run is the final evidence.

## Group E — CSP (K33, D-145)
- [x] T8: `preview.headers` with the policy (AC-13). Verify: `npm run build && npm run preview`, then check the header with `curl -I` and check the app in the browser with no CSP errors.

## Group F — One-command run (D-142)
- [x] T9: `penguwave/package.json` with `setup`, `dev` and `concurrently` (AC-14). Verify: `npm run dev`, then load the app, log in, and press Ctrl-C.

## Group G — Documentation (D-147, D-149)
- [x] T10: `penguwave/README.md`, `frontend/README.md`, and the root README check (AC-15). Verify: follow the README word for word on a clean clone.
- [x] T11: `report.md` with the claims table and the AC results (AC-16, AC-17). Verify: every row checked.
