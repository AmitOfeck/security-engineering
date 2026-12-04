# Spec 5b — Frontend integration

Shape: `shape.md`. Standards: `frontend.md`, `security.md`, `testing.md`, `tech-stack.md`, `git-and-commits.md`.

## Goal
The frontend runs entirely on the API. A visitor must sign in before any protected page renders. The access token lives in memory only, and the session survives reloads through one refresh. Logout, a failed refresh and a change of user leave no data from the previous user in any tab. The events page reads paged, filtered events with its filters in the URL, and each event opens on its own route. Admins manage users with confirmations and feedback. Every K finding assigned to 5b is closed, each in its own commit. The code is organized by feature, and the mock events file lives only in `backend/`.

## Requirements traced
| ID | How |
|---|---|
| A-2.3, K7 | Route guard; nothing protected renders while the session is unknown (AC-4 to AC-6) |
| A-2.2, B-2.4, K21 | Refresh on load; logout control; sessions across tabs (AC-4, AC-15 to AC-19) |
| A-3.2, A-4.2, B-3.4, K6, K1 | Events and users come only from the API; the mock file leaves the frontend (AC-3, AC-25, AC-38) |
| A-5.2 (client side), K3, K14 | Links and the users page follow `permissions`; the server decides (AC-20 to AC-24) |
| B-8.2 | TanStack Query, typed auth state, toasts, confirmations (D-52, D-53, D-57) |
| F1 | `/` → `/events`; unknown paths → 404 page (AC-55) |
| F2, F3, F11 | Table columns, search and severity filter with the server's count (AC-25 to AC-28) |
| F4, K12, K26, K30 | Detail on `/events/:id`, loaded by id, reached by keyboard (AC-30 to AC-34) |
| F5 | Export of the filtered events (AC-36) |
| F6, F9, K15, K17 | List, create (defaults `analyst`, `active`), change role and status, delete (AC-38 to AC-46) |
| F7, K31 | Navbar with `NavLink`, `aria-current`, logout (AC-21) |
| F8 | Replaced by the login gate (K7, D-105) |
| F10 | Empty, loading and error states on every view (AC-37, AC-47) |
| K9, K10, K11, K29 | In-memory token; types mirror `api-spec.md`; every status checked; typed results (AC-11, AC-25, AC-38, AC-54) |
| K24, K25, K27 | The login page uses the base components; the modal is gone (AC-8, AC-53) |

## Design

### Folder layout (D-50, D-103, D-111)
```
src/
  main.tsx                starts the session refresh, renders <App/>
  app/                    App.tsx (routes), queryClient.ts, Navbar.tsx, NotFound.tsx
  api/                    client.ts (the only fetch), errors.ts (ApiError, messageFor),
                          types.ts (mirrors api-spec.md), auth.ts, events.ts, users.ts
  auth/                   token.ts, session.ts (refresh, lock, broadcast), AuthProvider.tsx,
                          useAuth.ts, RequireAuth.tsx, RequirePermission.tsx,
                          LoginPage.tsx, useLogin.ts, returnTo.ts
  features/events/        EventsPage, EventFilters, EventsTable, Pagination, EventDetailPage,
                          useEventFilters, useEvents, useEvent, useExportEvents
  features/users/         UsersPage, UsersTable, AddUserForm, useUsers, useUserMutations
  components/ui/          5a components + ConfirmDialog, Toast (ToastProvider, useToast),
                          LoadingState, ErrorState, ErrorBoundary
  lib/                    formatTimestamp.ts, downloadJson.ts
  test/                   setup.ts (dialog and locks stubs), fetchMock.ts, renderApp.tsx
```
`app/` composes routes, so it may import features. ESLint forbids `features/<a>` importing `features/<b>`, and `fetch` anywhere except `api/client.ts`.

### Backend change (D-104)
`GET /api/auth/me` → `{ id, email, role, status, permissions }`, with `permissions` sorted, taken from the request's user (D-83). `api-spec.md` and spec 2's AC-43 test are updated. Nothing else in the backend changes, apart from the seed file path (D-33).

### Mock data move (D-33)
`git mv frontend/data/mock_events.json backend/data/mock_events.json`. The default `SEED_EVENTS_FILE` becomes `data/mock_events.json` in `environment.ts`, `environment.spec.ts`, `.env.example` and `seed-events.e2e-spec.ts`. Also updated: `.claude/commands/qa-feature.md`, `CLAUDE.md`, the source **M** row in `requirements.md`, `frontend/README.md`, and `tsconfig.app.json` (drops `data`). Earlier QA reports keep the old path, because they record what was run.

