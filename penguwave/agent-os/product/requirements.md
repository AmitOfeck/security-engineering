# Requirements

Source of truth for what must be delivered. IDs are used by specs to trace coverage.

## Sources
| Code | Source | Location |
|------|--------|----------|
| **E** | Email with the assignment: points to the starter repository for Part 2 | Not in the repo |
| **A** | Assignment document: general guidelines and Part 2, tasks 1-7 | Not in the repo (received by email) |
| **R** | Starter repository README | `frontend/README.md` (original text summarized below) |
| **C** | API contract. Shapes and status codes are suggestions; deviations must be documented. Our full spec: `api-spec.md` | `frontend/docs/api_contract.md` |
| **B** | Welcome banner shown in the app | `frontend/src/components/WelcomeBanner.tsx` (lines 22-55) |
| **H** | Hints left in the code (comments, TODOs, sample data) | `frontend/src/pages/UsersPage.tsx` (5-11), `frontend/src/pages/EventsPage.tsx` (134), `frontend/src/components/LoginModal.tsx` (15, 26), `frontend/src/App.tsx` (13), `frontend/src/types.ts` |
| **M** | Mock data, 50 events | `backend/data/mock_events.json` (was `frontend/data/`, moved by D-33) |

Not treated as requirements: closed pull requests in the upstream starter repository.

## Context
- **A-C1** A web application used by a company's analysts. The frontend has a login modal, a user management page, and an events/alerts page, and is not connected to any backend.
- **R-C2** Node.js 18+ (raised to Node.js 26 LTS by D-35, then set to 22.23.4 by D-155). Frontend runs on `http://localhost:5173`; the contract's backend base URL is `http://localhost:3001`.

## General (assignment guidelines)
- **A-0.1** Implement the backend and make the system functional. Any language, framework, or database.
- **A-0.2** The frontend may be modified as needed.
- **A-0.3** Understandable to a software engineer who is not a security specialist.
- **A-0.4** Document decisions and assumptions.
- **A-0.5** Keep the solution clear and focused; avoid over-engineering.
- **A-0.6** Read carefully and plan before coding. Thinking, reasoning and approach are evaluated, not only the output.
- **A-0.7** Online resources and AI tools are allowed.
- **B-0.8** The backend serves the API defined in the contract (detailed in `api-spec.md`).

## Deliverables and submission
- **A-D1** Project source code.
- **A-D2** The threat description (Task 1).
- **A-D3** The README (Task 7).
- **A-D4** Submitted as one repository link containing both parts, within one week of receiving the assignment.

## Task 1 — Threat thinking (before coding)
- **A-1.1** About half a page: what could go wrong, what an attacker might try, what we protect against. Deliverable: `docs/threat-model.md` (reviewer-facing). (Also in banner.)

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
- **H-5.7** Roles in use: `admin`, `analyst`, `viewer`. A user can have status `active` or `disabled` (the sample viewer is disabled). Sample user ids are `1`-`3`, while event owners in the mock data are `usr-001` (21 events), `usr-002` (17) and `usr-003` (12). Seeding resolves this in D-19.

## Hints in the code
- **H-4.6** The event description has the comment "render rich text descriptions" above an `innerHTML` sink. Resolved in D-18.
- **H-2.6** The login modal opens automatically "on first visit" and its fetch "will fail if no backend running"; it closes even then. Replaced by an enforced login gate (K7).

## Task 6 — Storage
- **A-6.1** User information is stored persistently.
- **B-6.2** Data survives server restarts.

## Task 7 — Documentation (README)
- **A-7.1** How to run the project.
- **A-7.2** How authentication works.
- **A-7.3** How authorization is enforced.
- **A-7.4** How we would deploy securely in production (no real deployment).

## Existing functionality to keep working
The provided frontend already does these things with mock data. After connecting the backend they must still work (or be deliberately changed and documented).
- **F1** `/` redirects to `/events`; unknown paths show a 404 page.
- **F2** Events table columns: severity (colored), title, asset hostname, source IP, timestamp.
- **F3** Search across title, description and asset hostname, with a result count; severity filter (All, High, Medium, Low).
- **F4** Clicking an event opens a detail view: severity, description, asset hostname and IP, source IP, tags, timestamp, and the raw event JSON.
- **F5** Export the currently filtered events as a JSON file.
- **F6** Users page: table of email, role, status; "Add user" form with email, password and role; delete action.
- **F7** Navbar with links to Events and Users and a Login button.
- **F8** The login modal opens automatically on the first visit in a browser session (replaced by an enforced login gate, K7).
- **F9** Add-user form defaults: role `analyst`; new users are `active`.
- **F10** Empty states: "No events found." and "No users."
- **F11** While a search term is entered, the page shows "Showing results for: <term>" with the count (rendered as text, K5).

