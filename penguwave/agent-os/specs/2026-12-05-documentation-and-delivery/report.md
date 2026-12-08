# Report — Spec 6, Documentation and delivery

Branch `spec/6-documentation-and-delivery`. Nothing is committed yet; every commit waits for the user's approval. All checks ran on Node.js 26.13.1 with npm 11.20.0.

## Check results
| Check | Result |
|---|---|
| Backend `npm run build`, `npm run lint` | pass |
| Backend `npm test` | 54 passed |
| Backend `npm run test:e2e` (SQLite) | 332 passed |
| Backend `npm run test:e2e:postgres` | not run in this session; CI runs it |
| Frontend `npm run lint`, `npm run build` | pass |
| Frontend `npm test` | 247 passed |
| `npm audit --omit=dev --audit-level=high`, both apps | 0 findings |
| Full frontend `npm audit` | 2 findings in dev tooling, by design of the 7-day rule (see D-143) |

**Mutation checks** (each change reverted afterwards):
- Removing `.normalize('NFKC')` from `normalizeEmail` fails AC-2, AC-3 and AC-4.
- Removing the page clamp fails AC-7.

## Acceptance criteria
| AC | Result | Evidence |
|---|---|---|
| AC-1 | Pass | `common/email.spec.ts` |
| AC-2 | Pass | `users.e2e-spec.ts`, "AC-2 (spec 6)" |
| AC-3 | Pass | `users.e2e-spec.ts`, "AC-3 (spec 6)" |
| AC-4 | Pass | `rate-limit.e2e-spec.ts`, "AC-4 (spec 6)" |
| AC-5 | Pass | `architecture.spec.ts`, "AC-5 (spec 6)": no `toLowerCase()` outside `common/email.ts` |
| AC-6 | Pass | `environment.spec.ts`: both directions |
| AC-7 | Pass | `EventsPage.spec.tsx`, "AC-7 (spec 6)". Also in the browser: the viewer at `/events?page=2` lands on `/events`, "Page 1 of 1", 12 rows |
| AC-8 | Pass | `EventsPage.spec.tsx`: AC-29 ("Page 2 of 3" kept) and AC-34 (page 2 of 25 kept) |
| AC-9 | Pass | Both production audits: 0 |
| AC-10 | Pass by reading | `frontend-ci.yml`: `node-version-file`, no `continue-on-error` on the production audit. The PR run is the final evidence |
| AC-11 | Pass | Node 22.11: `npm ci` gives `EBADENGINE` in `backend/` and `frontend/`. Node 26: installs |
| AC-12 | Pass | `allowScripts`: `esbuild@0.28.2` true, `fsevents` false; `npm install-scripts ls` reports nothing unreviewed |
| AC-13 | Pass | `curl -I` on `vite preview` shows the policy. In the browser: login, list, detail and the refresh cookie all work, with no CSP errors in the console. An injected inline `<script>` was blocked (`script-src-elem`) |
| AC-14 | Pass, with a caveat | `npm run dev` started both apps. Ctrl-C stopped both (`--kill-others`). On a clean copy, `npm run setup` plus the README's `.env` steps started the API and admin login worked. Ports 3001 and 5173 were taken by another app on this machine, so the API ran on another port and login through the dev proxy on 5173 was not exercised end to end. It was exercised through `vite preview` with the same proxy settings |
| AC-15 | Pass | README checks 3 to 6 run against the QA backend: `/users` shows "You do not have access to this page."; `curl /api/users` → 403 `{"error":"Forbidden"}`; `evt-001` → 404 `Event not found`, the same as `evt-nope`; disabled login → 401 `Invalid email or password` |
| AC-16 | Pass | Claims table below |
| AC-17 | Pass | Check results above (Postgres left to CI) |