### Session (D-3, D-53, D-62, D-106, D-107)
- `token.ts` holds `let accessToken: string | null`. It is never written anywhere else.
- `session.ts`:
  - `refreshSession()` returns one shared promise while a refresh is running. Inside it, `navigator.locks.request('penguwave-refresh', …)` wraps `POST /api/auth/refresh` when the API exists. 200 stores the token; 401 clears it.
  - `startSession()` is called once from `main.tsx` before rendering. It runs the refresh and then `GET /api/auth/me`.
  - `endSession(reason)` clears the token, calls `queryClient.clear()` and broadcasts `logout`.
  - The channel `penguwave-auth` accepts only `{ type: 'login' }` and `{ type: 'logout' }`.
- `AuthProvider` exposes `{ status: 'loading' } | { status: 'authenticated', user: Me } | { status: 'anonymous', reason?: 'expired' }`, plus `login` and `logout`. The current user is the `['me']` query (D-52).
- `client.ts` adds `Authorization: Bearer`, and checks every status (K11):
  - 401 on a route outside `/api/auth/*` → `await refreshSession()`, retry once; if the refresh fails, `endSession('expired')`.
  - Every non-2xx becomes `ApiError { status, message, retryAfter }`.
- Login: `POST /api/auth/login` → `queryClient.clear()` → store the token → fetch `me` → broadcast `login` → go to the return target (D-105, `returnTo.ts`).
- Logout: `endSession` first, then `POST /api/auth/logout`, ignoring any failure, then go to `/login`.

### Routes
```
/login                 LoginPage (public)
/                      → /events
<RequireAuth>          (renders nothing while loading; anonymous → /login with state.from)
  /events              EventsPage
  /events/:id          EventDetailPage
  <RequirePermission permission="users:manage">   (otherwise "You do not have access to this page.")
    /users             UsersPage
*                      NotFound
```
The navbar shows Events if the user has `events:read:all` or `events:read:own`, Users if `users:manage`, plus the user's email and a Logout button.

### Queries (D-52, D-112)
- Keys:
  - `['me']`
  - `['events', 'list', filters]`
  - `['events', 'detail', id]`
  - `['users']`
- Retry: network errors and 5xx, at most twice. Never a 4xx.
- Paging: `placeholderData: keepPreviousData`.
- Mutations: invalidate `['users']` when they settle.
- A 403 from a users request invalidates `['me']`.
- The create-user mutation is reset after it settles, and the password field is emptied.
- Messages come from `messageFor(error, context)`, rendered as text.

### Events (D-54, D-55, D-109, D-110)
- `useEventFilters` reads the search params:
  - `severity` ∈ `HIGH|MEDIUM|LOW`;
  - `search` cut to 200 characters, empty → absent;
  - `tag` must match `^[a-z0-9-]{1,50}$`;
  - `page` must match `^[1-9][0-9]*$` and be ≤ 10000.
  Invalid values are dropped and the URL is rewritten with `replace`. A filter change resets `page`. Search input is debounced by 300 ms and written with `replace`; other changes push a history entry.
- `useEvents` requests `page` and `pageSize=20` with the valid filters only. The table shows severity, title (a link to `/events/:id`), asset, source IP and the UTC timestamp. "Showing results for: <term> (<total> events)". Pagination shows "Page p of n" with Previous and Next buttons.
- `EventDetailPage` uses `useEvent(id)`. The id is encoded by the API function. It shows the F4 fields and the raw JSON of the API's event. A 404 shows "Event not found". Clicking a tag sets the `tag` filter.
- Export requests the plain array with the same filters and downloads `penguwave_events_export.json`. If `total > 100`, it notes that the file holds the newest 100.

### Users (spec 4 notes)
- Table columns: email, role (a `Select`), status (`Badge`), and actions (Disable or Enable, Delete). On the admin's own row the controls are disabled and the row is labelled "(you)".
- Add user: email, password, role (default `analyst`). The password field says "15-128 characters".
- Confirmations through `ConfirmDialog`:
  - Disable: "Disable <email>? They are signed out everywhere at once."
  - Delete: "Delete <email>? This cannot be undone. Their events are kept."
  - Enable and role changes apply at once.
