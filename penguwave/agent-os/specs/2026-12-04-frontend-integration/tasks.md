# Tasks — Spec 5b: Frontend integration

Commits follow the task groups (D-59). Each K finding, each security fix and the structural move get their own commit, so here almost every task is one commit. Commands run in `frontend/` on Node.js 26 (`/opt/homebrew/opt/node@26/bin`; the shell's default is older). After every task `npm run lint`, `npm run build` and `npm test` pass, and `npm run dev` with the backend running shows a working app. A task that touches `backend/` also runs `npm run build`, `npm run lint`, `npm test` and `npm run test:e2e` there; the Postgres suite runs before the final report. Every test name starts with its AC id.

A component joins `components/ui/` in the task just before the first page that uses it (`frontend.md`), in its own commit.

## Group 0 — Documents

- [x] **T0: Shape, decisions, standards, spec**
  Committed: `89fc3ab docs: shape spec 5b frontend integration`, `d964c9a docs: write spec 5b frontend integration`. This file is committed with T1.

## Group A — Structure (D-103, D-111)

- [x] **T1: Move the frontend into feature folders**
  `git mv` only, plus import paths:
  - `api.ts` → `api/client.ts` and `types.ts` → `api/types.ts`;
  - `App.tsx`, `Navbar.tsx` and `NotFound.*` → `app/`;
  - `LoginModal.tsx` → `auth/`;
  - `pages/Events*` → `features/events/`, `pages/Users*` → `features/users/`.
  No behaviour change.
  ACs: AC-2.
  Verify: the three commands pass; `git diff -M --stat` shows renames only; `git diff -M` shows only import lines.
  Commit: `refactor: organize the frontend by feature`

- [x] **T2: Forbid imports between feature folders**
  An ESLint `no-restricted-imports` block for `src/features/*`. The `fetch` rule waits for T12, when the last direct `fetch` is gone.
  ACs: AC-1 (part).
  Verify: lint passes; an import from `features/users` inside `features/events` fails lint (checked by hand, reverted, output in the report).
  Commit: `chore: forbid imports between frontend feature folders`

## Group B — Backend (D-104)

- [x] **T3: Return permissions from `/me`**
  Add `permissions` (sorted) to the `/me` response. Update `api-spec.md` and spec 2's AC-43 test.
  ACs: AC-20.
  Verify: backend build, lint, unit and e2e pass; e2e checks the exact keys and the list for each seed role.
  Commit: `feat: return the caller's permissions from /me`

## Group C — API client (K11, K9, K29, K12)

- [x] **T4: Check every response status (K11)**
  `client.ts` gets one `request()` function that checks the status and throws `ApiError { status, message, retryAfter }`. `errors.ts` gets `messageFor`. Existing calls use it. `test/fetchMock.ts` is added (D-108).
  ACs: AC-54 (client part), AC-9 (mapping unit).
  Verify: unit tests for 2xx, 4xx with `{ error }`, 429 with `Retry-After`, a non-JSON 500 and a network error.
  Commit: `fix: check every API response status`

- [x] **T5: Keep the access token in memory only (K9)**
  Add `auth/token.ts`. `login` stores the token only on 200. `LoginModal` calls `login` from `api/auth.ts`; no `localStorage` remains. The token is sent only to non-auth routes.
  ACs: AC-10 (part), AC-11.
  Verify: tests show a failed login stores nothing and storage stays empty; `grep -rn localStorage src` finds nothing.
  Commit: `security: keep the access token in memory, never in localStorage`

- [x] **T6: Type every API call and result (K29)**
  Add new API types in `api/types.ts` (`Role`, `UserStatus`, `Severity`, `Me`, `EventPage`, ...). `auth.ts`, `events.ts` and `users.ts` return them. `password` and `userId` stay until T34.
  ACs: AC-1 (types).
  Verify: build passes; no `any` and no untyped `res.json()` outside `client.ts`.
  Commit: `refactor: type every API call and result`

- [x] **T7: Add the missing API calls (K12)**
  `refresh`, `logout`, `me`, `listEvents(filters, paging)`, `exportEvents(filters)`, `getEvent(id)`, `updateUser`. Ids go through `encodeURIComponent`.
  ACs: AC-32, AC-46 (API part).
  Verify: tests for method, path, query and body of each call; `a/b?c` is encoded.
  Commit: `feat: add the missing API calls`

## Group D — Session and login (D-52, D-53, D-105, D-106, D-107, K7)

- [x] **T8: TanStack Query with safe defaults**
  Add the dependency (no install script; `npm audit` before and after). `app/queryClient.ts` sets retry rules (D-112) and keeps nothing in browser storage. The provider goes in `main.tsx`.
  ACs: AC-54.
  Verify: tests show 403, 404 and 429 are sent once and a 500 at most three times.
  Commit: `feat: add TanStack Query with retry rules for API errors`

- [x] **T9: One refresh at a time, across requests and tabs**
  Add `auth/session.ts`:
  - `refreshSession` (one shared promise, Web Locks), `startSession` (called from `main.tsx`), `endSession`;
  - the `BroadcastChannel` handler;
  - a 401 in `client.ts` triggers one retry.
  Add `AuthProvider` with the typed union, and the setup-file stubs for locks and dialog.
  ACs: AC-12, AC-13, AC-14 (test part), AC-15, AC-18.
  Verify: tests send three parallel 401s → one refresh; a StrictMode render → one refresh; a lock is held; broadcast messages are handled or ignored.
  Commit: `security: refresh the session once at a time across requests and tabs`

- [x] **T10: Login page**
  Add `auth/LoginPage.tsx` with `useLogin`:
  - `TextField` with linked labels, `autocomplete="current-password"`;
  - 401 and 429 messages; the password field is emptied after each attempt;
  - `returnTo.ts`.
  The route exists, but the gate comes in T11. This page replaces the login form, so it closes the form parts of K24, K25 and K27 together (see the note at the end).
  ACs: AC-7, AC-8, AC-9.
  Verify: unit tests for `returnTo` with every hostile target; page tests for each message and the disabled user.
  Commit: `fix: replace the login modal form with an accessible login page`

- [x] **T11: Require sign-in for every protected page (K7)**
  Add `RequireAuth` and the route layout. Remove `LoginModal`, the `sessionStorage` flag and the navbar Login button. A failed refresh shows "Your session has ended".
  ACs: AC-4, AC-5, AC-6, AC-10, AC-55.
  Verify: route tests for anonymous, loading and authenticated; browser: reload keeps the session, and storage is empty.
  Commit: `security: require sign-in before any protected page renders`

- [x] **T12: Only the API client calls `fetch`**
  An ESLint `no-restricted-globals` rule for `fetch` outside `api/client.ts`, and in tests outside `test/`.
  ACs: AC-1.
  Verify: lint passes; a `fetch` in a page fails lint (checked by hand, reverted).
  Commit: `chore: allow fetch only in the API client`

## Group E — Navigation (K31, K21, K3, K14)

- [x] **T13: `NavLink` with `aria-current` (K31)**
  ACs: AC-21 (`aria-current`).
  Verify: test for `aria-current="page"` on the active link only.
  Commit: `fix: mark the active nav link with NavLink and aria-current`

- [x] **T14: Logout control (K21)**
  The navbar shows the email and a Logout button. `endSession` runs first, then the API call, and the app goes to `/login`.
  ACs: AC-16, AC-10 (after logout).
  Verify: tests show the cache is empty and the token cleared, including when the logout request fails.
  Commit: `feat: add a logout control that clears the session first`

- [x] **T15: Users page only with `users:manage` (K3)**
  Add `RequirePermission` around `/users`.
  ACs: AC-22.
  Verify: analyst and viewer see the no-access message, and no `/api/users` request is sent.
  Commit: `security: show the users page only to holders of users:manage`

- [x] **T16: Nav links by permission (K14, link part)**
  ACs: AC-21.
  Verify: an `it.each` matrix of admin, analyst, viewer and signed-out.
  Commit: `fix: show nav links by permission`

## Group F — Events from the API (K6, D-54, D-55, K30, K26, D-110, D-33)

- [x] **T17: `LoadingState` and `ErrorState`**
  ACs: AC-51, AC-52 (part).
  Commit: `feat: add LoadingState and ErrorState base components`

- [x] **T18: Load events from the API (K6)**
  `useEvents` uses paged mode. Loading, error, 429 and empty states. The JSON import is removed. The detail still comes from the list until T22.
  ACs: AC-25, AC-37 (list), AC-24, AC-17.
  Verify: page tests; the analyst sees 17 events after the admin logs out (AC-17); `grep -rn mock_events frontend/src` finds nothing.
  Commit: `security: load events from the API instead of the bundled file`

- [x] **T19: Filters in the URL**
  `useEventFilters` validates the values, the search is debounced, and a filter change resets the page.
  ACs: AC-26, AC-27, AC-28.
  Commit: `feat: keep event filters in the URL`

- [x] **T20: Pagination**
  ACs: AC-29.
  Commit: `feat: page through events`

- [x] **T21: UTC timestamps**
  `lib/formatTimestamp.ts`, used for every timestamp.
  ACs: AC-35.
  Commit: `feat: show event timestamps in UTC`

- [x] **T22: Event detail on its own route (K30)**
  `EventDetailPage` with `useEvent`, a 404 message and the raw JSON. `EventsTable` is split out.
  ACs: AC-30, AC-31, AC-32, AC-33, AC-37 (detail).
  Commit: `fix: give the event detail its own route and component`

- [x] **T23: Open events by keyboard (K26)**
  The title cell becomes a `Link`.
  ACs: AC-34.
  Commit: `fix: open events by keyboard through links`

- [x] **T24: Export the filtered events (D-110)**
  `useExportEvents` with `lib/downloadJson.ts`, and a notice above 100.
  ACs: AC-36.
  Commit: `feat: export every filtered event from the API`

- [x] **T25: Move `mock_events.json` into the backend (D-33)**
  `git mv` to `backend/data/`. Update the default and every reference listed in the spec, and remove `data` from `tsconfig.app.json`.
  ACs: AC-3.
  Verify: backend build, lint, unit, e2e and Postgres pass; the backend starts with the default path; `grep -r evt-0 frontend/dist` finds nothing after a build.
  Commit: `chore: move the mock events into the backend`

## Group G — Users from the API (K1, K15, K17, K14, K10)

- [x] **T26: Load users from the API (K1)**
  `useUsers`, with loading, error and empty states. The hard-coded users and passwords are deleted. A 403 refetches `/me`.
  ACs: AC-38, AC-47, AC-23.
  Commit: `security: remove hard-coded users and load them from the API`

- [x] **T27: `Toast`**
  ACs: AC-49, AC-52 (part).
  Commit: `feat: add Toast base component`

- [x] **T28: Create users through the API (K15)**
  The server assigns the id. Errors are shown next to the form, and a toast confirms success.
  ACs: AC-39 (except the password part), AC-40.
  Commit: `fix: create users through the API with server-assigned ids`

- [x] **T29: Clear the new user's password after the request (D-112)**
  The field is emptied and the mutation reset on success and on failure.
  ACs: AC-39 (password part).
  Verify: a test reads the mutation cache.
  Commit: `security: clear the new user's password after the request`

- [x] **T30: Change role and status (K17)**
  ACs: AC-41, AC-42 (enable part), AC-44.
  Commit: `feat: change user roles and status from the users page`

- [x] **T31: `ConfirmDialog`**
  ACs: AC-48, AC-52 (part).
  Commit: `feat: add ConfirmDialog base component`

- [x] **T32: Confirm before delete and disable (K14, confirmation part)**
  ACs: AC-42, AC-43.
  Commit: `fix: confirm before deleting or disabling a user`

- [x] **T33: The admin's own row**
  ACs: AC-45.
  Commit: `feat: disable self-actions on the admin's own row`

- [x] **T34: Types match the API (K10)**
  Remove `password` from `User` and `userId` from `SecurityEvent`.
  ACs: AC-25, AC-38 (types).
  Commit: `security: drop password and owner id from the frontend types`

## Group H — Finish

- [x] **T35: Error boundary and the last inline styles (K24)**
  `ErrorBoundary` around the routes (D-113), and the remaining `style={{` removed (navbar brand). Add a source test for AC-53.
  ACs: AC-50, AC-53.
  Commits: `feat: add an error boundary` and `fix: remove the last inline styles`

- [x] **T36: Vite proxy forwards the client address (D-69)**
  `xfwd: true`.
  Verify: with `TRUST_PROXY=loopback`, the backend log shows `127.0.0.1` from the forwarded header.
  Commit: `chore: forward the client address through the Vite proxy`

- [x] **T37: Component README, audit, browser check, report**
  - Add `components/ui/README.md` entries.
  - Run `npm audit` (frontend and backend) and the backend Postgres suite.
  - Browser check for each seed user (AC-14, AC-19, AC-48 focus, AC-56) with screenshots.
  - Write `report.md` with every AC.
  ACs: AC-52, AC-56, AC-57.
  Commit: `docs: add the spec 5b report`

- [x] **T38: Black-box QA (`/qa-feature`, D-89)**
  Run the QA, including browser flows per role. Bring the findings to the user before fixing anything.
  Commit: `docs: add the spec 5b QA report`

## Note: K findings sharing a commit
T10 replaces the login modal's form with a new page. The login-form parts of K24 (inline styles), K25 (unlinked labels) and K27 (modal without dialog semantics) live in the same lines, which are deleted. Fixing each in the old modal first would mean three commits on code removed one commit later, so all three are closed by T10, and its commit body names each one.