## README claims and their proof
| Claim | Code or test | Checked |
|---|---|---|
| Install fails on an older Node with `EBADENGINE` | `.npmrc` `engine-strict`, `engines` | Run on Node 22.11 |
| The backend refuses to start without a valid `JWT_SECRET` | `config/environment.ts` (`IsBase64`, at least 32 bytes) | Code |
| Seed passwords are 15-128 characters and used on the first start only | `environment.ts`, `seed.service.ts` (D-102) | Code |
| Demo users and event counts (50, 17, 12) | `seed.service.ts`; `events.e2e-spec.ts` AC-8, AC-9 | Tests |
| Passwords are hashed with argon2id | `common/password.ts` | Code |
| Same error for every login failure; similar timing | `auth.service.ts` (dummy hash); `auth.e2e-spec.ts` AC-9 | Tests, curl |
| Emails normalised with NFKC | `common/email.ts`; AC-1 to AC-4 | Tests |
| Access token 15 minutes; session 1 h idle, 8 h total | `auth.constants.ts`, `sessions.constants.ts`; `auth.e2e-spec.ts` AC-11, AC-21, AC-22 | Tests |
| Cookie name and flags; no switch to turn them off | `auth.constants.ts`; `auth.e2e-spec.ts` AC-7 | Test |
| Token algorithm, type, issuer and audience pinned | `guard.e2e-spec.ts` AC-33 to AC-35 | Tests |
| Refresh rotation and reuse detection | `auth.e2e-spec.ts` AC-17, AC-23 | Tests |
| Logout and reuse end access at once | `guard.e2e-spec.ts` AC-24, AC-28 | Tests |
| Three login rate limits, 429 with `Retry-After`, no lockout | `auth-throttler.guard.ts`; `rate-limit.e2e-spec.ts` | Tests |
| CSRF: SameSite plus an `Origin` check | `app.setup.ts`; `csrf.e2e-spec.ts` | Tests |
| Role permissions table | `users/permissions.ts` | Code |
| Permissions read from the database on every request | `authorization.e2e-spec.ts` AC-13 | Test |
| Deny by default; the route list test | `authorization.e2e-spec.ts` AC-6, AC-5 | Tests |
| Scope inside the query; another user's event looks missing | `event-scope.ts`; `events.e2e-spec.ts` AC-9, AC-10, AC-17 to AC-19 | Tests, curl |
| Users routes: 403 first, strict fields, mapped responses | `users.e2e-spec.ts`; `user.response.ts` | Tests |
| Last-admin rule under concurrency | `users.e2e-spec.ts` "two admins removing each other at once" (also on Postgres in CI) | Test |
| 10 kB body, list cap of 100, 120 requests a minute | `app.setup.ts`; D-78, D-80 tests | Code, tests |
| Security log event names and no secrets | `security-log.service.ts` (`auth.refresh_reuse`, `access.denied`, `events.not_found`, `user.update`, ...) | Code, tests |
| The app hides links by `/me` permissions; the server enforces | Browser: `/users` makes no API call; curl gets 403 | Browser, curl |
| `TRUST_PROXY=true` is refused | `environment.ts` pattern `loopback` or 1-5 | Code |
| The API sends helmet headers and `no-store` | `app.setup.ts` | Code |
| `npm run preview` serves the CSP | `vite.config.ts` | curl, browser |
| CI fails on high or critical production findings, in both apps | `backend-ci.yml`, `frontend-ci.yml` | Read |

**Corrections made while checking:**
- **Check 3 was false as first written.** A draft said the `/users` page showed "no access" "because the API answered 403". The browser showed that the app never calls `/api/users`: it decides from `/me`. The README now has a separate curl check for the server's 403.
- **The production section had a wrong claim.** A draft said rotating `JWT_SECRET` signs everyone out. It does not, because refresh tokens are not JWTs and still work. The README now says to also clear `refresh_tokens`.

## Changes to decisions and standards
- **New decisions:** D-139 to D-149. D-148 keeps the QA fixes in spec 6. D-149 asks for documentation a junior engineer can follow.
- **Amended:** D-4 (by D-139), D-23 (by D-146), D-58 (by D-143).
- **D-143 records the real audit outcome:**
  - The production findings are fixed.
  - `cross-spawn` (critical, Windows only, dev only) and `minimatch` (low) wait for the 7-day rule.
  - `user-event`'s range was lowered from `^14.6.14` to `^14.6.13`.
  - `rollup` was pinned in the lock file to 4.68.9 instead of the 1-day-old 4.70.0.
- **Standards:**
  - `documentation.md`: the junior-reader rule, and claims cite their proof.
  - `backend.md`: one email normalisation, and `engine-strict`.
  - `frontend.md`: out-of-range URL values, Node, `allowScripts`, the blocking audit and the 7-day rule.
  - `tech-stack.md`: the run commands.

## Notes and things not done
- **D-146 correction.** Spec 1 already had a one-direction `.env.example` test (AC-4). The shape said nothing checked it; this was corrected, and the new test adds the other direction.
- **The backend had nothing newer inside its ranges.** Its production audit was already clean, so only its `.npmrc` changed.
- **`docs/architecture.md` appeared** during this session, untracked. It was not written by this spec, and it is not linked from the README until its author confirms it.
- **The root `README.md` is unchanged.** It already points to `penguwave/` and promises a README that now exists.
- **A file was overwritten.** QA overwrote the untracked repository-level `.claude/launch.json` with two QA server entries. The previous contents were not read first and could not be recovered.