- Toasts: "User created", "Role changed", "User disabled", "User enabled", "User deleted". Errors use `role="alert"`:
  - 400 and 409: the server's message (409 for a duplicate email is shown next to the form).
  - 404: "User not found", and the list is refetched.
  - 429: the wait time.

### New base components
| Component | Element and behaviour |
|---|---|
| `ConfirmDialog` | Native `<dialog>` opened with `showModal()`, `role="alertdialog"`, `aria-labelledby` (title), `aria-describedby` (text); focus starts on Cancel; Escape and Cancel call `onCancel`; confirm `variant="danger"`, disabled while pending |
| `Toast` | `ToastProvider` with `showToast({ tone: 'success' \| 'error', text })`; success `role="status"`, error `role="alert"`; closes after 5 s or with a close button; text only |
| `LoadingState` | `<p role="status">Loading…</p>` |
| `ErrorState` | `<div role="alert">` with the message and an optional Retry button |
| `ErrorBoundary` | Class component; a fixed message and a Reload button; no error details (D-113) |

### Tests (D-108, testing.md)
- `fetchMock.ts` installs a fake `fetch`: a table of `[method, path] → response`, a recorded request list, and failure on any unmatched request.
- `renderApp.tsx` renders the real `App` with a fresh query client and a router at a given URL. It resets the session module between tests.
- The setup file stubs `HTMLDialogElement.prototype.showModal` and `close`, and provides a FIFO fake for `navigator.locks`.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| Token theft from storage (K9) | Module variable only | `auth/token.ts`; AC-10, AC-11, AC-53 |
| Double refresh revokes the session | Shared promise, Web Locks, start outside React | `auth/session.ts`, `main.tsx`; AC-12 to AC-14 |
| Previous user's data seen | `clear()` on logout, failed refresh and login; broadcast to tabs | `auth/session.ts`, `useLogin`; AC-15 to AC-19 |
| Open redirect | Router state only; internal-path check | `auth/returnTo.ts`, `LoginPage`; AC-7 |
| Link hiding taken as authorization | Display from `permissions`; 401 and 403 handled; server enforces | `RequirePermission`, `Navbar`, `client.ts`; AC-20 to AC-24 |
| XSS via API text | JSX text only | all components; AC-33, AC-49, AC-53 |
| Password kept or leaked (K1, K2) | Field emptied; mutation reset; POST body only | `AddUserForm`, `useUserMutations`, `LoginPage`; AC-8, AC-11, AC-39 |
| Request built from URL input | Closed-list parsing; `encodeURIComponent` | `useEventFilters`, `api/*.ts`; AC-27, AC-32, AC-46 |
| Account hints at login | One 401 message; 429 shows only the wait | `api/errors.ts`; AC-8, AC-9 |
| Mistaken destructive action (K14) | `ConfirmDialog` naming the user and the effect | `UsersPage`; AC-42, AC-43 |
| Retry storm against rate limits | No retry on 4xx | `app/queryClient.ts`; AC-54 |

## Acceptance criteria
Every criterion has a test whose name starts with its id, unless it says "browser" (checked by hand in the running app and recorded in the report with a screenshot).

**Structure and data**
- **AC-1** `npm run lint`, `npm run build` and `npm test` pass in `frontend/`. ESLint reports an error for a `features/events` file importing from `features/users`, and for `fetch` outside `api/client.ts` (checked with a deliberate violation; the report shows the output).
- **AC-2** After the folder move, every test that existed before passes unchanged, apart from import paths.
- **AC-3** `mock_events.json` exists only in `backend/data/`. The seed reads it by default, and the backend unit, e2e and Postgres suites pass. The built frontend bundle contains no event id (`grep evt-0 dist` finds nothing).

**Session**
- **AC-4** On load, a successful refresh and `/me` show the requested protected page. Until both finish, no protected content and no protected request are rendered or sent.
- **AC-5** On load, a 401 from refresh shows `/login`. No events or users request is sent.
- **AC-6** A signed-out visitor opening `/events`, `/events/evt-001` or `/users` lands on `/login`. After signing in, they return to the page they asked for.
- **AC-7** A return target of `//evil.com`, `/\evil.com`, `https://evil.com/x`, `javascript:alert(1)`, `/events%0a`, an empty string or a non-string leads to `/events` after login. `/events?severity=HIGH` is kept. (unit and page tests)
- **AC-8** A login 401 shows "Invalid email or password" for a wrong password, an unknown email and the disabled user (`disabled@penguwave.io`), with no other difference on the page. The password field is empty afterwards. The form uses `TextField` with linked labels, `type="password"` and `autocomplete="current-password"`. The page is not a dialog (K25, K27).
- **AC-9** A login 429 with `Retry-After: 42` shows "Too many requests. Try again in 42 seconds."
- **AC-10** After a login, a reload and a logout:
  - `localStorage` and `sessionStorage` are empty;
  - no request URL and no `location` contains the token or the password;
  - `console` was never called.
  (test and browser)
