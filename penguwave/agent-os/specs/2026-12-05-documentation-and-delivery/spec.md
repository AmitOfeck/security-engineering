# Spec 6 — Documentation and delivery

Shape: `shape.md`. Decisions: D-139 to D-149.

## Goal
Make PenguWave ready to hand in. A junior engineer can clone the repository, run it, check that it works, and read in plain words how it keeps users and data safe, and how we would run it in production. Each claim in the README is backed by code or a test. Along the way the spec:
- updates the frontend dependencies;
- makes the frontend audit block CI;
- enforces Node.js 26;
- adds a CSP;
- fixes two small issues found by QA.

## Requirements traced
| Requirement | How |
|---|---|
| A-7.1 | README "Run it": prerequisites, `.env`, `npm run setup`, `npm run dev`, seed users, how to check it works (D-142, D-147) |
| A-7.2 | README "How login works" (D-2, D-3, D-14, D-15, D-17, D-60 to D-71, D-139) |
| A-7.3, A-5.3 | README "How access is controlled" (D-5, D-6, D-8, D-11, D-13, D-77 to D-102) |
| A-7.4 | README "Running it in production" (D-1, D-45, D-63, D-66, D-67, D-69, D-95, D-145) |
| A-0.3, A-0.4 | Written for a junior engineer (D-149); links to the threat model and decisions |
| A-D1 to A-D4 | Root README points to `penguwave/`; everything is in one repository |
| K13 | In-range updates, `allowScripts`, blocking audit (D-143) |
| K33 | CSP in `preview.headers` and in the README (D-145) |
| K34 | `engines`, `.nvmrc`, `engine-strict` (D-144) |
| D-23 | `.env.example` test (D-146) |
| QA N-1, N-2 (spec 4) | NFKC emails (D-139); code points in `api-spec.md` (D-140) |
| F3, B-8.1 | Out-of-range page fixed (D-141) |

## Design
- **Emails (D-139).**
  - `backend/src/common/email.ts` exports `normalizeEmail(value: string): string`, which returns `value.trim().normalize('NFKC').toLowerCase()`.
  - `UsersService.findByEmail`, `UsersService.create` and `AuthThrottlerGuard` call it.
  - A test in `architecture.spec.ts` fails if any other source file calls `.toLowerCase()` on something named `email`.
- **`.env.example` (D-146).** A test in `environment.spec.ts` collects `NAME=` and `# NAME=` names from the file and expects them to equal `KNOWN_VARIABLES`.
- **Page (D-141).** In the events page, an effect runs when `data.total` is known and `page > lastPage`. It calls `setPage(lastPage, { replace: true })` through the filters hook.
- **Node (D-144).**
  - `frontend/package.json` gets `engines.node >=26`.
  - `frontend/.nvmrc` holds `26`.
  - `backend/.npmrc` and `frontend/.npmrc` hold `engine-strict=true`.
  - CI uses `node-version-file`.
- **Dependencies (D-143).**
  - Frontend `allowScripts` allows `esbuild@<exact>` and denies `fsevents`.
  - `npm update` runs in both apps, and the lockfiles change.
  - `frontend-ci.yml`: the production audit step loses `continue-on-error`.
- **CSP (D-145).** `vite.config.ts` gets `preview.headers['Content-Security-Policy']` with the D-145 policy, kept in one constant.
- **Run (D-142).** `penguwave/package.json` (private) has:
  - `setup`: `npm ci --prefix backend && npm ci --prefix frontend`.
  - `dev`: `concurrently -k -n api,web "npm run start:dev --prefix backend" "npm run dev --prefix frontend"`.
  - `concurrently` as a dev dependency, and `engines >=26`.
- **Docs (D-147, D-149).**
  - New `penguwave/README.md`.
  - `frontend/README.md` gets the right Node version and the root command.
  - The root `README.md` already points to `penguwave/` and stays as is.
  - `api-spec.md` gets the email and password-length rules.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| Vulnerable production dependency | Updated; the audit blocks CI | `frontend-ci.yml`, lockfile |
| Install script runs unknown code | `allowScripts` (npm 11) | `frontend/package.json` |
| Wrong runtime gives confusing errors | `engine-strict` | `.npmrc` in both apps |
| Injected script in the frontend | Strict CSP, no inline code | `vite.config.ts` (preview), the reverse proxy (README) |
| Look-alike account (fullwidth letters) | NFKC before compare and store | `common/email.ts` |
| Split rate-limit counter through look-alikes | Same normalisation for the key | `auth-throttler.guard.ts` |
| Undocumented configuration | `.env.example` test | `environment.spec.ts` |
| Misleading README | Each claim cites code or a test; claims table in the report | `README.md`, `report.md` |

## Acceptance criteria
- **AC-1** `normalizeEmail` maps `ＡＮＡＬＹＳＴ@penguwave.io` and ` Analyst@PenguWave.io ` to `analyst@penguwave.io`, and leaves an already normal email unchanged.
- **AC-2** `POST /api/users` with `ａnalyst@penguwave.io` (fullwidth `a`) gets 409 `Email already exists`, because `analyst@penguwave.io` is seeded.
- **AC-3** Login with `ａnalyst@penguwave.io` and the analyst's password returns 200 as the analyst.
- **AC-4** Login attempts with `analyst@…` and `ａnalyst@…` from one IP share the per-IP-and-email limit: the 6th attempt overall gets 429.
- **AC-5** The architecture test fails if `.toLowerCase()` is called on an email outside `common/email.ts`.
- **AC-6** The `.env.example` test passes on the current file. It fails if a variable is removed from the file, or added to `KNOWN_VARIABLES` without being added to the file.
- **AC-7** `/events?page=5` for a user with 12 events ends at `?page=1` and shows "Page 1 of 1" and the events. Back does not return to `page=5`.
- **AC-8** A valid in-range page (`?page=2` for the admin, 50 events) is left unchanged.
- **AC-9** `npm audit --omit=dev --audit-level=high` exits 0 in `frontend/` and `backend/`.
- **AC-10** `frontend-ci.yml` has no `continue-on-error` on the production audit step, and both workflows use `node-version-file`.
- **AC-11** On Node.js 22, `npm ci` in `frontend/` and `backend/` fails with `EBADENGINE`. On Node.js 26 it succeeds.
- **AC-12** `frontend/package.json` lists `esbuild` (exact version) as allowed and `fsevents` as denied. `npm ci` on Node 26 runs no other install script.
- **AC-13** `npm run preview` sends the D-145 `Content-Security-Policy`, and the app logs in, lists events and opens an event with no CSP violation in the console.
- **AC-14** From `penguwave/`, on a clean clone with `backend/.env` filled in, `npm run setup` then `npm run dev` serve the app on `http://localhost:5173`. Login works, and Ctrl-C stops both processes.
- **AC-15** The README's "check it works" steps give the stated results: the viewer gets 403 on the users page and API, and an analyst opening another analyst's event gets "not found".
- **AC-16** Every security claim in the README appears in the claims table in `report.md` with its code or test, and each was checked.
- **AC-17** Build, lint, unit and e2e tests pass in the backend, and lint, build and tests pass in the frontend, on Node.js 26.

## Out of scope
See `shape.md`. In short:
- no deployment;
- no major upgrades;
- no Docker Compose;
- no other open notes from earlier specs;
- no confusables check beyond NFKC.
