# Requirements

Source of truth for what must be delivered. IDs are used by specs to trace coverage.

## Sources
| Code | Source | Location |
|------|--------|----------|
| **A** | Assignment document, Part 2, tasks 1-7 | Not in the repo (received by email) |
| **C** | API contract. Shapes and status codes are suggestions; deviations must be documented | `frontend/docs/api_contract.md` |
| **B** | Welcome banner shown in the app | `frontend/src/components/WelcomeBanner.tsx` (lines 22-55) |
| **H** | Hints left in the code | `frontend/src/pages/UsersPage.tsx` (lines 5-11) |
| **M** | Mock data, 50 events | `frontend/data/mock_events.json` |

Not treated as requirements: closed pull requests in the upstream starter repository.

## General
- **A-0.1** Implement the backend and make the system functional. Any language, framework, or database.
- **A-0.2** The frontend may be modified as needed.
- **A-0.3** Understandable to a software engineer who is not a security specialist. Document decisions and assumptions. Avoid over-engineering.
- **B-0.4** The backend serves the API defined in the contract.

## Task 1 — Threat thinking (before coding)
- **A-1.1** About half a page: what could go wrong, what an attacker might try, what we protect against. Deliverable: `docs/threat-model.md`. (Also in banner.)

## Task 2 — Authentication
- **A-2.1** Implement a login system with username and password. The mechanism is ours to design. (Contract and UI use email: D-4.)
- **A-2.2** Users remain authenticated across pages.
- **A-2.3** Unauthenticated users cannot access protected pages.
- **B-2.4** Logout and session management.
- **C-2.5** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.

## Task 3 — Backend API
- **A-3.1** Backend handles login, manages users, exposes protected endpoints.
- **A-3.2** The frontend communicates with the backend.
- **C-3.3** Consistent error shape `{ "error": "..." }` and status codes 200/201/400/401/403/404/500.
- **B-3.4** Replace ALL mock data in the frontend with API calls: the events page AND the hard-coded users on the users page.

## Task 4 — Events
- **A-4.1** Endpoint that reads the mock event data and returns it to authenticated users only.
- **A-4.2** The events page loads its data from the backend (not from the bundled JSON).
- **C-4.3** `GET /api/events` and `GET /api/events/:id` (404 when missing).
- **C-4.4** Pagination optional.
- **B-4.5** Events may be served from the mock file or from our own storage.

## Task 5 — Authorization
- **A-5.1** Users cannot access data belonging to other users.
- **A-5.2** Users cannot perform actions they are not authorized for.
- **A-5.3** Explain how the system prevents this.
- **C-5.4** User management endpoints (`GET/POST /api/users`, `PATCH/DELETE /api/users/:id`) require admin; others get 403.
- **C-5.5** Passwords are never included in any response.
- **B-5.6** User management is full CRUD with role-based access control.
- **H-5.7** Roles in use: `admin`, `analyst`, `viewer`. A user can have status `active` or `disabled` (the sample viewer is disabled).

## Task 6 — Storage
- **A-6.1** User information is stored persistently.
- **B-6.2** Data survives server restarts.

## Task 7 — Documentation (README)
- **A-7.1** How to run the project.
- **A-7.2** How authentication works.
- **A-7.3** How authorization is enforced.
- **A-7.4** How we would deploy securely in production (no real deployment).

## Code review (banner)
- **B-8.1** Review the existing frontend and fix bugs, security concerns, and bad patterns.
- **B-8.2** Improve UX, state management, and functionality (lower priority).
- **B-8.3** Backend follows security best practices.

### Known issues in the provided frontend
Found during initial review. Each fix is its own commit.

| # | Issue | Location |
|---|-------|----------|
| K1 | Hard-coded user passwords | `frontend/src/pages/UsersPage.tsx` |
| K2 | Passwords displayed in the users table; password input is plain text | `frontend/src/pages/UsersPage.tsx` |
| K3 | No role check on the users page (TODO left in code) | `frontend/src/pages/UsersPage.tsx` |
| K4 | Event description rendered with `innerHTML` (stored XSS) | `frontend/src/pages/EventsPage.tsx` |
| K5 | Search term rendered with `dangerouslySetInnerHTML` (XSS) | `frontend/src/pages/EventsPage.tsx` |
| K6 | Events JSON bundled into the client, readable without login | `frontend/src/pages/EventsPage.tsx` |
| K7 | Login modal closes on failure and can be dismissed; no route protection | `frontend/src/components/LoginModal.tsx`, `frontend/src/App.tsx` |
| K8 | Passwords written to the browser console | `frontend/src/api.ts`, `frontend/src/components/LoginModal.tsx` |
| K9 | Token stored in `localStorage`; stored even when login fails | `frontend/src/api.ts` |
| K10 | `User` type includes `password` | `frontend/src/types.ts` |
| K11 | Response status never checked | `frontend/src/api.ts` |
| K12 | Missing client calls: logout, me, update user | `frontend/src/api.ts` |
| K13 | Dependencies with known vulnerabilities (incl. `vite`, `react-router-dom`) | `frontend/package.json` |
| K14 | Users link shown to everyone; delete without confirmation | `frontend/src/components/Navbar.tsx`, `frontend/src/pages/UsersPage.tsx` |

## Gaps in the sources
Not defined anywhere; decided by us and recorded in `docs/decisions.md`.
- **G1** Bonus tasks: the banner points to "bonus tasks" in the README, but none exist in the README or the repository history. Treated as non-existent (D-12).
- **G2** Analyst vs. viewer permissions are undefined (D-8).
- **G3** Event ownership: events carry a `userId`; visibility rules are undefined (D-5).

## Decisions
All open decisions are resolved. See `docs/decisions.md` (D-1 to D-12).