- **AC-11** The access token is sent only as `Authorization: Bearer` to `/api/*` routes outside `/api/auth/*`. It never appears in the query cache.
- **AC-12** Three requests that get 401 at the same time cause exactly one `POST /api/auth/refresh`. Each request is then retried once with the new token.
- **AC-13** Rendering the app in `StrictMode` sends exactly one refresh on load.
- **AC-14** The refresh runs inside `navigator.locks.request('penguwave-refresh', …)`. Two tabs opened together keep the session (browser).
- **AC-15** A 401 from refresh during use clears the token and the cache, and shows `/login` with "Your session has ended. Sign in again."
- **AC-16** Logout clears the token and the cache and sends `POST /api/auth/logout`. The user lands on `/login`, also when the logout request fails with a network error.
- **AC-17** After the admin logs out and the analyst logs in, no admin data is shown or cached: the analyst sees 17 events, and none of the admin's queries remain in the cache.
- **AC-18** A `logout` message from another tab clears this tab's cache and token and shows `/login`. A `login` message clears the cache and runs the refresh. Any other message is ignored. Messages hold only `type`.
- **AC-19** Back after logout does not show the previous page's data (browser).

**Permissions and navigation**
- **AC-20** Backend: `/me` returns exactly `id`, `email`, `role`, `status` and a sorted `permissions` array:
  - admin: `["events:read:all","users:manage"]`;
  - analyst and viewer: `["events:read:own"]`.
- **AC-21** Navbar, role × links (`it.each`):
  - admin: Events, Users, email, Logout;
  - analyst and viewer: Events, email, Logout, no Users;
  - signed out: no links.
  The active link has `aria-current="page"` (K31).
- **AC-22** An analyst or viewer opening `/users` sees "You do not have access to this page.", and no `/api/users` request is sent (K3).
- **AC-23** When `/api/users` answers 403, `/me` is refetched. With `permissions` lacking `users:manage`, the Users link disappears and the page shows the no-access message with no user rows.
- **AC-24** A 403 from the events API shows "You do not have access to this page." and nothing is retried.

**Events**
- **AC-25** The events page requests `/api/events?page=1&pageSize=20` and shows the columns of F2 with a severity badge. No file in `frontend/src` imports `mock_events.json` (K6). `SecurityEvent` has no `userId` (K10).
- **AC-26** Filters live in the URL:
  - `severity`, `search`, `tag` and `page` set from the URL are sent to the API and shown in the controls;
  - changing a filter resets `page` to 1;
  - an empty filter is not sent;
  - Back returns to the previous filters (test, plus browser for reload and a shared link).
- **AC-27** `severity=foo`, `page=0`, `page=abc`, `page=10001`, `tag=Bad!` and a 300-character search are dropped or cut. The request contains only valid values, and the URL is rewritten to them.
- **AC-28** Typing a search term sends one request after the debounce, and shows "Showing results for: <term> (<total> events)" as text (F11, K5 stays fixed).
- **AC-29** Next and Previous change `page`. Page 3 of 3 disables Next. A page past the end shows "No events found."
- **AC-30** `/events/:id` requests `GET /api/events/:id` and shows severity, description, asset hostname and IP, source IP, tags, timestamp and the raw JSON (F4, K12).
- **AC-31** A 404 shows "Event not found". The page looks identical for another user's event and a missing id.
- **AC-32** The route `/events/a%2Fb` requests `/api/events/a%2Fb`.
- **AC-33** Event text holding `<img src=x onerror=alert(1)>` is shown as text in the table and the detail, and no `img` element exists (K4 stays fixed).
- **AC-34** Each row's title is a link: Tab reaches it, Enter opens the detail, and Back returns to the same filters (K26).
- **AC-35** `formatTimestamp('2025-02-18T14:32:01.000Z')` returns `2025-02-18 14:32:01 UTC`. No component calls `toLocaleString`.
- **AC-36** Export requests `/api/events` with the current filters and without `page` or `pageSize`, and downloads the array. With `total` of 120 it shows that the file holds the newest 100 (F5).
- **AC-37** The events list and the detail show `LoadingState` while loading, `ErrorState` on 500 with the generic message, the wait time on 429, and "No events found." when empty (F10).

