# Shape: Spec 6 — Documentation and delivery

Status: approved by the user on 2026-12-05. Q1 and Q2: fix. Q3 and Q4: the recommended option. Q5: the recommendation. Recorded as D-139 to D-147.

## Summary
This spec adds no product features. It delivers the README (A-D3) and makes the repository ready to submit (A-D1, A-D4). `penguwave/README.md` explains how to run the project, how authentication works, how authorization is enforced and how we would deploy securely. It is written for a software engineer who is not a security specialist, and it links to `docs/threat-model.md` and `decisions.md` instead of repeating them. Every security claim in it is checked against the code or a test.

The spec also:
- gives local development one setup command and one run command;
- adds a test that keeps `.env.example` in step with the configuration;
- updates the frontend dependencies, gives the frontend an install-script allowlist, and makes its production audit block CI;
- declares and enforces Node.js 26 for the frontend;
- writes the frontend Content Security Policy into the deployment notes and enforces it in `vite preview`;
- fixes two issues found by QA: look-alike Unicode emails, and the "Page 2 of 1" pager.

The root `README.md` points to `penguwave/`.

## Requirements covered
A-7.1, A-7.2, A-7.3, A-7.4, A-5.3 (explain how the system prevents access to others' data), A-0.3, A-0.4, A-D1 to A-D4. Known issues K13, K33, K34. Also F1 and F3 (paging stays correct), B-8.1 (the pager bug), B-8.3.

Decisions served: D-1, D-2, D-3, D-4, D-5, D-6, D-8, D-11, D-13, D-14, D-15, D-17, D-23, D-35, D-43, D-51, D-54, D-58, D-60 to D-71, D-77 to D-102.

Threat-model rows:
- Leaked secrets (`.env`, `JWT_SECRET`, seed passwords in the instructions).
- Malicious event content (the CSP).
- Stolen session (cookie flags and TLS in production).
- Password guessing (`TRUST_PROXY` and the rate limits behind a proxy).
- Admin mistakes or abuse (one instance, D-95).
- The closing line: "Vulnerable dependencies are updated; production hardening is in the README."

## Out of scope
- Real deployment, containers, infrastructure-as-code (mission).
- Docker Compose for local runs (D-142).
- Major-version dependency upgrades: TypeScript 7, `globals` 17, `eslint-plugin-react-refresh` 0.5, `@types/node` 26 (D-143).
- Earlier open notes not in the roadmap row:
  - replacing `helmet` with NestJS's `useSecurityHeaders()` (spec 2 report);
  - turning off ETag (spec 3 QA N-2);
  - rate limiting permission refusals and unauthenticated requests (spec 3 QA N-1);
  - type-checking test files (spec 4 report);
  - the double-click Confirm guard (spec 5b QA N-2).

  The README lists the ones a reader would notice as known limitations.
- Cross-script look-alikes such as a Cyrillic `а` in an email. NFKC does not fold them (D-139). Listed as a limitation.
- MFA, password reset, breached-password checks, self-service password change (threat model, out of scope).

## Attacker-controlled input
- Third-party packages and their install scripts, run on the developer's machine and in CI.
- The CI workflow, because it runs that code.
- The `page` value and the other filters in the frontend URL.
- The email in the users API and the login body. Its Unicode form is new in this spec.
- The README itself, if someone follows it into production. A wrong security claim, or a copy-paste setting weaker than the code, would mislead the operator. Examples: `TRUST_PROXY=true`, a cookie without `Secure`, or a CSP with `'unsafe-inline'`.

## Threats and planned mitigations
| Threat | Mitigation |
|---|---|
| A known-vulnerable package reaches production (K13) | In-range updates fix all 19 frontend findings. The production audit blocks frontend CI from now on, as in the backend (D-143). |
| A dependency's install script runs arbitrary code | Frontend `allowScripts`: `esbuild` allowed by exact version, `fsevents` denied. The same rule as D-43 (D-143). |
| A freshly published, compromised package is installed | Update only to versions released at least 7 days earlier, the same waiting period as Dependabot (D-51). This applies to `concurrently` too (D-142). |
| A wrong Node.js version gives confusing failures, or runs code on an unsupported runtime | `engines >=26`, `.nvmrc` and `engine-strict=true` in both apps, so `npm ci` stops with a clear message. CI reads `.nvmrc` (D-144). |
| Injected script runs in the frontend (XSS) | A strict CSP with no `'unsafe-inline'`, enforced in `vite preview` so the build is tested against it, and documented for the reverse proxy (D-145). Text-only rendering (D-18) stays the first defense. |
| An admin creates a look-alike account (`ａnalyst@` next to `analyst@`) to confuse other admins or the logs | Emails are NFKC-normalised and lowercased in one function, used on create, login, lookup and the rate-limit key (D-139). |
| A look-alike email splits the per-email login rate limit | The throttler key uses the same normalisation (D-139). |
| A secret or a working password ends up in the README or a commit | The README only tells the reader how to generate values (`openssl rand -base64 32`) and never shows real ones. `.env` stays untracked. The run instructions use the reader's own `.env` (D-147). |
| A misconfigured production deployment (proxy trust, cookie, Host header, several instances) | The README's deployment section states each setting and what breaks if it is wrong, and cites the code that enforces it (D-147). |
| A configuration variable missing from `.env.example`, so a deployer does not know it exists | A unit test compares `.env.example` with `KNOWN_VARIABLES` (D-146). |
| A pager showing a page that does not exist | An out-of-range `page` is replaced with the last page once the total is known (D-141). No data was exposed before, because the server scopes every query. |

## Facts checked in the code (2026-12-05)
- **`backend/.env.example`:** lists exactly the 15 names in `KNOWN_VARIABLES` (`backend/src/config/environment.ts`). It is complete. A test (spec 1, AC-4) checks one direction only: every known variable appears in the file. Nothing catches a stale extra line (D-146).
- **Node.js (K34):**
  - The backend has `engines >=26` and `.nvmrc` (26). The frontend has neither.
  - `frontend-ci.yml` sets `node-version: '26'`. `backend-ci.yml` reads `.nvmrc`.
  - Neither app has `.npmrc`.
  - `frontend/README.md` still says "Node.js 18+".
  - The local shell runs Node 22.11 with npm 10.9, which explains the `ERR_REQUIRE_ESM` errors.
- **Frontend audit:**
  - Production: 2 high, in `react-router` and `react-router-dom` 7.13.0. 7.18.7 fixes them and is inside `^7.13.0`.
  - In total: 19 findings (1 critical, 13 high), all fixable inside the current ranges.
  - `esbuild` 0.27.3 and `fsevents` have install scripts. No `allowScripts` list exists.
- **Backend audit:** production clean. 2 low findings in `minimatch` (dev). All packages are on their wanted versions.
- **The `audit` step:** `frontend-ci.yml` still has `continue-on-error: true` on the production audit (D-58).
- **Email normalisation:**
  - Emails are lowercased in three places: `users.service.ts` (lookup and create) and `auth-throttler.guard.ts` (rate-limit key, also trimmed).
  - `@IsEmail` runs on the raw value and accepts fullwidth letters.
- **Pager:** `Pagination.tsx` computes `pages = max(1, ceil(total / pageSize))` but never bounds `page`. The events page passes the URL's page as is.
- **CSP:** nothing sets one for the frontend. Spec 5b AC-53 says the build needs no inline script or style; this spec checks that again on the built output.
- **`concurrently`:** 10.1.0 was published on 2026-12-02, less than 7 days ago. It has no install script; its dependencies are `rxjs`, `chalk`, `yargs`, `tree-kill`, `shell-quote` and `supports-color`.

## Decisions made
| Question | Answer | Recorded as |
|---|---|---|
| Q1. Look-alike emails (N-1) and password length in code points (N-2) | Fix N-1. Emails are normalised with NFKC, then lowercased, in one shared function used everywhere an email is compared or stored (create, login lookup, rate-limit key). Existing rows are not migrated: every seed email is ASCII, and NFKC leaves ASCII unchanged. N-2 is not a bug: `api-spec.md` now says length counts Unicode code points, as NIST counts characters. | D-139, D-140 |
| Q2. "Page 2 of 1" | Fix. When the total is known and `page` is past the last page, the URL is replaced with the last page. Added to `frontend.md` with a test. | D-141 |
| Q3. One-command run | `penguwave/package.json` with `npm run setup` (`npm ci` in backend and frontend) and `npm run dev` (both apps through `concurrently`, Ctrl-C stops both). | D-142 |
| Q4. Dependency updates (K13) | Frontend `npm update` inside the current ranges, backend inside its ranges. Frontend `allowScripts` (`esbuild` by exact version, `fsevents` denied). Then the production audit in `frontend-ci.yml` blocks. | D-143 |
| Q5. Node.js version and CSP | As recommended. Node.js: `engines >=26`, `.nvmrc`, `.npmrc` with `engine-strict=true` in both apps; frontend CI reads `.nvmrc`; `frontend/README.md` corrected. CSP: written in the README's deployment section and set in `preview.headers`, so `npm run preview` serves the build under the same policy. | D-144, D-145 |

## Recommendations folded into the shape (no separate question)
Each is its own D-n entry.
- **D-146 `.env.example` is checked by a test.** A backend unit test parses the variable names in `.env.example`, including commented ones such as `# TRUST_PROXY=`, and compares them with `KNOWN_VARIABLES` in both directions.
- **D-147 How the README is written and verified.**
  - `penguwave/README.md` has this order: what it is, quick start, verify it works (including a security check: the viewer gets 403 on `/api/users`, and another user's event gets 404), authentication, authorization, secure deployment, known limitations, where to read more.
  - Each security claim cites the file or test that proves it.
  - The spec's report has a claims table: claim, then code or test, then checked.
  - The quick start is run on a clean clone before the spec is done (`documentation.md`).
  - The root `README.md` already points to `penguwave/`. It is corrected only where it promises what the README does not yet contain.

## Builds on specs 1-5b (changed, not rebuilt)
| Area | Change |
|---|---|
| `backend/src/common/` | New `normalizeEmail()` (NFKC, then lowercase, trimmed where the input is raw) with a unit test (D-139) |
| `users.service.ts`, `auth-throttler.guard.ts` | Use `normalizeEmail()` instead of `toLowerCase()` |
| `backend/src/architecture.spec.ts` (or a lint rule) | Fails if `.toLowerCase()` is applied to an email outside `normalizeEmail()` (D-139) |
| `backend/src/config/environment.spec.ts` | `.env.example` completeness test (D-146) |
| `agent-os/product/api-spec.md` | Email normalisation; password length in code points (D-139, D-140) |
| `frontend/src/pages/Events/...` (URL filters hook) | Clamp `page` to the last page (D-141), with a test |
| `agent-os/standards/frontend.md` | Rule for out-of-range URL values (D-141); install scripts and audit (D-143) |
| `agent-os/standards/backend.md` | One function for email normalisation (D-139) |
| `agent-os/standards/tech-stack.md` | Node.js version for both apps; the one-command run (D-142, D-144) |
| `frontend/package.json`, `package-lock.json` | Updates, `engines`, `allowScripts` |
| `frontend/.nvmrc`, `frontend/.npmrc`, `backend/.npmrc` | New (D-144) |
| `frontend/vite.config.ts` | `preview.headers` with the CSP (D-145) |
| `.github/workflows/frontend-ci.yml` | `node-version-file`; blocking production audit (D-143, D-144) |
| `penguwave/package.json` | New: `setup` and `dev` scripts, `concurrently` (D-142) |
| `penguwave/README.md`, `frontend/README.md`, root `README.md` | New or corrected (D-147) |
| `docs/threat-model.md` | No change: its closing line becomes true |

## New dependencies
`concurrently` (dev, in `penguwave/package.json`): starts both apps and stops both on Ctrl-C, on every OS. It is well known, has no install script, and is pinned to a version released at least 7 days before install (D-142).

## Documentation gaps found while shaping
1. The root `README.md` says each project's README covers "how to run it", but `penguwave/` has no README yet. This spec closes it.
2. `frontend/README.md` says "Node.js 18+", which contradicts D-35. This spec closes it (D-144).
3. `api-spec.md` does not say how emails are compared beyond lowercasing, or what password length counts. This spec closes it (D-139, D-140).
4. `frontend.md` says to fall back to the default on an invalid URL value, but says nothing about a valid number that is out of range. This spec closes it (D-141).
5. D-58 says spec 6 removes `continue-on-error`, but does not say whether the frontend gets the backend's `allowScripts` rule. This spec closes it (D-143).
6. The roadmap's spec 6 row listed no decisions. Now D-139 to D-147.
