# Spec 5b — Acceptance report

Run on 2026-12-04 with Node.js 26.13.1 and npm 11.20.0, on branch `spec/5b-frontend-integration` at `16fd2bd`. Frontend commands run in `frontend/`, backend commands in `backend/`. No `.env` file was used: the backend tests set their own test-only values, and this spec adds no environment variable.

## Commands
Frontend:
```
npx tsc -p tsconfig.app.json --noEmit   exit 0
npm run lint                            exit 0   (eslint .)
npm run build                           exit 0   (tsc -b && vite build; 291.66 kB JS, 10.88 kB CSS)
npm test                                exit 0   30 files, 210 tests
grep -rl evt-0 dist                     nothing found
grep -rlE "eyJ|localStorage|sessionStorage" dist   nothing found
npm audit                               19 vulnerabilities (2 low, 3 moderate, 13 high, 1 critical)
npm audit --omit=dev                    2 high (react-router, react-router-dom)
```

Backend (touched by T3 and T25):
```
npm run build                           exit 0
npm run lint                            exit 0
npx prettier --check src test           All matched files use Prettier code style!
npm test                                exit 0   7 files, 48 tests
npm run test:e2e                        exit 0   16 files, 328 tests (SQLite)
npm run test:e2e:postgres               exit 0   16 files, 328 tests (postgres:18-alpine in Docker)
npm audit                               found 0 vulnerabilities
npm audit --omit=dev                    found 0 vulnerabilities
```
The backend went from 325 to 328 e2e tests: T3 added the `/me` permission checks, and T25 added the seed path checks.

### The ESLint boundaries (AC-1)
A deliberate violation was appended to `src/features/events/eventQuery.ts`, linted, and the file restored (`git status` clean afterwards):
```
import { UsersPage } from "../users/UsersPage";
export const probe = [UsersPage, fetch];

42:1   error  '../users/UsersPage' import is restricted from being used by a pattern. A feature never imports another feature (D-111). Move shared code to src/lib, src/api or src/components/ui  no-restricted-imports
43:34  error  Unexpected use of 'fetch'. Call the API through src/api (D-111); only src/api/client.ts calls fetch  no-restricted-globals
✖ 2 problems (2 errors, 0 warnings)
```

### Mutation checks
Each check edited one file, ran the tests named, then restored the saved original. `git status` was clean afterwards.