**Users**
- **AC-38** The users table shows the users from `GET /api/users`. The source has no hard-coded users or passwords, and `User` has no `password` field (K1, K10).
- **AC-39** Create:
  - sends `POST /api/users` with email, password and role (default `analyst`, F9);
  - on 201, shows "User created", refetches the list (the new user is `active`, with the server's id, K15) and closes the form;
  - after success and after failure, the password field is empty, and no mutation in the cache holds the password;
  - the field shows "15-128 characters", with `type="password"` and `autocomplete="new-password"`.
- **AC-40** Create errors:
  - 400 shows the server message next to the form;
  - 409 shows "Email already exists";
  - 429 shows the wait time.
- **AC-41** Changing a role sends `PATCH /api/users/:id` with `{ role }`, shows "Role changed" and refetches (K17).
- **AC-42** Disable opens `ConfirmDialog` naming the email and saying the user is signed out everywhere. Cancel sends nothing. Confirm sends `PATCH { status: "disabled" }`, shows "User disabled" and refetches. Enable sends at once (K14, K17).
- **AC-43** Delete opens `ConfirmDialog` naming the email and saying it cannot be undone and the events are kept. Cancel sends nothing. Confirm sends `DELETE`, shows "User deleted" and refetches (K14).
- **AC-44** A change that fails shows an alert toast:
  - 404: "User not found", and the list is refetched;
  - 409: "At least one active admin must remain";
  - 400: the self-action message.
- **AC-45** On the admin's own row, the role select, the status button and Delete are disabled, and the row says "(you)".
- **AC-46** PATCH and DELETE encode the id: `a/b?c` → `/api/users/a%2Fb%3Fc` (K20 stays fixed).
- **AC-47** The users page shows loading, error and "No users." states (F10).

**Components and global**
- **AC-48** `ConfirmDialog`:
  - it has role `alertdialog`, is named by its title and described by its text;
  - focus starts on Cancel;
  - Escape cancels;
  - after closing, focus returns to the button that opened it (test with stubs, and browser).
- **AC-49** `Toast`: success has role `status` and error has role `alert`. It closes after 5 s (fake timers) and on its close button. Hostile text is shown as text.
- **AC-50** `ErrorBoundary`: a child that throws shows the fixed message and a Reload button, and no error text.
- **AC-51** `LoadingState` has role `status`; `ErrorState` has role `alert`, and its Retry button calls `onRetry`.
- **AC-52** Each new base component has tests for variants, role, label and keyboard, as `frontend.md` requires, and is listed in `components/ui/README.md`.
- **AC-53** No file in `frontend/src` contains `innerHTML`, `dangerouslySetInnerHTML`, `console.`, `localStorage`, `sessionStorage` or `style={{` (K24, K9).
- **AC-54** A query answered with 401 after a failed refresh, or with 403, 404 or 429, is sent once. A 500 is retried at most twice.
- **AC-55** `/` redirects to `/events`. An unknown path shows the 404 page (F1).
- **AC-56** Browser check with the backend and the dev server, for admin, analyst, viewer and the disabled user. Recorded with screenshots in the report:
  - what each user sees and is refused;
  - storage and the console are free of tokens.
- **AC-57** `npm audit` result reported (not blocking until spec 6, D-58). CI passes without repository secrets.

### K findings → criteria
```
K1 AC-38   K3 AC-22   K6 AC-3, AC-25   K7 AC-4 to AC-6   K9 AC-10, AC-11, AC-53
K10 AC-25, AC-38   K11 AC-37, AC-40, AC-54   K12 AC-30   K14 AC-21, AC-42, AC-43
K15 AC-39   K17 AC-41, AC-42   K21 AC-16, AC-21   K24 AC-53   K25 AC-8   K26 AC-34
K27 AC-8 (modal removed)   K29 typed by tsc: api functions return API types and throw ApiError (AC-1)
K30 by review: EventsPage, EventDetailPage and EventsTable are separate files (AC-30)
K31 AC-21
```

## Out of scope
README and the one-command run, dependency updates (K13), the frontend CSP (K33), the frontend Node.js version (K34), `Clear-Site-Data`, a frontend `allowScripts` list, client-side idle logout, event ownership in the UI (D-13), and any backend change beyond D-104 and the seed path.