## Code review (banner)
- **B-8.1** Review the existing frontend and fix bugs, security concerns, and bad patterns.
- **B-8.2** "Improve the application — better UX, state management, and new functionality." The banner sets no priority; we do these after all required items, following A-0.5.
- **B-8.3** Backend follows security best practices.

### Known issues in the provided frontend
Found by our own review of the provided code; the assignment does not list them (it asks us to "fix any issues you find"). Verified by an independent audit. Each fix is its own commit.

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
| K9 | Token stored in `localStorage`; stored even when login fails (as the string `"undefined"`) | `frontend/src/api.ts`, `frontend/src/components/LoginModal.tsx` |
| K10 | `User` type includes `password`; `SecurityEvent` type includes `userId` (D-13) | `frontend/src/types.ts` |
| K11 | Response status never checked | `frontend/src/api.ts`, `frontend/src/components/LoginModal.tsx` |
| K12 | Missing client calls: logout, me, refresh, update user, event by id (the detail view uses list data) | `frontend/src/api.ts` |
| K13 | Dependencies with known vulnerabilities (incl. `vite`, `react-router-dom`) | `frontend/package.json` |
| K14 | Users link shown to everyone; delete without confirmation | `frontend/src/components/Navbar.tsx`, `frontend/src/pages/UsersPage.tsx` |
| K15 | New user ids generated from `Date.now()` on the client | `frontend/src/pages/UsersPage.tsx` |
| K16 | API base URL hard-coded to `http://localhost:3001` in two places | `frontend/src/api.ts`, `frontend/src/components/LoginModal.tsx` |
| K17 | No UI to change a user's role or status (contract has PATCH) | `frontend/src/pages/UsersPage.tsx` |
| K18 | The welcome banner shows assignment instructions inside the product | `frontend/src/components/WelcomeBanner.tsx` |
| K19 | Delete is an `<a href="#">` link rather than a button | `frontend/src/pages/UsersPage.tsx` |
| K20 | User id inserted into the request path without encoding | `frontend/src/api.ts` |
| K21 | No logout control anywhere in the UI | `frontend/src/components/Navbar.tsx` |
| K22 | `npm run lint` fails: `setState` called inside an effect | `frontend/src/App.tsx` |
| K23 | `noUnusedLocals` and `noUnusedParameters` turned off | `frontend/tsconfig.app.json` |
| K24 | Inline styles with hard-coded colors and pixel sizes | `frontend/src/pages/*`, `frontend/src/components/*` |
| K25 | Labels not linked to their inputs; search box and severity filter have no label | `frontend/src/pages/*`, `frontend/src/components/LoginModal.tsx` |
| K26 | Event rows open only by mouse, not by keyboard | `frontend/src/pages/EventsPage.tsx` |
| K27 | Login modal is a plain `div`: no dialog role, Escape key or focus handling; close button has no accessible name | `frontend/src/components/LoginModal.tsx` |
| K28 | Text contrast below WCAG AA (orange severity, `#999` grey) | `frontend/src/pages/*`, `frontend/src/App.css` |
| K29 | API functions return untyped JSON; `role` and `status` typed as `string` | `frontend/src/api.ts`, `frontend/src/types.ts` |
| K30 | Events page longer than one screen; detail view not its own component | `frontend/src/pages/EventsPage.tsx` |
| K31 | Active nav link computed by hand, without `aria-current` | `frontend/src/components/Navbar.tsx` |
| K32 | Export revokes the download URL immediately after `click()` | `frontend/src/pages/EventsPage.tsx` |
| K33 | No Content Security Policy for the frontend | deployment (`frontend/index.html`, reverse proxy) |
| K34 | No Node.js version declared; Vite 7 needs 22.12 or later | `frontend/package.json` |

Spec 5a starts with a second, systematic review of the frontend against `agent-os/standards/frontend.md` (bugs, security and bad patterns, as B-8.1 asks). New findings continue from K22 (D-34). That review found K22 to K34; which spec fixes each is in the spec 5a shape.

The stylesheet is marked "intentionally basic styling", which suggests styling improvements are welcome under B-8.2.

## Gaps in the sources
Not defined anywhere; decided by us and recorded in `agent-os/product/decisions.md`.
- **G1** Bonus tasks: the banner points to "bonus tasks" in the README, but none exist in the README or the repository history. Treated as non-existent (D-12).
- **G2** Analyst vs. viewer permissions are undefined (D-8).
- **G3** Event ownership: events carry a `userId`; visibility rules are undefined (D-5).

- **G4** The contract does not define: rate-limit responses, duplicate email, deleting or demoting the last admin, self-modification by an admin, password rules, or whether the event owner id is returned (D-13 to D-17).
- **G5** Only one paragraph of the email is known (the repository link). If the email contains anything else (deadline, contact, submission rules), add it under source **E**.

## Decisions
All open decisions are resolved. See `agent-os/product/decisions.md`.
