# Shape: Spec 5b — Frontend integration

## Summary
The frontend stops running on mock data and talks to the API built in specs 2 to 4. Users sign in on a login page; the access token lives in memory only, a refresh on page load restores the session, and a route guard keeps every protected page behind it. The events page reads paged, filtered events from the API with its filters in the URL, and each event opens on its own route. The users page lists, creates, edits and deletes users through the API, with confirmations before destructive actions and a toast after every change. Server data lives in TanStack Query and is cleared on logout; authentication lives in one Context. The code is first moved into feature folders, in a commit of its own with no behaviour change, and the mock events file moves into `backend/`. Every K finding assigned to 5b is fixed in its own commit.

## Requirements covered
A-3.2, A-4.2, B-3.4, A-2.3, and the client side of A-2.2, B-2.4 and A-5.2; B-8.2 (state management, feedback); F1 to F11.
Decisions served: D-3, D-10, D-13, D-15, D-18, D-33, D-38 to D-41, D-47, D-50, D-52 to D-57, D-62, D-63, D-69, D-93, and new D-103 to D-113.
Threat-model rows: No real login, Malicious event content, Stolen session, Access beyond your role (display only), Password guessing (no account hints), Leaked secrets (console, storage).

## K findings closed here
From the spec 5a shape: K1, K3, K6, K7, K9, K10, K11, K12, K14, K15, K17, K21, K26, K27, K29, K30, K31, and the parts of K24 and K25 left to 5b (inline styles and unlabelled fields in the login form and the navbar). Each is its own commit. K13, K33 and K34 stay in spec 6.

## Research (read 2026-12-04)
- OWASP Cheat Sheets: Cross Site Scripting Prevention ("Framework Security"), DOM based XSS Prevention, HTML5 Security ("Local Storage"), Session Management (web storage warning, "Manual Session Expiration", "Clear-Site-Data", "Idle Timeout"), JSON Web Token, Cross-Site Request Forgery Prevention ("Fetch Metadata", "Client-Side CSRF", login CSRF), Authorization ("Right Location"), Unvalidated Redirects and Forwards.
- OWASP ASVS 5.0: V3 (3.2.2, 3.3.1 to 3.3.4, 3.5.1 to 3.5.3, 3.7.2), V7 (7.4.1, 7.4.4), V8 (8.3.1), V14 (14.3.1 to 14.3.3), V1 (1.2.2).
- OWASP Top 10:2025: A01, A02, A03, A05, A07, A10 touch client code.
- react.dev ("You Might Not Need an Effect", `StrictMode`, `Component` error boundaries, `createRoot` error callbacks); TanStack Query v5 guides (query keys, invalidation from mutations, retries, paginated queries, `QueryClient.clear`); React Router 7 declarative routing, `NavLink`, `useSearchParams`, `Navigate`; MDN Web Locks, BroadcastChannel, `<dialog>`; WAI-ARIA APG modal dialog; Testing Library guiding principles and query priority; MSW 3 release notes and registry entry.

Where the sources meet our decisions:
- Access token in memory, refresh token in an `HttpOnly` cookie, Fetch Metadata with `SameSite=Strict`, display-only client checks, text-only rendering: no source disagrees. The Session Management Cheat Sheet now says outright that no token belongs in `localStorage` or `sessionStorage`. The old JWT advice to use `sessionStorage` with a fingerprint cookie has been removed.
- ASVS 3.3.3 (L2) prefers a `__Host-` cookie. D-66 already chose `__Secure-` on purpose, because `__Host-` forces `Path=/`. No new conflict.
- ASVS 14.3.1 (L1): the client must clear its own data when the session ends, even if the server is unreachable. This becomes an acceptance criterion. `Clear-Site-Data` from the server is optional help; it is left to spec 6.
- React 19 blocks `javascript:` URLs in `href` and `src`, but the XSS Cheat Sheet says that does not replace validating URLs. We place no API data in URLs; the one URL we build, the return target after login, is validated (D-105).
- StrictMode runs effects twice in development. A refresh started in an effect would be sent twice, and the second request would look like reuse and revoke the session (D-62, D-64). This is why D-106 starts the refresh outside React.
- TanStack Query keeps a mutation's `variables`, which for a new user include the password, until the mutation is garbage-collected (D-112).
- jsdom implements neither `HTMLDialogElement.showModal` nor `navigator.locks`. Tests stub them; inert background and native focus return are checked in the browser only.

## Attacker-controlled input
- Everything from the API: event text, emails, server error messages.
- The URL: filters, the page number, the event id, and the return target after login.
- Messages from other tabs through `BroadcastChannel` (same origin only, but still checked against a closed list).
- The login and add-user forms.