| Mutation | Result |
|---|---|
| `inflight ??=` changed to `inflight =` in `auth/session.ts` (no single-flight) | AC-12 fails: `1 failed \| 7 passed` in `session.test.tsx` |
| `create.reset()` removed from `AddUserForm` | The AC-39 "no mutation in the cache holds the password" tests fail |
| `userId` added back to `SecurityEvent` | `tsc` fails on the `expectTypeOf` check in `types.test.ts` (AC-25) |
| The `/\` prefix check removed from `returnTo` | All 16 tests still pass, because the same-origin check that follows also refuses `/\evil.com`. Each of the two layers alone refuses every tested input; the prefix check is kept as defence in depth and is documented in the function's comment |

## Acceptance criteria
Frontend tests are in `frontend/src/` next to the code; every test name starts with its AC id. "Browser" means checked by hand with the backend (port 3101, SQLite, `TRUST_PROXY=loopback`) and the Vite dev server (port 5180); screenshots are in `screenshots/`.

| AC | Result | Evidence |
|---|---|---|
| AC-1 | Pass | Commands above; the deliberate violation output above. K29: API functions return API types and throw `ApiError`, checked by `tsc` |
| AC-2 | Pass | Commit `3918afe`: `git diff -M --stat` shows renames only and `git diff -M` shows import lines only; every earlier test passed unchanged |
| AC-3 | Pass | `c03d732`: `backend/data/mock_events.json` only; `environment.ts` defaults to it; `seed-events.e2e-spec.ts` loads 50 events from the default path; backend suites pass on both databases; no `evt-0` in `dist` |
| AC-4 | Pass | `App.test.tsx` (gate renders nothing and sends no protected request until refresh and `/me` finish) |
| AC-5 | Pass | `App.test.tsx`, `session.test.tsx` |
| AC-6 | Pass | `App.test.tsx` (`it.each` over `/events`, `/events/evt-001`, `/users`); browser: signed-out `/users` → login → back to `/users` |
| AC-7 | Pass | `returnTo.test.ts` (every listed target), `LoginPage.test.tsx` |
| AC-8 | Pass | `LoginPage.test.tsx` (three causes give identical page HTML with ids normalised; empty password; `TextField`; not a dialog); browser: wrong password and the disabled user both show "Invalid email or password" with an empty password field (`login-error.jpg`, `disabled-login.jpg`) |
| AC-9 | Pass | `LoginPage.test.tsx`, `errors.test.ts` |
| AC-10 | Pass | `App.test.tsx` (storage, URLs, `location`, `console` spies); browser: storage empty after login, reload and logout for every user; no `eyJ`, no `token=` and no `password` in any URL or console line |
| AC-11 | Pass | `client.test.ts`, `auth.test.ts` (no header on `/api/auth/*`; nothing token-like in the query cache) |
| AC-12 | Pass | `session.test.tsx`; mutation check above |
| AC-13 | Pass | `session.test.tsx` (StrictMode, one refresh, one `/me`) |
| AC-14 | Pass | `session.test.tsx` (lock held during refresh); browser: two tabs reloaded together keep the session, every refresh 200 |
| AC-15 | Pass | `session.test.tsx`, `App.test.tsx` (the "session ended" message) |
| AC-16 | Pass | `App.test.tsx` (also with a network error on logout); browser: logout lands on `/login` and the server then refuses the refresh cookie |
| AC-17 | Pass | `App.test.tsx`; browser: the analyst sees 17 events after the admin logs out in the same tab (`analyst-events.jpg`); see the first observation under "Browser check" |
| AC-18 | Pass | `session.test.tsx` (logout, login, ignored messages, only `type` posted); browser: logout in tab 2 sent tab 1 to `/login`, and a login in tab 1 signed tab 2 in as the same user |
| AC-19 | Pass (browser) | Admin opened `/events/evt-011` (`admin-event-detail.jpg`), logged out, pressed Back: the URL briefly became `/events?severity=HIGH`, the gate sent it to `/login`, no event data was shown, storage stayed empty |
| AC-20 | Pass | Backend `guard.e2e-spec.ts` (exact keys and the sorted list per seed role), `users.e2e-spec.ts`; commit `fd3ac48` |
| AC-21 | Pass | `Navbar.test.tsx` (`it.each` role × links; `aria-current`) |
| AC-22 | Pass | `App.test.tsx` (no `/api/users` request); browser: viewer on `/users` sees "You do not have access to this page." and no Users link (`viewer-no-access.jpg`) |
| AC-23 | Pass | `App.test.tsx` |
| AC-24 | Pass | `EventsPage.test.tsx`, `errors.test.ts` |
| AC-25 | Pass | `EventsPage.test.tsx`, `types.test.ts`, `sourceRules.test.ts` (no `mock_events` import) |
| AC-26 | Pass | `eventQuery.test.ts`, `EventsPage.test.tsx`, `calls.test.ts`; browser: `/events?severity=HIGH` opened directly shows 12 rows for the admin |
| AC-27 | Pass | `eventQuery.test.ts`, `EventsPage.test.tsx` |
| AC-28 | Pass | `EventsPage.test.tsx` (one request after the debounce; hostile term shown as text) |
| AC-29 | Pass | `EventsPage.test.tsx`; browser: admin sees 50 events over 3 pages |
| AC-30 | Pass | `EventDetailPage.test.tsx`; K30 by review: `EventsPage`, `EventsTable` and `EventDetailPage` are separate files |
| AC-31 | Pass | `EventDetailPage.test.tsx` (403-scoped and missing ids render the same HTML) |
| AC-32 | Pass | `EventDetailPage.test.tsx`, `calls.test.ts` |
| AC-33 | Pass | `EventsPage.test.tsx`, `EventDetailPage.test.tsx` |
| AC-34 | Pass | `EventsPage.test.tsx` (Tab, Enter, Back keeps filters) |
| AC-35 | Pass | `formatTimestamp.test.ts`; `sourceRules.test.ts` finds no `toLocaleString` |
| AC-36 | Pass | `EventsPage.test.tsx`, `calls.test.ts`, `downloadJson.test.ts` |
| AC-37 | Pass | `EventsPage.test.tsx`, `EventDetailPage.test.tsx`, `errors.test.ts` |
| AC-38 | Pass | `UsersPage.test.tsx`, `types.test.ts` |
| AC-39 | Pass | `UsersPage.test.tsx`, `calls.test.ts`; mutation check above; browser: user created, toast shown, password field empty (`admin-user-created.jpg`) |
| AC-40 | Pass | `UsersPage.test.tsx`, `errors.test.ts`; browser: duplicate email shows "Email already exists" |
| AC-41 | Pass | `UsersPage.test.tsx` |
| AC-42 | Pass | `UsersPage.test.tsx` |
| AC-43 | Pass | `UsersPage.test.tsx`; browser: delete through the dialog shows "User deleted" |
| AC-44 | Pass | `UsersPage.test.tsx` |
| AC-45 | Pass | `UsersPage.test.tsx` |
| AC-46 | Pass | `UsersPage.test.tsx`, `calls.test.ts` |
| AC-47 | Pass | `UsersPage.test.tsx` |
| AC-48 | Pass | `ConfirmDialog.test.tsx`; browser: the dialog is modal and centred, focus starts on Cancel, Escape closes it, focus returns to the opener (`admin-confirm-dialog.jpg`) |
| AC-49 | Pass | `Toast.test.tsx` |
| AC-50 | Pass | `ErrorBoundary.test.tsx` |
| AC-51 | Pass | `LoadingState.test.tsx`, `ErrorState.test.tsx` |
| AC-52 | Pass | Tests per component above; four rows added to `components/ui/README.md` |
| AC-53 | Pass | `sourceRules.test.ts` (`import.meta.glob` over `src`, test files excluded) |
| AC-54 | Pass | `queryClient.test.tsx`, `client.test.ts`, `EventsPage.test.tsx` |
| AC-55 | Pass | `App.test.tsx`, `NotFound.test.tsx` |
| AC-56 | Pass (browser) | See "Browser check" below |
| AC-57 | Pass locally | Audit results above. No test reads a secret and no environment variable was added; the CI run on the pull request is the final check |

## Browser check (AC-56)
Seed users with generated local passwords. After every step, `localStorage` and `sessionStorage` were empty, `document.cookie` held no PenguWave cookie (the refresh cookie is `HttpOnly`), and no console line or request URL held a token or password.

- **Admin:** 50 events over 3 pages, Events and Users links (`admin-events.jpg`); event detail (`admin-event-detail.jpg`); users list after a reload, with one refresh (`admin-users-after-reload.jpg`); create, duplicate email, delete through the dialog (`admin-confirm-dialog.jpg`, `admin-user-created.jpg`).
- **Analyst:** 17 events on one page, Events link only, UTC timestamps, titles as links (`analyst-events.jpg`).
- **Viewer:** 12 events, Events link only (`viewer-events.jpg`); `/users` shows the no-access message (`viewer-no-access.jpg`).
- **Disabled user:** "Invalid email or password", the same as a wrong password, with the password field emptied (`disabled-login.jpg`, `login-error.jpg`).
- **Two tabs:** reload together (AC-14), logout in one (AC-18), Back after logout (AC-19), all as in the table above.

Two observations were passed to the QA (T38). The first became F-2, now fixed (D-115); see `qa-report.md`:
- **The next user lands on the previous user's last page.** The admin logged out on `/users` and the analyst then signed in in the same tab: the analyst landed on `/users` and saw the no-access message (`analyst-after-admin-logout.jpg`). The same happened after a logout from another tab (viewer after admin). The return target survives a logout, so the next user learns which page the previous one had open (only the path; no data). The target is still an internal path and the server checks every request.
- On a full page load the network log showed `/api/auth/me` and the events list requested twice, a moment apart. Tests in StrictMode see one of each, so this is probably a refetch on focus. Not investigated.

## Deviations from the spec and task list
- **T10 deleted the login modal** instead of leaving it for T11. The new page replaced every use of the modal in the same commit, so keeping a dead file one more commit had no value.
- **T26 hid the add-user form until T28**, so no commit had a form that created users only on the client.
- **The delete toast ("User deleted") was added in T30**, with the other change toasts, instead of in T32.
- **A fix after T36:** `16fd2bd fix: center the confirmation dialog`. The browser check showed the dialog in the top-left corner: the global `* { margin: 0 }` reset removes the default `margin: auto` of a modal `<dialog>`. jsdom does not lay out, so no test could catch it; the browser check did.
- **T35 is two commits** (`e95a64c` error boundary, `152e8e7` last inline styles), since they close different findings.
- **Login error page comparison.** AC-8's "no other difference on the page" compares the page HTML with `useId` values normalised, since the ids differ between renders.
- **AC-19 and AC-14 are browser-only,** as the spec allows; the session tests cover the logic.

## Decisions and standards changed
- **New decisions:** D-103 (the move is its own commit), D-104 (`/me` returns permissions), D-105 (login page and internal return target), D-106 (one refresh at a time, started outside React), D-107 (tabs tell each other about login and logout), D-108 (tests mock `fetch`), D-109 (event detail route), D-110 (export up to 100), D-111 (feature boundaries checked by ESLint), D-112 (query defaults, error messages, passwords in forms), D-113 (our own error boundary). From the QA: D-114 (logout is not rate limited) and D-115 (no return target after a logout).
- **Amended:** D-50 (by D-103 and D-105), D-62 (extended by D-106), D-63 (by D-114), D-105 (by D-115).
- **Key decisions table:** rows for D-104, D-105 and D-106.
- **Standards:**
  - `frontend.md`: "Sessions in the browser", "Errors and messages", "Passwords in forms", the feature folders and their boundaries, permissions from `/me`.
  - `security.md`: internal-only redirect after login; the client clears its own data when a session ends.
  - `testing.md`: "Frontend tests" (queries by role, `fetch` mock only, role × page matrix, states, browser-layer security checks, jsdom stubs).
- **Also updated:** `api-spec.md` (`/me`), `requirements.md` and `CLAUDE.md` (the events file path), `roadmap.md`, `frontend/README.md`, `components/ui/README.md`.
- No new decision came up during implementation.

## Documentation gaps
Closed by this spec:
- How the frontend knows the caller's permissions (D-104).
- Where login sends the user afterwards, and how the target is checked (D-105).
- How refreshes avoid revoking a healthy session under StrictMode, parallel 401s and several tabs (D-106, D-107).
- What export means with paging and the 100 cap (D-110).

Still open:
- **The frontend has no `allowScripts` list.** `esbuild` and `fsevents` run install scripts; the backend restricts them, the frontend does not. Out of scope here; for spec 6 with K13.
- **Frontend dependencies are vulnerable** (audit above). The two production findings are in `react-router`; most of its advisories concern framework, SSR and RSC modes, which this app does not use. Two are about open redirects through `//` and `/\` paths in `<Link>` and `useNavigate`; our return target refuses both before it reaches the router (AC-7). The update is K13, in spec 6.
- **The CI workflow is outside `penguwave/`,** so this spec cannot check it directly; the PR run is the evidence for AC-57.

## Known limitations
- **The return target is lost on a reload of `/login`** (D-105); the user lands on `/events`.
- **A refresh response lost on the network ends the session** (D-62).
- **No client-side idle logout;** the server's token lifetimes apply.
- **Browsers without `BroadcastChannel`** learn of a logout in another tab only at their next request (D-107). Without `navigator.locks`, the per-tab promise still applies, but two tabs could refresh at once.
- **The frontend has no CSP yet** (K33, spec 6).
- **Export is capped at 100 events,** with a notice (D-110).

## Notes for spec 6
- **Tokens and sessions.** The access token lives only in a module variable (`auth/token.ts`), never in storage, the query cache, a URL or a log. The refresh cookie is `__Secure-refresh_token`, `HttpOnly`, `Secure`, sent only to `/api/auth`. One refresh at a time per tab (module promise) and across tabs (`navigator.locks`, `penguwave-refresh`); started once from `main.tsx`. Logout and a failed refresh clear the token and the query cache first, then tell other tabs on `BroadcastChannel` `penguwave-auth` (`{ type }` only).
- **CSP (K33).** The app needs no inline script or style (AC-53), so a strict policy works: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`. Check the Vite build output against it before writing it into the deployment notes.
- **Dependency updates (K13).** Frontend `npm audit`: 19 findings, 2 in production (`react-router`, `react-router-dom`, fixed in a later 7.x). Update, rerun every check, then make the frontend audit blocking in CI (D-58). Add an `allowScripts` list for `esbuild` and `fsevents`.
- **Frontend Node.js version (K34).** All work here used Node.js 26.13.1.
- **README.** How to run both apps; that the Vite proxy forwards `X-Forwarded-For` (`xfwd`, D-69) and the backend needs `TRUST_PROXY=loopback` behind it; that the frontend hides links by `permissions` from `/me` but the server enforces every check; how sessions work across tabs.
- **Deployment.** Serve the frontend and `/api` from one origin (the refresh cookie and `connect-src 'self'` rely on it), over HTTPS (the `__Secure-` cookie needs it).