## Threats and planned mitigations
| Threat | Mitigation |
|---|---|
| Token stolen from browser storage (K9) | Access token in a module variable only; never in storage, the query cache, the URL or logs |
| Two refreshes at once revoke the session | One in-flight refresh per tab; Web Locks across tabs; refresh on load started once, outside React (D-62, D-106) |
| Next user sees the previous user's data | Logout, a failed refresh and a change of user clear the whole query cache, even if the logout request fails; other tabs are told (D-52, D-107) |
| Open redirect after login | Return target only from router state, and only an internal path starting with a single `/` (D-105) |
| Hidden link mistaken for authorization (K3, K14) | Links follow `permissions` from `/me`, display only; every page handles the API's 401 and 403 (D-104) |
| Stale access after demotion | A 403 from the users API refetches `/me`; the nav and the page update |
| XSS through event text, emails or error messages | JSX text only; no `dangerouslySetInnerHTML`; error text shown as plain text |
| Password kept after the request (K1, K2) | Field cleared, mutation reset after the request; never in the URL or logs |
| Request built from URL input (client-side CSRF) | Filters parsed against closed lists before use; ids encoded with `encodeURIComponent`; method and path fixed in code |
| Account hints at login | One message for every 401; 429 shows the wait time only |
| Destructive action by mistake (K14) | `ConfirmDialog` before delete and disable, saying what happens |

## Decisions made in this shape
Approved by the user on 2026-12-04, recorded in `agent-os/product/decisions.md`:
- **D-103** The move into feature folders is its own commit, before any rewrite (amends D-50).
- **D-104** `GET /api/auth/me` returns `permissions`; the frontend shows links from them.
- **D-105** Login is a `/login` route; the return target comes from router state and must be an internal path (amends D-50's "login dialog").
- **D-106** One refresh at a time: a module-level promise in each tab, Web Locks across tabs, started once outside React (extends D-62).
- **D-107** Tabs tell each other about login and logout through `BroadcastChannel`.
- **D-108** Frontend tests mock `fetch` with a small route helper, not MSW.
- **D-109** Each event opens on its own route, loaded by id.
- **D-110** Export downloads every filtered event through the plain-array response, up to 100.
- **D-111** Frontend boundaries: features never import each other; only the API client calls `fetch`; checked by ESLint.
- **D-112** Queries never retry a 4xx; errors map to fixed messages in one place; passwords are cleared from forms and mutations.
- **D-113** Our own error boundary class, no `react-error-boundary`.

## Defaults (no separate decision)
- Role changes apply at once with a toast; disabling and deleting ask first (spec 4 notes).
- Search is debounced and written to the URL with `replace`; other filters and the page push a history entry, so Back works.
- `ConfirmDialog` uses the native `<dialog>` with `role="alertdialog"`, `aria-labelledby` and `aria-describedby`, and focuses Cancel first.
- A session that ends mid-use returns to `/login` with "Your session has ended. Sign in again."
- Vite proxy `xfwd: true`, and the README tells the reviewer to set `TRUST_PROXY=loopback` (D-69).
- `tsconfig.app.json` stops including `data/` once the file moves.

## Standards to add (approved)
- `frontend.md`: sessions in the browser, the return target, errors to messages, passwords in forms, feature boundaries.
- `testing.md`: a "Frontend tests" section.
- `security.md`: internal-only redirects; the client clears its own data when the session ends.

## New dependencies
| Package | Why |
|---|---|
| `@tanstack/react-query` | Server state, D-52. No install script. |

No new dev dependency (D-108).

## Out of scope
- README, one-command run, dependency updates (K13), the frontend CSP (K33) and the frontend Node.js version (K34): spec 6.
- `Clear-Site-Data` on logout, a server change that is optional under ASVS 14.3.1: noted for spec 6.
- Any backend change other than `permissions` in `/me` (D-104).
- Client-side idle logout. The server already ends idle sessions after 1 hour (D-61), and a client timer is not a control.
- An `allowScripts` list for the frontend. `npm ci` warns about `esbuild` and `fsevents`; recorded as a documentation gap for spec 6.

## Questions the documents should have answered
- D-50 said files move as they are rewritten; the session prompt asked for a separate move (resolved: D-103).
- Whether login is a page or a dialog (D-105).
- What other tabs do on login and logout (D-107).
- How the frontend learns permissions: open since spec 3 (D-104).
- Spec 5a has no `report.md`, so its acceptance results are recorded only as checked boxes in `tasks.md`.
- The frontend has no `allowScripts` list, although `npm ci` warns about two install scripts (D-43 covers only the backend).
