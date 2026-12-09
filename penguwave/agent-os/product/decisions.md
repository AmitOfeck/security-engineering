# Decision log

Every non-trivial decision, with its reason and trade-off. Format: see `agent-os/standards/documentation.md`.

## Key decisions
The architectural choices that shape the system most. Start here; each links to its full entry below.

| Decision | In one line |
|---|---|
| [D-1](#d-1-backend-stack--nestjs-typescript-typeorm-sqlite) | SQLite so the reviewer needs no Docker, with code that switches to Postgres by configuration only |
| [D-3](#d-3-access-token--refresh-token) | Short-lived access token in memory, rotating refresh token in an `httpOnly` cookie |
| [D-5](#d-5-event-visibility--non-admins-see-only-their-own-events) | Non-admins see only their own events; another user's event returns 404, not 403 |
| [D-6](#d-6-permissions-are-data-enforcement-lives-in-one-place) | Permissions are data, checked in one place, never by role name |
| [D-29](#d-29-event-tags-in-a-separate-table-filterable-by-tag) | Tags in a relational table so they can be filtered in SQL on both databases |
| [D-32](#d-32-leaked-sample-passwords-are-blocked-by-the-length-rule-not-a-denylist) | Leaked sample passwords blocked by the length rule, without copying them into a denylist |
| [D-39](#d-39-a-small-base-component-library-with-variants-and-design-tokens) | A small base component library with typed variants and design tokens, built only for what the pages need |
| [D-51](#d-51-backend-ci-on-github-actions-with-a-hardened-workflow-and-dependabot) | CI runs every check on SQLite and Postgres, with a read-only token, SHA-pinned actions and delayed dependency updates |
| [D-52](#d-52-server-state-in-tanstack-query-authentication-in-react-context) | Server data in TanStack Query, authentication in one Context; the cache is cleared on logout |
| [D-54](#d-54-event-filters-live-in-the-url-query-string) | Event filters live in the URL, validated when read, so reload, Back and shared links keep the view |
| [D-63](#d-63-three-rate-limits-on-authentication) | Login limited per IP, per IP and email, and per email, without locking accounts, so guessing is slowed and nobody can lock a user out cheaply |
| [D-150](#d-150-the-access-token-is-checked-without-the-database-except-on-admin-routes) | The access token is checked without the database; only admin routes (`users:manage`) check user, session and permissions on every request, so ordinary access ends at most 15 minutes after logout or disabling |
| [D-66](#d-66-the-refresh-token-lives-only-in-a-hardened-cookie) | Refresh token only in an `httpOnly` cookie, not `localStorage`: scripts cannot read it, other sites cannot send it, it goes only to `/api/auth`, and our code never handles it |
| [D-75](#d-75-one-backend-split-into-modules-not-microservices) | One application split into modules, not microservices: the separation without the operating cost, and a ready line to split along later |
| [D-76](#d-76-three-rules-for-module-boundaries) | One responsibility per service; modules talk only through exported services, never through each other's tables; no business logic in controllers or guards |
| [D-77](#d-77-every-non-public-route-declares-what-it-needs) | Every route declares the permission it needs, and a route that forgets is refused, so authorization is deny by default like authentication |
| [D-79](#d-79-authorization-failures-in-the-security-log) | Refused requests and by-id misses are logged without telling "missing" from "someone else's", so probing shows in the log without a second, unscoped way to read events |
| [D-84](#d-84-the-scope-function-returns-all-own-or-none) | One scope function decides which events a caller may see, and every read (list, count, by id, tags) starts from it inside the SQL query |
| [D-93](#d-93-disabling-a-user-ends-all-their-sessions-a-role-change-does-not) | Disabling a user ends all their sessions at once and re-enabling brings none back; deleting removes them; a role change keeps the session and applies at once on admin routes, within 15 minutes elsewhere (D-150) |
| [D-95](#d-95-the-last-admin-rule-is-one-conditional-statement-under-an-in-process-lock) | The last-admin rule is one conditional SQL statement, and these changes run one at a time in the process, so two admins removing each other at once cannot both succeed; one instance only |
| [D-104](#d-104-get-apiauthme-returns-the-callers-permissions) | The frontend shows links from the permissions `/me` returns, never from role names; display only, the server enforces |
| [D-134](#d-134-depth-and-shape-a-radius-and-shadow-scale-cards-pills-and-a-translucent-bar) | The modern look is CSS only: a cool-neutral palette, cards, pills, short motion and a mobile reflow, with no component or markup changed (D-132 to D-137) |
| [D-105](#d-105-login-is-a-page-the-return-target-is-an-internal-path-from-router-state) | Login is a page, and the return target comes from router state and must be an internal path, so no link can redirect a user off-site |
| [D-106](#d-106-one-refresh-at-a-time-started-outside-react) | One refresh at a time, in a tab and across tabs, started outside React, so a reused refresh token never revokes a healthy session |
| [D-114](#d-114-logout-is-not-rate-limited) | Logout is never rate limited, so it always ends the session on the server; a refused logout would leave the session alive while the user believes it ended |
| [D-115](#d-115-after-a-logout-the-next-login-starts-at-events) | After a logout the next login starts at `/events`, so the next person never lands on the page the previous user had open; after an expiry the same user returns to their page |
| [D-139](#d-139-emails-are-compared-in-nfkc-form-through-one-function) | Emails are NFKC-normalised and lowercased in one function used for create, login and the rate-limit key, so a fullwidth look-alike becomes the same account; look-alikes from other scripts remain a known limitation |
| [D-140](#d-140-password-length-counts-unicode-code-points) | Password length counts Unicode code points, as NIST counts characters; documented in the API spec |
| [D-141](#d-141-an-out-of-range-page-in-the-url-is-replaced-with-the-last-page) | A page number past the end in the URL is replaced with the last page, so no one sees "Page 2 of 1" |
| [D-142](#d-142-one-command-to-run-locally-a-root-npm-script-with-concurrently) | `npm run setup` and `npm run dev` from `penguwave/` start both apps on any OS; secrets in `.env` stay a deliberate manual step |
| [D-143](#d-143-dependency-updates-inside-the-current-ranges-an-install-script-allowlist-and-a-blocking-frontend-audit) | Frontend dependencies updated inside their ranges, install scripts allowlisted as in the backend, and the production audit now blocks frontend CI |
| [D-144](#d-144-nodejs-26-declared-and-enforced-in-both-apps) | The Node.js version is declared and enforced with `engine-strict` in both apps, so the wrong version fails at install with a clear message (22.23.4 since D-155) |
| [D-145](#d-145-the-frontend-csp-is-documented-and-enforced-by-vite-preview) | A strict CSP with no inline code, enforced by `vite preview` so the build is tested against the policy the README gives for production |
| [D-153](#d-153-the-readme-labels-the-process-folders-as-optional-reading) | The README says the process folders (`agent-os/`, `CLAUDE.md`, `.claude/commands/`) are optional reading, so a grader knows what to skip |

## D-1: Backend stack — NestJS, TypeScript, TypeORM, SQLite
- **Decision:** NestJS (TypeScript) with TypeORM over SQLite. Tests with Jest and supertest. *(Amended by D-36: NestJS 12, Vitest instead of Jest.)*
- **Why:** The frontend is TypeScript, so request and response types can be shared and checked at compile time. NestJS gives dedicated places for security: guards for authentication and authorization, and a global validation pipe that rejects unknown fields. Its fixed structure lets a reviewer find things quickly. SQLite is a single file with no setup, so the reviewer can run the project with one command, and data survives restarts. TypeORM issues parameterized queries by default.
- **Alternatives:** Express (less structure, security checks easier to scatter); Python/FastAPI (two languages in one project); Postgres (closer to production but requires Docker to run).
- **Database detail:** SQLite runs without Docker or any database server: the reviewer installs dependencies and runs the project. Chosen over Postgres in Docker Compose for the simplest possible reviewer experience.
- **Database portability:** the application code is the same for SQLite and Postgres. The database is chosen by configuration only (`DB_TYPE` and connection settings), and switching is a configuration change, not a code change. To keep that true:
  - Business logic depends on repositories, never on a database driver. Only the database configuration module knows which database is used (separation of concerns).
  - Only portable column types: ids are strings (new records get application-generated UUIDs; seed users keep their fixed ids, D-19), timestamps are stored in UTC, and enum-like fields are strings validated by the application.
  - No raw SQL and no database-specific features. Case-insensitive search is written as `LOWER(column) LIKE LOWER(:term)`, which behaves the same in both.
  - Migrations use TypeORM's schema API (tables and columns described in code), not hand-written SQL, so the same migrations run on both.
  - The claim is checked, not assumed: spec 1 runs the test suite once against a local Postgres. If that is not possible, the README says portability is designed for but not verified.
- **Trade-off:** NestJS is heavier than a minimal framework. Accepted because its structure is familiar to the author and maps directly onto the security requirements. SQLite allows one writer at a time, so it does not suit production load. Portability rules give up a few Postgres conveniences (native UUID and enum types, `ILIKE`) in exchange for one codebase. In production the app would run on Postgres with a least-privilege database user; the README explains the switch.

- **Amended by D-85:** search escapes `\`, `%` and `_` with an explicit `ESCAPE '\'`; case-insensitive for ASCII on both databases.
## D-2: Authentication implemented in-house, no external identity provider
- **Decision:** Implement login, sessions and password storage in the backend.
- **Why:** The assignment says "Implement a login system" and lets us design the mechanism. Delegating to an external identity provider would skip what is being evaluated.
- **Alternatives:** An external provider (e.g. an OIDC server). Mentioned in the README as the production direction for an organization with single sign-on.
- **Trade-off:** We own password hashing, rate limiting and token handling, so they must be done carefully.

## D-3: Access token + refresh token
- **Decision:**
  - **Access token:** short-lived (15 minutes) signed JWT, returned in the login response body (matches the contract), kept in frontend memory only, sent as `Authorization: Bearer`.
  - **Refresh token:** random opaque value in an `httpOnly`, `Secure`, `SameSite=Strict` cookie with path `/api/auth`, so the browser sends it only to refresh and logout. Stored hashed in the database. Rotated on every use; reuse of an old token revokes the whole token family.
  - New endpoint `POST /api/auth/refresh` (contract deviation, documented).
  - Logout identifies the session by the refresh cookie, not the access token, so it works even after a page reload has dropped the in-memory access token (as in the contract, logout needs no Bearer header). It revokes the token family, clears the cookie, and always returns 200.
  - On page reload the frontend calls refresh to get a new access token.
  - JWT hardening: signing secret from the environment (random, at least 32 bytes), algorithm pinned to HS256 on both sign and verify, `exp` and `iat` required, malformed tokens rejected with 401.
- **Why:** A widely used, long-term pattern that scales to multiple services, since access tokens can be verified without a database lookup. Keeping the access token in memory and the refresh token in an `httpOnly` cookie means injected JavaScript cannot steal a long-lived credential.
- **Alternatives:** Server-side session cookie (simplest and instantly revocable, but ties every request to session storage); a long-lived JWT alone (cannot be revoked before expiry).
- **Trade-off:** More moving parts: refresh flow, rotation, reuse detection. A disabled user's access token would otherwise stay valid for up to 15 minutes; the auth guard therefore loads the user on each request (needed anyway for permissions, D-6), so disabling a user or changing a role takes effect immediately.
- **Amended in spec 2:** session limits (D-61), concurrent refresh (D-62), access token tied to its session (D-64), cookie prefix (D-66), origin check (D-67), JWT type, issuer and audience (D-68).

## D-4: Email as the login identifier
- **Decision:** Users log in with email and password. Emails are stored and compared lowercased, maximum 254 characters (the practical limit for an email address).
- **Why:** The contract and the existing UI both use email. Lowercasing prevents duplicate accounts that differ only in letter case. The assignment's "username" is satisfied by email acting as the username.
- **Alternatives:** A separate username field, which would require changing the contract and UI for no security benefit.
- **Trade-off:** None significant.
- **Amended by D-139:** emails are NFKC-normalised before lowercasing.

## D-5: Event visibility — non-admins see only their own events
- **Decision:** Admins read all events. Other roles read only events whose `userId` matches their own id. Reading another user's event by id returns 404, not 403.
- **Assumption:** An event's `userId` is the analyst the event is assigned to, not the person the event is about. (If it were the subject, owner-based access would tip off an insider under investigation.)
- **Why:** The assignment requires that users cannot access data belonging to other users, and events are the only user-owned data. Returning 404 avoids revealing that the event exists.
- **Alternatives:** All authenticated users see all events (simpler, but leaves the requirement untested).
- **Trade-off:** Seed users must carry the ids used in the mock data (see D-19).

## D-6: Permissions are data; enforcement lives in one place
- **Decision:**
  - Code checks permissions, never role names. Permissions are a small fixed list, e.g. `users:manage`, `events:read:all`, `events:read:own`.
  - The mapping from role to permissions is stored in the database and seeded.
  - One scope function turns the user's permissions into a query condition. Both the event list and the event-by-id query go through it, so they cannot diverge.
- **Why:** Adding users or changing what a role may do is a data change, not a code change. A single enforcement point is easy to review and to test.
- **Alternatives:** Hard-coded role checks in each endpoint (simpler, but every permission change means editing and redeploying code, and checks can drift apart).
- **Trade-off:** Adding a new kind of capability still needs code, since the permission must be checked somewhere. Slightly more structure than strictly needed for three roles.

- **Detailed in spec 3:** every route declares its permission (D-77); permissions read on every request (D-82); the scope function returns all, own or none (D-84).
## D-7: Events stored in the database, seeded from the JSON file
- **Decision:** A seed step loads `mock_events.json` into an `events` table. It is idempotent: running it again does not create duplicates.
- **Why:** Ownership filtering (D-5) belongs in the query itself, not in code after loading everything. The banner allows serving events "from your own storage".
- **Alternatives:** Read the JSON file on each request and filter in memory (fewer parts, but filtering after fetching is exactly the pattern that leaks data when someone forgets the filter).
- **Trade-off:** One extra seed step, run automatically on first start.

## D-8: Analyst and viewer have the same permissions for now
- **Decision:** Both roles get `events:read:own`. The difference is documented as reserved for future features.
- **Why:** No source defines a difference. Inventing a feature to create one adds scope nobody asked for. Because permissions are data (D-6), differentiating them later is a seed change.
- **Alternatives:** Viewer cannot export (requires moving export to the server); viewer sees a list without details.
- **Trade-off:** The `viewer` role does not demonstrate anything distinct yet.

## D-9: First admin and demo users come from environment variables
- **Decision:** The seed creates the admin and demo users with passwords read from a local, untracked `.env` file. The repository contains only `.env.example` with placeholders. The seed refuses to run if a password is missing.
- **Why:** The provided code had hard-coded passwords (K1). Replacing them with different hard-coded passwords would repeat the flaw. The original sample passwords are public forever (in the starter repository and in this repository's first commit), so they must never be used for any account; `.env.example` does not contain them.
- **Alternatives:** Generate random passwords and print them once on first run.
- **Trade-off:** The reviewer fills in `.env` before the first run; the README explains it in one step.

## D-10: Vite dev proxy for the API
- **Decision:** In development, the frontend calls `/api` and Vite proxies it to the backend on port 3001.
- **Why:** The browser sees a single origin, so the refresh cookie works with `SameSite=Strict` and no CORS configuration is needed in development.
- **Alternatives:** Cross-origin calls with CORS and credentials enabled.
- **Trade-off:** Production needs the same single-origin setup (a reverse proxy), described in the README.

## D-11: No generic query builder for events
- **Decision:**
  - The events endpoint accepts a closed list of parameters: severity, search text (max 200 characters), page (≥ 1) and page size (1-100), validated and passed as query parameters.
  - Results are sorted newest first, matching how analysts triage.
  - Without paging parameters the response is a plain array, as in the contract. With them, it is `{ items, total, page, pageSize }`, so the client knows how many pages exist.
- **Why:** Three filters do not justify a generic dynamic query layer. The assignment warns against over-engineering. Limits on search length and page size stop a single request from forcing an expensive query. Keeping the plain array as the default stays compatible with the contract.
- **Alternatives:** A generic filter/sort/paginate builder driven by the request body.
- **Trade-off:** A new filter requires a small code change.
- **Amended by D-29:** a `tag` parameter is added to the closed list.

- **Amended by D-78 and D-86:** the plain array is capped at 100; parameter rules and paging defaults.
## D-12: Bonus tasks treated as non-existent
- **Decision:** No bonus tasks are implemented on the assumption they exist.
- **Why:** The banner mentions bonus tasks in the README, but none exist in the README or the repository history.
- **Alternatives:** Ask the recruiter.
- **Trade-off:** If they existed, they are missed. Worth a one-line question to the recruiter.

## D-13: Event responses do not include the owner id
- **Decision:** Event responses follow the contract shape, which has no `userId`. The owner id stays in the database and is used only for filtering. The frontend `SecurityEvent` type drops `userId` accordingly, so the raw-data view no longer shows it.
- **Why:** The contract does not list it, and the client does not need it, even though the mock data and the original frontend type include it. Returning less data is the safer default (data minimization).
- **Alternatives:** Return `userId` so admins can see who owns an event.
- **Trade-off:** Admins cannot see event ownership in the UI. Easy to add later for `events:read:all` only.

## D-14: Two status codes beyond the contract — 409 and 429
- **Decision:** 409 Conflict for a duplicate email or an action that would leave no active admin. 429 Too Many Requests when the auth rate limit is exceeded.
- **Why:** The contract lists common codes but does not cover these cases. Using the standard codes tells the client exactly what happened.
- **Alternatives:** Return 400 for everything, staying strictly within the contract's list.
- **Trade-off:** A small, documented deviation from the contract.

## D-15: Safety rules for login and user management
- **Decision:**
  - A failed login returns the same 401 message and similar timing whether the email is unknown, the password is wrong, or the user is disabled.
  - An admin cannot delete, disable or change the role of their own account (400).
  - No action may leave the system without an active admin (409).
  - Disabling or deleting a user revokes their refresh tokens.
- **Why:** Prevents user enumeration through login responses, and prevents an admin from locking everyone out by accident.
- **Alternatives:** Allow self-modification with a confirmation step.
- **Trade-off:** Changing your own role requires another admin. Acceptable for a security tool.
- **Amended in spec 4:** disabling revokes every session, deleting relies on the cascade, a role change revokes nothing (D-93); "active admin" means an active user whose role grants `users:manage` (D-94); the rule is enforced under concurrency by D-95.

## D-16: Remove the welcome banner from the product
- **Decision:** The banner (assignment instructions) is removed from the UI. Its requirements are captured in `agent-os/product/requirements.md` under source B.
- **Why:** It is guidance for the candidate, not product content for analysts.
- **Alternatives:** Keep it, or show it only in development.
- **Trade-off:** The original instructions are visible only in the git history and the requirements document.

## D-17: Password policy — length over composition
- **Decision:** Passwords must be 12 to 128 characters. No composition rules (no forced symbols or digits). Passwords are hashed with argon2id, which, unlike bcrypt, does not silently truncate input at 72 bytes. A login for an unknown email still verifies against a dummy hash, so response time does not reveal whether the account exists (D-15).
- **Why:** Current NIST guidance favors length over composition rules, which push users toward predictable patterns. The upper limit protects the slow hash from very large inputs.
- **Alternatives:** Minimum 8 characters; composition rules; checking against a breached-password list (noted in the README as a production addition).
- **Trade-off:** Long minimums can annoy users; acceptable for an internal security tool.
- **Amended by D-60:** minimum raised to 15 characters.

## D-18: Event descriptions are rendered as plain text
- **Decision:** Descriptions are displayed as text, never parsed as HTML. Line breaks are preserved with CSS.
- **Why:** The code has a "render rich text descriptions" comment above an `innerHTML` sink (stored XSS, K4). Security event text often quotes attacker-controlled content (commands, URLs, payloads), so it must never be executed. None of the 50 mock descriptions contain markup, so nothing is lost.
- **Alternatives:** Keep rich text and sanitize it with an HTML sanitizer library, allowing a small set of tags.
- **Trade-off:** No formatting (bold, links) in descriptions. A sanitizer can be added if a real need appears; the README notes this.

## D-19: Seed users mapped to the mock event owners
- **Decision:** The seed creates four users, with passwords from `.env` (D-9):

  | Id | Email | Role | Status | Events owned |
  |----|-------|------|--------|--------------|
  | `usr-001` | `admin@penguwave.io` | admin | active | 21 |
  | `usr-002` | `analyst@penguwave.io` | analyst | active | 17 |
  | `usr-003` | `viewer@penguwave.io` | viewer | active | 12 |
  | `usr-004` | `disabled@penguwave.io` | analyst | disabled | 0 |

  New users created through the API get random UUIDs on the server.
- **Why:** The mock events are owned by `usr-001` to `usr-003`, so seed users need those ids for ownership filtering (D-5) to show real results. The emails and roles follow the sample users in the provided code. In that code the viewer is disabled; here the viewer is active so it can log in and demonstrate "own events only", and a separate disabled user demonstrates that disabled accounts cannot log in.
- **Alternatives:** Keep the viewer disabled as in the sample (then nobody can demonstrate viewer access); rewrite the mock data's owner ids.
- **Trade-off:** Seed ids use a different format from API-created ids. Harmless, since ids are opaque strings.

## D-20: Deleting a user keeps their events; ids are never reused
- **Decision:** Deleting a user removes the account and revokes its tokens. Events it owned stay in the database, visible only to admins (`events:read:all`). User ids are random UUIDs (or the fixed seed ids) and are never reused, so a new account can never inherit someone else's events.
- **Why:** Security events are incident records and must not disappear when an analyst leaves. Reused or sequential ids would silently hand one person's events to another.
- **Alternatives:** Soft-delete users; block deleting a user who still owns events; reassign events on delete.
- **Trade-off:** Orphaned events need an admin to handle them. Reassignment is not built (no source asks for it).

## D-21: Security events are logged as structured JSON
- **Decision:** Login success and failure, refresh-token reuse, permission denials and every user-management action are logged as one JSON line each (time, actor id, action, target id, IP, result) to standard output. Passwords, tokens and request bodies are never logged.
- **Why:** A security tool needs a record of who did what. JSON encoding escapes newlines and control characters, so attacker-controlled strings cannot forge log lines. Standard output is what container platforms collect.
- **Alternatives:** An append-only audit table in the database; tamper-evident (hash-chained) audit storage.
- **Trade-off:** Logs are not queryable in the app and not tamper-evident. The README describes shipping them to a central store in production.

- **Amended by D-79:** 403s and by-id 404s on events are logged; 400s are not.
- **Amended by D-97:** user-management lines carry a typed `changes` field and never an email.

## D-22: The seed hashes passwords in spec 1
- **Decision:** The argon2id hashing function arrives in spec 1, because the seed creates users with passwords. Password verification and the dummy hash (D-17) stay in spec 2.
- **Why:** A seed that stores users needs hashed passwords from day one; storing plain text even temporarily would contradict D-9 and D-17.
- **Alternatives:** Seed users only in spec 2 (spec 1 would have no users to show persistence).
- **Trade-off:** Spec 1 adds the `argon2` dependency one spec early.

## D-23: Each spec adds its own environment variables
- **Decision:** `backend/.env.example` is created in spec 1 with spec 1's variables. Every later spec adds the variables it introduces. Spec 6 only checks that the file is complete.
- **Why:** Spec 1 already reads configuration from the environment; the project must be runnable after every spec.
- **Alternatives:** Write the whole file in spec 6, as the roadmap first said.
- **Trade-off:** None significant.
- **Completed by D-146:** a test keeps `.env.example` equal to the variables the config reads.

## D-24: Node.js 22 LTS
- **Decision:** The project requires Node.js 22 LTS, declared in `package.json` `engines`. This deviates from the starter README's "Node.js 18+" (R-C2).
- **Why:** NestJS 11 requires Node.js 20 or later, and Node.js 18 no longer receives security updates.
- **Alternatives:** An older NestJS version that still supports Node.js 18 (unsupported runtime for a security project).
- **Trade-off:** A reviewer on Node.js 18 must upgrade; the README states it up front.
- **Superseded by D-35:** Node.js 26 LTS.

## D-25: A public health endpoint is spec 1's only route
- **Decision:** `GET /api/health` returns `{ "status": "ok" }`, with no version, database or environment details, and is explicitly marked public. The validation pipeline is tested through a controller that exists only in the test code.
- **Why:** The global pipeline (validation, errors, body limit, headers) needs a route to be tested. A health check is also what a production platform probes.
- **Alternatives:** No route until spec 2 (the pipeline would ship untested).
- **Trade-off:** One extra public route, returning nothing sensitive.

## D-26: The seed is insert-only
- **Decision:** The seed creates missing records and never updates existing ones. A seed user's password is read and checked (12-128 characters, D-17) only when that user is created. If a required password is missing at that moment, startup fails with a clear message.
- **Why:** Running the seed on every start (D-31) must not reset passwords or undo changes made through the API. The same length check also rejects the leaked sample passwords (D-32).
- **Alternatives:** Update existing users from `.env` on every start (silently overwrites admin changes).
- **Trade-off:** Changing a seed user's password in `.env` after the first start has no effect; delete the local database to reseed.
- **Amended by D-102:** seed users are created only while the users table is empty, so a user deleted through the API is never created again.

## D-27: JSON request body limit of 10 kB
- **Decision:** JSON bodies are limited to 10 kB. Larger bodies get `413 { "error": "Payload too large" }`. 413 is a documented deviation from the contract's status list.
- **Why:** The largest legitimate body (creating a user) is under 1 kB. A small limit stops memory and parsing abuse before validation runs.
- **Alternatives:** Express's default of 100 kB; 1 MB.
- **Trade-off:** Any future endpoint with larger bodies needs its own limit.

## D-28: Timestamps stored as ISO-8601 UTC strings
- **Decision:** Every timestamp is stored as a string in the exact format of JavaScript's `toISOString()` (`2025-02-18T14:32:01.000Z`). Event timestamps from the mock file are normalized to this format.
- **Why:** Date column types behave differently in SQLite and Postgres (text versus a native type with time-zone conversion in the driver). One fixed-width UTC string format is identical in both, and string order equals time order, so sorting and comparisons work without conversion (D-1).
- **Alternatives:** A native timestamp column (driver-dependent time-zone handling); integer epoch milliseconds (not human-readable).
- **Trade-off:** API responses include milliseconds, unlike the mock data. Still valid ISO-8601.

## D-29: Event tags in a separate table, filterable by tag
- **Decision:** Tags are stored in an `event_tags (eventId, tag)` table with an index on `tag`. Spec 3 adds an optional `tag` query parameter to `GET /api/events`, filtered with an `EXISTS` subquery so rows are not duplicated and paging stays correct. Tags of a page are loaded with one extra query. This amends D-11's closed list of parameters.
- **Why:** Filtering by tag is a natural analyst action and falls under "improve the application" (B-8.2). Doing it in SQL needs a relational table: JSON columns would require database-specific functions (breaking D-1) or fragile text matching.
- **Alternatives:** A JSON column (simplest read, no efficient tag filter); a comma-separated column (breaks on commas).
- **Trade-off:** One extra table, and one extra query per page to load tags. A small deviation from the contract, which defines no event filters.

## D-30: Security logging through NestJS's built-in JSON logger
- **Decision:** The app uses NestJS 11's `ConsoleLogger` in JSON mode for all logs. A small security-log service writes D-21's fixed fields through it.
- **Why:** It produces one JSON line per entry, with escaping, without a new dependency.
- **Alternatives:** `pino` through `nestjs-pino` (excellent, but an extra dependency for this scale); writing to standard output by hand.
- **Trade-off:** Fewer features than a dedicated logging library (no log levels per module, no transports). Not needed here.

## D-31: Migrations and seed run on every start
- **Decision:** On startup the app runs pending migrations, then the insert-only seed (D-26).
- **Why:** The reviewer runs one command and gets a working system (D-7). Because the seed never overwrites, running it every time is safe.
- **Alternatives:** Separate manual commands (an extra step for the reviewer).
- **Trade-off:** In production, migrations would run as a separate deployment step; the README notes this.

## D-32: Leaked sample passwords are blocked by the length rule, not a denylist
- **Decision:** The seed does not keep a list of the leaked sample passwords. They are rejected because every seed password must be 12-128 characters (D-17), and all three leaked passwords are shorter than 12.
- **Why:** The provided frontend shipped three plain-text passwords (K1). They are public forever: in the starter repository, in this repository's first commit, and in the JavaScript bundle any visitor can read. An attacker would try them first, so they must never protect a real account (D-9). The length rule already blocks them, so no extra code is needed.
- **Alternatives:**
  - A denylist of the three passwords in the seed code. Rejected: it copies the leaked secrets into a second place in the codebase, and adds code that the length rule already covers.
  - A denylist stored as hashes. Rejected: extra mechanism for three values that are already blocked.
  - Checking every password against a breached-password service (for example Have I Been Pwned's k-anonymity API), as NIST 800-63B recommends. Not built: it adds an external dependency at startup. Noted in the README as the production direction.
- **Trade-off:** The protection holds only while the leaked passwords stay shorter than the minimum length. If the minimum were lowered to 8 characters or fewer, at least one of them would be accepted again. A spec 1 test checks that passwords shorter than 12 characters are rejected, which covers all three.

## D-33: The seed reads the events file from the frontend folder until spec 5
- **Decision:** In spec 1 the seed reads `frontend/data/mock_events.json` where it is today (configurable through `SEED_EVENTS_FILE`). In spec 5, when the frontend stops importing the file (K6), it moves into `backend/` with `git mv` and the default path is updated.
- **Why:** The events page imports the file directly; moving it now would break the frontend build, and every spec must leave the system runnable. After spec 5 the seed data belongs only to the backend and never reaches the browser.
- **Alternatives:** Copy the file into `backend/` now (two copies that can drift apart until spec 5).
- **Trade-off:** Until spec 5 the backend reads a file from the frontend folder.

## D-34: Spec 5 starts with a code review against a frontend standard
- **Decision:** A frontend standard (`agent-os/standards/frontend.md`) defines how frontend code is written. Spec 5 begins with a systematic review of the whole frontend against it, covering bugs, security and bad patterns. New findings are numbered from K22 and, like K1-K21, each is fixed in its own commit. How to manage state (B-8.2) is decided in the spec 5 shape.
- **Why:** The banner asks to fix "bugs, security concerns, bad patterns" (B-8.1) and to improve "state management" (B-8.2). K1-K21 came from a security-focused review, so code-quality problems may be missing, and no spec owned state management.
- **Alternatives:** Fix only K1-K21 (leaves bad patterns unexamined); review without a written standard (findings depend on taste and are hard for a reviewer to check).
- **Trade-off:** More work in spec 5, and possibly more commits. The standard keeps the review bounded to stated rules.

## D-35: Node.js 26 LTS
- **Decision:** The backend requires Node.js 26 (`engines.node` `>=26`, `backend/.nvmrc`). Supersedes D-24.
- **Why:** In December 2026, Node.js 26 is the Active LTS line; Node.js 22 is in maintenance. The NestJS 12 CLI needs Node.js 22.22 or later, and its installation fails with npm 10, which Node.js 22 ships; Node.js 26 ships npm 11.
- **Alternatives:** Node.js 24 (maintenance LTS, also ships npm 11); Node.js 22 with a manual npm upgrade (an extra step for the reviewer on an older line).
- **Trade-off:** Native modules (`better-sqlite3`, `argon2`) must support Node.js 26; checked when they are added (T8, T10). A reviewer on an older Node.js must upgrade.
- **Superseded by D-155:** the project now runs on Node.js 22.23.4.

## D-36: NestJS 12, ESM, Vitest and oxlint
- **Decision:** The backend uses NestJS 12, the current major version, with the toolchain its CLI generates: an ES module project, Vitest with supertest for tests, and oxlint (type-aware) for linting, plus Prettier. Amends D-1 (Jest) and D-24 (NestJS 11).
- **Why:** The instructions ask for current, idiomatic NestJS. NestJS 12 packages are ESM only; Jest's ESM support is still experimental, while Vitest runs ESM natively and is what NestJS now scaffolds. Following the framework's defaults keeps the project familiar to anyone who generates a new NestJS app.
- **Alternatives:** NestJS 11 with CommonJS, Jest and ESLint (still patched, but no longer the current version); NestJS 12 with Jest (fighting the framework's module format).
- **Trade-off:** Relative imports need a `.js` suffix, and some older libraries assume CommonJS. Tests use `vi.fn()` instead of `jest.fn()`.

## D-37: No vendor telemetry or agent files from the scaffold
- **Decision:** The packages `@nestjs/observe` (application monitoring that sends traces, logs and metrics to a hosted service) and `@nestjs/mau` (a hosted deployment platform) are removed, together with the `deploy` script. The agent instruction files the CLI generated (`AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/`) and its template README are removed.
- **Why:** A security tool should not ship a dependency whose job is to send its data to a third party, and the assignment asks for few dependencies. The agent files tell coding agents to promote sign-ups and add external services; project instructions already live in `penguwave/CLAUDE.md`.
- **Alternatives:** Keep Observe unlinked (it sends nothing until configured, but stays an unneeded dependency that is one setting away from sending data).
- **Trade-off:** No hosted monitoring. The README describes shipping JSON logs to a central store instead (D-21).

## D-38: Spec 5 splits by dependency on the API; 5a runs in parallel with specs 2-4
- **Decision:** Spec 5 becomes two specs. **5a** holds the frontend work that does not need the new API: the code review against `frontend.md` (D-34), the K items that can be fixed without the API (at least K4, K5, K8, K16, K18, K19, K20; the 5a shape confirms the list), and the base component library (D-39 to D-41). It may run at the same time as specs 2 to 4. **5b** holds everything that needs the API: login gate and token handling, events and users pages from the API, the remaining K items, and moving `mock_events.json` (D-33). It starts after spec 4. This is the one exception to the roadmap rule "do not build parts of a later spec early".
- **Why:** About half of spec 5 has no dependency on the backend, so waiting for spec 4 wastes time. Splitting by dependency, rather than into "app shell" and "pages" as first planned, means each part ends with a runnable system: 5a still runs on the mock data, and 5b switches to the API only when every endpoint exists. The events page keeps importing the JSON until 5b, because removing it earlier would leave the page empty (K6).
- **Alternatives:** Keep spec 5 whole, after spec 4 (simplest order, but slower); split into 5a "auth and app shell" and 5b "pages" (both parts need the API, so neither can start early).
- **Trade-off:** Specs 2 to 4 may still move items between specs (as D-22 to D-33 did), so a 5a change may need a small adjustment in 5b. Two frontend specs instead of one.

## D-39: A small base component library with variants and design tokens
- **Decision:** Shared UI pieces live in `frontend/src/components/ui/` as a small base component library. Each component has typed variants (for example `Button` with `variant: 'primary' | 'secondary' | 'danger'` and `size`), and all colors, spacing, radii and font sizes come from design tokens. The first set is only what the required pages need: `Button`, `TextField`, `Select`, `Badge` (event severity), `Table`, `ConfirmDialog`, and loading, error and empty states. A component is added when a page needs it, not in advance. Built in 5a; the pages are rebuilt on top of it in 5b, together with the switch to the API, rather than refactored twice. *(Amended by D-47: pages switch to each component in 5a; `ConfirmDialog` and the loading and error states move to 5b.)*
- **Why:** Several required fixes are really missing building blocks: delete as a button (K19), confirmation before destructive actions (K14), labelled fields and password inputs (K2, `frontend.md`), loading, error and empty states (F10), colored severity (F2). Building each once, correctly, means every page gets them right and a reviewer checks the rule in one place. Tokens replace the hard-coded colors in the "intentionally basic" stylesheet. Because the library serves required items, it is not an extra under B-8.2, and its size stays bounded by A-0.5.
- **Alternatives:** Fix each page in place without shared components (fewer files, but the same fix repeated and easy to miss on the next page); a full design system with many components built ahead of use (over-engineered for four pages).
- **Trade-off:** One more folder and a few small files before the pages benefit. Pages rebuilt in 5b change more lines at once, so K fixes made in 5a stay in their own commits first.
- **Amended by D-117:** the components live in `src/shared/components/<name>/`, one folder each.

## D-40: Plain CSS with tokens as custom properties; no UI framework or styling library
- **Decision:** Tokens are CSS custom properties in `frontend/src/styles/tokens.css`. Component styles use CSS Modules, which Vite supports without any dependency. Variants map to class names through a typed lookup object. Interactive pieces use native elements, such as `<dialog>` for `ConfirmDialog` (focus handling and Escape to close are built in). No Tailwind, no class-variance-authority, no headless UI library such as Radix.
- **Why:** The tech-stack standard keeps the given stack unless a spec justifies a new library, and the assignment asks for few dependencies (K13 already lists vulnerable ones). The variant and token patterns of those libraries are easy to follow with plain CSS and TypeScript at this size.
- **Alternatives:** Tailwind with class-variance-authority (common in larger design systems, but adds build tooling and a utility-class vocabulary for a handful of components); Radix primitives (strong accessibility, but several packages for one dialog and a few selects).
- **Trade-off:** Accessibility of custom pieces is our responsibility; native elements cover most of it. Without a utility framework, layout styles are written by hand.

## D-41: No Storybook; components are covered by tests
- **Decision:** No Storybook. Each base component has Vitest and React Testing Library tests for its variants, its accessibility basics (role, label, keyboard) and its states. A short README in `frontend/src/components/ui/` lists the components and their variants.
- **Why:** For fewer than ten components, Storybook adds a second build, several dependencies and configuration to maintain, while tests give the reviewer the same overview and also fail when a component breaks. Vitest is already the project's test runner (D-36).
- **Alternatives:** Storybook (visual catalog, useful for a larger library or a design team); no component tests (faster, but the rules in D-39 would be unchecked).
- **Trade-off:** No visual catalog to browse; the pages themselves show the components.

## D-42: TypeORM 1.x
- **Decision:** The backend uses TypeORM 1.x (the current major version) through `@nestjs/typeorm` 12, with `better-sqlite3` 13 as the SQLite driver. Relations use TypeORM's `Relation<T>` type so ES module imports between entities do not break at load time.
- **Why:** Consistent with building on current NestJS (D-36); `@nestjs/typeorm` 12 supports it, and it runs on Node.js 26 (D-35).
- **Alternatives:** TypeORM 0.3 (older, more examples online; choosing it would need a reason to skip the current version).
- **Trade-off:** Fewer third-party examples written for 1.x.

## D-43: Dependency install scripts run only from an explicit, version-pinned list
- **Decision:** npm 11 blocks install scripts of dependencies unless they are listed in `allowScripts` in `package.json`. Only `better-sqlite3@13.2.0` is allowed (it builds its native SQLite binding). `fsevents` (an optional macOS file watcher pulled in by the test tooling) is denied.
- **Why:** Install scripts run arbitrary code on the developer's machine at install time, a common supply-chain attack path. Pinning the approval to an exact version means an upgraded package must be reviewed and approved again.
- **Alternatives:** Allow all install scripts (npm's old default); `--ignore-scripts` everywhere (the SQLite driver would not work).
- **Trade-off:** Upgrading `better-sqlite3` (and later `argon2`) needs one extra approval step.

## D-44: The seed accepts "unknown" as an event IP
- **Decision:** The seed accepts `assetIp` and `sourceIp` values that are a valid IP address or the exact word `unknown`. Anything else fails the seed. The value is stored and returned unchanged.
- **Why:** The seed's IP validation found that mock event `evt-024` (a certificate seen in Certificate Transparency logs, with no known host) uses `unknown` for both fields. Keeping the word keeps the data and the contract's string type as they are, while every other value is still checked.
- **Alternatives:** Store `null` for unknown (cleaner data, but the API would return `null` where the contract shows a string, and the frontend must handle it); accept any string (loses the check that found this).
- **Trade-off:** Consumers of the API must treat `unknown` as "no address", not as an IP.

## D-45: The Postgres portability check runs in a throwaway Docker container
- **Decision:** `npm run test:e2e:postgres` starts a Postgres 18 container (image pinned by digest, port bound to `127.0.0.1` only, a random password per run), runs the same e2e suite with `DB_TYPE=postgres`, and always removes the container. Each test file starts from an empty schema, and files run one at a time in this mode. The schema reset lives in test setup, never in the application.
- **Why:** D-1 requires checking, not assuming, that the code runs on Postgres by configuration alone. A container needs nothing installed or changed on the machine beyond Docker, and a reviewer can repeat it with one command. The app and the default run stay on SQLite.
- **Alternatives:** A local Postgres installation (changes the developer's own database setup); skipping the check and stating it is unverified.
- **Trade-off:** Needs Docker for this optional check. The tests that restart the built app as a separate process still use SQLite files, so startup and restart behaviour is verified on SQLite only.

## D-46: Spec 5a fixes every known issue that needs no API
- **Decision:** Spec 5a fixes the required K4, K5, K8, K16, K18, K19 and K20, plus K2 (no password column, masked password field), K22 (lint error), K23 (strict unused-code checks), K28 (contrast) and K32 (export download). Each fix is its own commit. K1, K10 and K14 stay in 5b.
- **Why:** None of these needs the backend, and each makes the app safer or the build honest now. K22 and K23 must come first, because `frontend.md` requires lint and build to pass before every commit. K1 and K10 remove the hard-coded users and the `password` field, which 5b replaces with API data anyway. Removing them in 5a would split K10 across two specs.
- **Alternatives:** Only the required list (K2, K28 and K32 would wait for no reason); also K1, part of K10 and the K14 confirmation on the mock users page (more commits in 5a, and K10 and K14 split across two specs).
- **Trade-off:** The hard-coded sample passwords stay in the source until 5b. The app is not deployed in between, and the passwords are already public in the starter repository.

## D-47: Pages switch to each base component as soon as it is built
- **Decision:** In spec 5a, each base component is built and the current pages switch to it in the same commit. Spec 5b then changes the data source, not the markup. The 5a set is `Button`, `TextField`, `Select`, `Badge`, `Table` and `EmptyState`. `ConfirmDialog` and the loading and error states are built in 5b, the first spec that uses them. Amends D-39, which planned to build all of them in 5a and rebuild the pages in 5b.
- **Why:** `frontend.md` says a component joins the library when a page needs it. A component with no consumer cannot be checked in the running app, and can drift from what the pages need. Moving the pages now also fixes most of K24 (inline styles) and K25 (unlabelled fields) in 5a.
- **Alternatives:** Keep D-39 as written: build every component in 5a and leave the pages until 5b (the components sit unused for three specs).
- **Trade-off:** The mock pages are restyled in 5a and get their data logic replaced in 5b, so the same files change twice. The second change is about data, not markup, so the overlap is small.

## D-48: Design tokens keep the current look and fix only failing contrast
- **Decision:** `tokens.css` turns the colors, spacing, radii and font sizes already in `App.css` into custom properties. Only colors that fail WCAG AA contrast (4.5:1 for normal text) change: the orange severity color and the `#999` grey text (K28).
- **Why:** The fixes and components are the point of 5a; a visual redesign is not required and costs design time (A-0.5). Contrast failures are an accessibility bug, so they are fixed.
- **Alternatives:** A new palette and spacing scale for a security operations tool (looks better, but is a separate design project).
- **Trade-off:** The app keeps its "intentionally basic" look. A later redesign only needs to change the token values.

## D-49: Frontend test tools: Vitest, React Testing Library, user-event, jest-dom, jsdom
- **Decision:** The frontend's dev dependencies gain `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` and `jsdom`, with an `npm test` script.
- **Why:** D-41 replaces Storybook with component tests, and `frontend.md` requires tests for variants, accessible role and label, and keyboard use. Vitest matches the backend (D-36). `user-event` sends real key presses, which keyboard tests need. `jest-dom` gives readable checks such as `toHaveAccessibleName`.
- **Alternatives:** Without `user-event` and `jest-dom` (two fewer packages, but keyboard tests would fire synthetic events and checks would be harder to read); `happy-dom` instead of `jsdom` (faster, but less complete).
- **Trade-off:** Five dev dependencies. None of them reaches the production bundle.
- **Amended by D-118:** tests live in a `tests/` folder and end in `.spec.ts(x)`.

## D-50: From spec 5b, the frontend is organized by feature
- **Decision:** Spec 5b moves the frontend from a flat layout (`pages/`, `components/`, one `api.ts`) to folders by feature:
  - `src/api/`: `client.ts` (the only `fetch`, status checks, one refresh on 401) and one file per resource (`auth.ts`, `events.ts`, `users.ts`).
  - `src/auth/`: the in-memory token, the auth state and hook, the route guard and the login dialog.
  - `src/features/events/` and `src/features/users/`: each page with its own components and hooks (for example `EventsTable`, `EventDetail`, `useEvents`).
  - `src/components/ui/` and `src/styles/` stay as they are.
  No barrel `index.ts` files: code imports the file that defines what it uses. Until 5b the current layout stays, and files move when 5b rewrites them, not in a separate move.
- **Why:** In 5b each page gains API calls, loading and error states, hooks and split-out components (K30), and authentication gains several pieces of its own. Keeping what belongs to one feature in one folder makes each area easy to find and review. Splitting `api.ts` by resource keeps the rule "only the API layer calls `fetch`" (`frontend.md`) while the file grows.
- **Alternatives:** Keep the flat layout (fine for today's three pages, but `pages/` and `api.ts` would mix several concerns after 5b); a full module structure with `api/`, `components/`, `hooks/` and constants inside every module and barrel files everywhere (suits a large dashboard with many teams, over-engineered for three pages, and barrels can pull whole modules into the first bundle); move the files now (the pages are rewritten in 5b anyway, so they would move twice).
- **Trade-off:** 5b commits change paths as well as code, so a few diffs show as moved files. Two folder levels for a small app.
- **Amended by D-103:** the move is its own commit, before any rewrite. **Amended by D-105:** login is a page, not a dialog. **Amended by D-116:** each feature folder has `api/`, `hooks/` and `components/`, and the API calls move into their feature.
- **Amended by D-117, D-120:** `features/` is now `pages/`; barrels for shared components and `lib/auth` only.

## D-51: Backend CI on GitHub Actions, with a hardened workflow and Dependabot
- **Decision:** A GitHub Actions workflow runs on every pull request and every push to `main` that touches `penguwave/backend/`. From a clean `npm ci` it runs build, lint, unit tests, e2e tests on SQLite, the same e2e suite on Postgres (`npm run test:e2e:postgres`, the same Docker-based command as on a developer machine, D-45), and `npm audit`. The audit fails the run only for high or critical findings in production dependencies; the full report, including dev tooling, is printed but does not fail the run. The workflow token is read-only, the checkout keeps no credentials, every action is pinned to a full commit SHA, and the workflow needs no secrets. Dependabot proposes weekly, grouped updates for the backend's npm packages and for the pinned actions, and waits 7 days after a release before proposing it. The workflow and Dependabot files live in the repository root's `.github/`, the only place GitHub reads them. The frontend joins the CI when spec 5 adds its tests (done in D-58).
- **Why:** The checks that run locally after every task now run on a clean machine for every change, so a passing build no longer depends on one laptop, and the Postgres check (D-1) runs on every change instead of by hand. The CI runs third-party code (dependencies and actions), so it gets the least privilege it needs: a tag can be moved to other code, a commit SHA cannot. Failing on every audit finding, including tooling that never reaches production, would teach people to ignore the check. Dependabot keeps the pinned versions from going stale (K13); the waiting period skips releases that are pulled back soon after publishing, a common sign of a compromised package.
- **Alternatives:** No CI (checks depend on discipline); CI inside spec 2 (mixes delivery tooling with authentication); actions pinned by tag (simpler, but trusts whoever controls the tag); a Postgres service container (less like the local command); code scanning such as CodeQL (more run time and false positives than this project size justifies).
- **Trade-off:** Each run takes a few minutes and builds the native modules. SHA pins are unreadable without the version comment and need Dependabot to stay current. The repository-level `.github/` is outside `penguwave/`, because GitHub reads workflows only there.

## D-52: Server state in TanStack Query, authentication in React Context
- **Decision:** From spec 5b, data from the API (events, users, the current user) is fetched and cached with TanStack Query. Authentication state lives in one React Context in `src/auth/`. Short-lived UI state (an open dialog, a form being typed) stays in the component or its hook. No Redux.
  - On logout, on a failed refresh and when another user logs in, the whole query cache is cleared, so one user never sees data cached for another.
  - The cache lives in memory only; it is never persisted to `localStorage` or `sessionStorage`.
  - The access token is not stored in the query cache; it stays in the auth module's memory (D-3).
  - After a change (edit role or status, add or delete a user), the affected queries are invalidated and refetched instead of patched by hand.
- **Why:** The banner asks to improve state management (B-8.2). Almost all state in this app is a copy of server data, and TanStack Query handles exactly that: loading and error states (F10), caching, refetching after a change, and cancelling stale requests. Authentication is the one piece of app-wide client state, and a Context is enough for it. This separates server state from UI state, without the setup of a full store. It is one dependency, justified here as `tech-stack.md` requires.
- **Alternatives:** React only, with hand-written hooks using `useState` and `useEffect` (no dependency, but loading, errors, races and refetching are written by hand for every call); Redux Toolkit with RTK Query (the same server-state ideas plus a global store, slices and more setup, which three pages without shared client state do not need, A-0.5).
- **Trade-off:** One new dependency to keep updated. Cached data must be cleared deliberately on logout, which is a rule to follow and test, not something the library does by itself.

## D-53: Authentication state is a typed union, not separate flags
- **Decision:** The auth Context exposes one value: `{ status: 'loading' }` while the refresh on page load runs, `{ status: 'authenticated', user }` after it succeeds, and `{ status: 'anonymous' }` otherwise. The route guard and the navbar switch on `status`. The same pattern is used for any other state with more than two flags.
- **Why:** With separate `isLoading`, `isAuthenticated` and `user` values, impossible combinations can exist (authenticated with no user, or loading and authenticated at once), and the guard could briefly let a page render before the refresh finishes. A union makes each state explicit, and TypeScript only allows reading `user` when the status is `authenticated`.
- **Alternatives:** Separate boolean flags (simpler to write, but allow invalid combinations).
- **Trade-off:** Code checks `status` before using `user`, a little more verbose than reading a flag.

## D-54: Event filters live in the URL query string
- **Decision:** The events page keeps its search term, severity, tag and page in the query string (`/events?severity=HIGH&search=...`) through `useSearchParams`. Values are parsed and validated when read: an unknown severity or an invalid page falls back to the default, and the search term is cut to the API's 200-character limit. Changing a filter resets the page to 1.
- **Why:** Reloading the page, the Back button and a shared link keep what the analyst was looking at. The same values are already sent to the API in its query string (D-11), so the URL shows nothing new.
- **Alternatives:** Component state (the current behavior; filters are lost on reload and navigation).
- **Trade-off:** Search terms appear in the browser history. Accepted, because the user who typed them is the one who sees the history, and the API request already carries them.

## D-55: Timestamps are shown in UTC, with a label
- **Decision:** One helper, `formatTimestamp`, formats every timestamp from the API (ISO-8601 UTC, D-28) as UTC with an explicit label, for example `2025-02-18 14:32:01 UTC`, using `Intl.DateTimeFormat` with `timeZone: 'UTC'`. No component formats a date by itself, and the client never shifts time zones by hand.
- **Why:** Security analysts compare event times with logs from other systems, which are usually in UTC. One fixed zone removes doubt when two analysts in different time zones discuss the same event. Today the page calls `toLocaleString()`, which shows a different time for each viewer and no zone at all.
- **Alternatives:** The browser's local time (easier to read for one person, ambiguous between people); UTC with local time in a tooltip (both, at the cost of more code).
- **Trade-off:** A user who thinks in local time converts mentally.

## D-56: Thin components; logic lives in hooks
- **Decision:** From spec 5b, data fetching, changes, filtering, computed values and multi-step form flows live in hooks inside the feature folder (for example `src/features/events/useEvents.ts`, `useEventFilters.ts`). Components mostly render what the hooks return. Visual state, such as whether a dialog is open, may stay in the component. One concern per hook.
- **Why:** The events page is already longer than one screen (K30). Moving logic into hooks keeps components readable, lets the logic be tested without rendering, and gives a reviewer one place to check, for example, that the cache is cleared on logout (D-52).
- **Alternatives:** Logic inside the components (fewer files, but long components that are harder to test).
- **Trade-off:** More small files per feature.

## D-57: Feedback after changes with our own Toast component
- **Decision:** After a change (add, edit, delete a user), the app shows a short message through a small `Toast` component in `src/components/ui/`, built with tokens like the other base components (D-39, D-40). Success messages use `role="status"` (read politely by screen readers) and errors use `role="alert"`. A Context provides one `showToast` function; the toasts disappear after a few seconds and can be closed. Messages are plain text and never contain data from the server's error beyond its `error` string. Built in spec 5b, with the first change that needs it.
- **Why:** Without feedback, a user cannot tell whether a change worked, and silent failures look like success. Building it ourselves keeps it consistent with the other base components and adds no dependency (D-40).
- **Alternatives:** Messages inside the page next to the form (the minimum, but easy to miss after a delete); a toast library such as Sonner (more features, another dependency and its own styling).
- **Trade-off:** We write and test the timing, stacking and accessibility ourselves. Done after the required items, as B-8.2 extras are (A-0.5).

## D-58: Frontend CI, with the audit reporting only until K13 is fixed
- **Decision:** A second workflow, `frontend-ci.yml`, runs on every pull request and every push to `main` that touches `penguwave/frontend/`. From a clean `npm ci` it runs lint, the build (which type-checks with `tsc -b`) and the component tests. It uses the same hardening as the backend CI (D-51): read-only token, no stored credentials, actions pinned to commit SHAs, no secrets. `npm audit` runs and prints its findings but does not fail the run until spec 6 fixes K13; from then on the production-dependency audit blocks, as in the backend. Node.js 26 (D-35) is set in the workflow, because the frontend declares no version yet (K34). Dependabot also proposes weekly grouped updates for the frontend's npm packages.
- **Why:** Spec 5a added frontend tests, so the condition D-51 set for adding the frontend is met. The audit already finds high-severity issues in `react-router-dom`, a known finding scheduled for spec 6; a blocking audit now would keep every frontend PR red for a reason no PR before spec 6 is meant to fix, and people learn to ignore a check that is always red. A separate workflow keeps the backend and frontend path filters simple.
- **Alternatives:** Fix K13 now (pulls spec 6 work forward into frontend code another spec is changing); a blocking audit now (permanently red until spec 6); one workflow with two jobs (path filters per job need extra tooling).
- **Trade-off:** Until spec 6, a new vulnerable frontend dependency would not fail the run; it shows only in the audit output and in Dependabot PRs. Spec 6 must remove `continue-on-error` from the production audit step.
- **Closed by D-143:** spec 6 fixes K13 and makes the production audit block frontend CI.

## D-59: At least one commit per task group; security fixes stay separate
- **Decision:** From spec 2 on, `tasks.md` still lists small tasks with a Verify step each, but commits follow the task groups (the headings in `tasks.md`): at least one commit per group, more when a group would make one commit too large to review. A fix for a specific security issue (for example a K finding) is still its own commit. Build, lint and tests still pass before every commit. Earlier commits are not rewritten.
- **Why:** One commit per task produced many small commits that a reviewer has to read one by one; a group is one coherent step of the story (for example "request pipeline"). Security fixes stay separate so each one can be found, reviewed and reverted on its own.
- **Alternatives:** One commit per task (the rule until now); strictly one commit per group, security fixes included and named only in the commit body.
- **Trade-off:** Fewer, larger commits: a bisect lands on a group rather than a single task, and a group's commit needs a body that lists its tasks.

## D-60: Minimum password length is 15 characters
- **Decision:** Passwords must be 15 to 128 characters (was 12 to 128). Applies to seed passwords now (spec 2 changes spec 1's configuration rule) and to passwords created through the API in spec 4. Login does not check the policy, only the 128-character maximum. Amends D-17.
- **Why:** NIST SP 800-63B-4 (August 2025, §3.1.1.2) requires at least 15 characters when a password is the only factor, and the OWASP Authentication Cheat Sheet calls shorter passwords weak without MFA. PenguWave has no MFA (threat model, out of scope). The leaked sample passwords stay blocked (D-32).
- **Alternatives:** Keep 12 (D-17 as written; below current NIST guidance for password-only login).
- **Trade-off:** Longer passwords for users; the seed rule and its tests change. A local database seeded earlier keeps its passwords (insert-only seed, D-26).
- **Applied to admin-set passwords by D-96**, without a blocklist or forced change.

## D-61: Sessions end after 1 hour idle or 8 hours in total
- **Decision:** A session is one refresh-token family, started at login. Each refresh token expires at `min(issued + 1 hour, sessionExpiresAt)`, where `sessionExpiresAt` is login time + 8 hours and is copied to every rotated token (new column, one migration). The server checks both; the cookie lifetime only mirrors them. A user may have any number of sessions (one per login).
- **Why:** NIST SP 800-63B-4 sets at most 1 hour of inactivity and 24 hours overall at AAL2; the OWASP Session Management Cheat Sheet suggests 4 to 8 hours absolute for an office application; ASVS 5.0 (7.3.1, 7.3.2) requires both limits to be set and documented. An active user refreshes every 15 minutes, so the idle limit only ends sessions that were left alone. NIST also says cookie expiry must not be relied on, so the limits live on the server.
- **Alternatives:** 1 hour idle and 24 hours total (NIST's ceiling); no idle limit and 7 days total (convenient, weak for a security tool). Limiting concurrent sessions (adds rules nobody asked for).
- **Trade-off:** Analysts log in again every working day and after an hour away.

## D-62: Concurrent refreshes are handled by the client; the server stays strict
- **Decision:** The server treats any reuse of a rotated refresh token as theft and revokes the session (D-3). Spec 5b serializes refresh across tabs with the browser's Web Locks API (`navigator.locks`): because tabs share the cookie jar, a waiting tab sends the already-rotated cookie.
- **Why:** Two tabs refreshing at the same moment send the same cookie, and the second request looks exactly like reuse. RFC 9700 gives no guidance on this race. Coordinating in the client removes the race without weakening reuse detection.
- **Alternatives:** A server grace window (an old token reused within about 10 seconds gets a new sibling; works with any client but lets a stolen token through inside the window and adds state); no handling (opening two tabs at once can log the user out).
- **Trade-off:** If a refresh response is lost on the network, the next refresh is treated as reuse and the user must log in again (fails safe). Correctness depends on 5b implementing the lock.
- **Extended by D-106:** one refresh in flight per tab, the lock across tabs, and the refresh on load started outside React.

## D-63: Three rate limits on authentication
- **Decision:** With `@nestjs/throttler` (in-memory storage):
  - per IP on login, refresh and logout: 20 requests per minute (logout removed by D-114);
  - on login per IP and email: 5 attempts per 15 minutes;
  - on login per email, from all IPs: 100 attempts per hour.
  A blocked request gets `429 { "error": "Too many requests" }` with `Retry-After`, the same whether the email exists. No permanent account lock. Rate-limit hits are logged (D-70). Amends D-14 with thresholds.
- **Why:** Per-IP limits alone do nothing against guessing spread over many addresses (OWASP Credential Stuffing Prevention). The IP+email limit stops guessing from one source without letting anyone else lock a user out. The per-email limit enforces NIST's ceiling of 100 failed attempts per account (800-63B-4 §3.2.2) and is the only lever for a targeted lockout: it costs an attacker 100 requests an hour and is logged. ASVS 6.1.1 asks that this be documented.
- **Alternatives:** Per IP only (simplest, weakest); a failure counter in the database with account lockout (classic, needs a migration, makes targeted lockout easy).
- **Trade-off:** The throttler counts attempts, not failures; at these numbers a real user never notices. In-memory counters reset on restart and are per instance; production would use a shared store (README).

- **Extended by D-80:** a per-user limit on the events routes.
- **Amended by D-114:** logout is not rate limited.
## D-64: The access token is tied to its session
- **Decision:** The access token carries `sid`, the id of its refresh-token family. The global guard, which already loads the user on every request (D-3), also checks that the session has not been revoked. Logout and reuse detection therefore end access immediately, and so does revoking a user's sessions in spec 4.
- **Why:** ASVS 5.0 (7.4.1, L1) and NIST SP 800-63B-4 (§5.1) expect logout to invalidate the session on the server. A purely stateless JWT would stay valid for up to 15 minutes after logout. The extra cost is one indexed lookup next to the user lookup the guard already does.
- **Alternatives:** Keep the access token stateless and document the 15-minute window as accepted risk; a denylist of token ids (more state for the same result).
- **Trade-off:** Access tokens are no longer verifiable without the database, which D-3 listed as a benefit for multiple services. Accepted, because the guard needs the database anyway for user status and permissions (D-6).
- **Amended by D-150:** the session is now checked only on routes that need `users:manage`. Elsewhere the access token is trusted until it expires.

## D-65: Authentication built on @nestjs/jwt and our own guard
- **Decision:** Tokens are signed and verified with `@nestjs/jwt` (official, wraps `jsonwebtoken`). One global guard (`APP_GUARD`) with a `@Public()` decorator and a `@CurrentUser()` parameter decorator, written in the project.
- **Why:** It is the smallest official building block, and the guard stays short enough for a reviewer to read in full, which suits D-2 (we design and own the mechanism).
- **Alternatives:** Passport with `@nestjs/passport` (a strategy layer for a single strategy); the new official `@nestjs/authentication` (version 0.1.8, first released September 2026, still pre-1.0, hashes with scrypt instead of argon2id (D-17), and covers far more than needed: TOTP, OIDC, magic links). Worth revisiting once it is stable.
- **Trade-off:** We maintain the guard and its tests ourselves.

## D-66: The refresh token lives only in a hardened cookie
- **Decision:** The refresh token is kept only in a cookie named `__Secure-refresh_token`, with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth` and `Max-Age` equal to the token's remaining lifetime. It is never placed in `localStorage`, `sessionStorage` or a response body. `Secure` is always set; there is no setting to turn it off. Cookies are read and written with NestJS 12.6's built-in support; no `cookie-parser`. Details D-3 left open.
- **Why:**
  - Page scripts cannot read an `HttpOnly` cookie, so an XSS bug cannot steal the long-lived credential. Anything in `localStorage` is readable by every script on the page (the provided frontend did this, K9).
  - `SameSite=Strict` stops other sites from making the browser send it.
  - `Path=/api/auth` sends it only to refresh and logout, never with ordinary API calls.
  - The browser attaches it; our frontend code never reads, stores or sends it, so it cannot leak it by mistake.
  - The `__Secure-` prefix, required by ASVS 5.0 (3.3.1, L1), stops a cookie without `Secure` (set over plain HTTP or by a sibling subdomain) from taking its place. `__Host-` would require `Path=/` (rfc6265bis §4.1.3.2), which would send the token with every request.
  - Chromium 156 and Firefox accept `Secure` and prefixed cookies on `http://localhost` (tested in spec 2), so development needs no exception.
- **Alternatives:** The refresh token in `localStorage` or `sessionStorage` (readable by any injected script); `__Host-` with `Path=/` (NIST's preference; the token travels with every API call); no prefix (fails ASVS L1); a flag to drop `Secure` in development (one setting away from an insecure production).
- **Trade-off:** Cookies need CSRF protection (D-67). Safari added `Secure` cookies on loopback only in 2026 (WebKit, April); an older Safari cannot keep the cookie on `http://localhost`. Documented in the README.

## D-67: Origin check on state-changing requests, in addition to SameSite
- **Decision:** The app enables NestJS 12.6's built-in `app.enableCsrfProtection()`, which rejects cross-site state-changing requests using Fetch Metadata (`Sec-Fetch-Site`) with an `Origin`/`Host` fallback. `SameSite=Strict` stays. Refresh and logout accept POST only.
- **Why:** Refresh and logout are authenticated by the cookie alone. OWASP and ASVS 5.0 (3.5.1, L1) treat `SameSite` as defense in depth, not a complete CSRF defense (for example, sibling subdomains count as same-site). The built-in check needs no dependency and no token handling in the frontend.
- **Alternatives:** `SameSite=Strict` only (D-3 as written); a required custom header such as `X-Requested-With` (works, but every client must remember it); a synchronizer token (state and frontend plumbing for two endpoints).
- **Trade-off:** A reverse proxy must keep the `Host` header or the public origin must be configured as trusted; the README notes it.

## D-68: Access tokens carry an explicit type, issuer and audience
- **Decision:** Access tokens have header `typ: at+jwt` and claims `sub` (user id), `sid` (D-64), `iss: penguwave`, `aud: penguwave-api`, `iat` and `exp` (15 minutes). Verification pins `algorithms: ['HS256']`, the issuer and the audience, and checks `typ`. The token carries no role or status. Extends D-3's JWT hardening.
- **Why:** RFC 8725 (§3.8, §3.9, §3.11) and ASVS 5.0 (9.2.2, 9.2.3) require issuer, audience and type checks, so a token minted for another purpose or service with the same key cannot be used as an access token.
- **Alternatives:** Only `exp` and `iat` (D-3 as written; enough for one service today).
- **Trade-off:** A few more lines in signing and verification.
- **Amended by D-150:** the token also carries the caller's email, role and permissions, not only identifiers.

## D-69: Proxy trust comes from configuration and is never "trust everything"
- **Decision:** An optional `TRUST_PROXY` variable sets Express's `trust proxy` to `loopback` or a hop count. Not set means no proxy is trusted and `req.ip` is the socket address. `true` is rejected at startup. Spec 5b sets `xfwd: true` on the Vite proxy so the backend sees the browser's address in development.
- **Why:** Rate limits (D-63) and security logs (D-21) depend on the client IP. Behind a proxy every request otherwise shares the proxy's address; trusting every `X-Forwarded-For` header would let a client choose its own IP and escape the limits.
- **Alternatives:** Always trust (spoofable); never trust (all users share one limit behind a proxy).
- **Trade-off:** One more setting to get right in production; the README explains it.

## D-70: Authentication events in the security log
- **Decision:** Logged through the security-log service (D-21): login success and failure, refresh-token reuse, logout, rate-limit hits, and access tokens rejected for a bad signature, algorithm, type or claims. Not logged: successful refreshes and missing or expired tokens.
- **Why:** These are the events an investigator needs: who got in, who tried, and signs of token theft or forgery. Refreshes happen every 15 minutes per user and expired tokens are routine; logging them would bury the signal.
- **Alternatives:** Log every authentication outcome including refreshes (complete but noisy); log only login and reuse (D-21's minimum; misses forgery attempts and lockout attacks).
- **Trade-off:** A refresh made with a stolen but not yet reused token leaves no log line until reuse is detected.

## D-71: Expired sessions are deleted at login
- **Decision:** Each successful login deletes refresh tokens whose session has passed its absolute expiry (D-61). Revoked tokens are kept until then, because reuse detection needs them.
- **Why:** The table stays bounded (at most one working day of rotations per session) without a scheduler or a new dependency.
- **Alternatives:** A scheduled job with `@nestjs/schedule` (a dependency for one query); never delete (the table grows forever); delete revoked tokens at once (reuse of an old token would no longer be detected).
- **Trade-off:** If nobody logs in, old rows stay until the next login. Harmless: they are expired and hashed.

## D-72: One users module owns user data
- **Decision:** Spec 3 adds a `UsersModule` with a `UsersService` (for example `findById`, `findByEmail`) and exports only the service. Other modules, `auth` first, read and change users through it and no longer register the `User` entity themselves. The seed stays the one exception, because it writes the initial rows of every table.
- **Why:** Today `AuthModule` reads the `users` table directly. Spec 4 adds user management (disable, role change, delete, token revocation); if both modules touched the table, the rules for a user would be split across two places. A comparable larger codebase that let this happen ended up with two user services in two modules.
- **Alternatives:** Keep direct repository access in each module (fewer files now, rules drift apart later); a shared database library for all entities (suits several services sharing one database; we have one service).
- **Trade-off:** One more module and service before spec 3's own features.

- **Checked by D-81:** a test fails on a value import of the users entities outside `users/`, `seed/` and `database/`.
## D-73: Backend modules get subfolders when they grow
- **Decision:** A backend module stays flat while it is small. Once it has more than ten source files, its files go into subfolders by kind: `controllers/`, `services/`, `guards/`, `decorators/`, `dto/`, `entities/`. The module file stays at the module root. Spec 3 moves `auth/` (13 files after spec 2) and records the rule in `backend.md`.
- **Why:** In a flat folder of a dozen files, guards, services and DTOs are hard to tell apart at a glance; grouping by kind is the usual NestJS layout in larger projects. A fixed threshold avoids folders holding a single file in small modules.
- **Alternatives:** Subfolders in every module from the start (empty or one-file folders, extra path depth for little gain); stay flat everywhere (fine today, harder to scan as `auth` gains authorization).
- **Trade-off:** Moving files changes import paths; done in one commit in spec 3 so the diff is only moves.

## D-74: No barrel files in the backend either
- **Decision:** Backend code imports the file that defines what it uses, as in the frontend (D-50). Modules have no `index.ts` that re-exports their contents. What a module shares with others is stated by its NestJS `exports`.
- **Why:** One rule for the whole project. NestJS modules already declare their public providers, and with ESM `.js` import paths a barrel adds a file per module and makes import cycles easier to create.
- **Alternatives:** An `index.ts` per backend module listing what others may import (a clear public surface, used in a comparable larger codebase; the bundle-size reason behind D-50 does not apply on the server).
- **Trade-off:** Nothing stops a module from importing another module's internal file; reviews catch it.

## D-75: One backend split into modules, not microservices
- **Decision:** The backend stays one NestJS application (a modular monolith). Each business area is a NestJS module (`auth`, `users`, `events`) with clear boundaries (D-76), not a separately deployed service.
- **Why:** Modules give the logical separation we want: each area changes in one place, work runs in parallel without collisions, and a module that follows D-76 can later be split into its own service along a line that already exists. Separate services would add network calls, deployments, monitoring and data consistency problems that an application of this size does not need; the assignment warns against over-engineering (A-0.5).
- **Alternatives:** Microservices from the start, one deployable per area, as in larger platforms with many teams (independent deployment and scaling, at a high operating cost); one application without module boundaries (fast at first, hard to change or split later).
- **Trade-off:** All areas deploy and scale together. Scaling under load depends on keeping the application stateless rather than on the module split: Postgres instead of SQLite, and a shared store for rate-limit counters instead of memory (spec 2 report). Both are deployment notes for the README.

## D-76: Three rules for module boundaries
- **Decision:**
  1. Each service has one responsibility, and its name says what it is (`RefreshTokenService` manages sessions, not logins).
  2. Modules talk to each other only through the services they export. No module reads another module's repository or joins its tables in a query; it keeps the other module's id and asks its service. The seed is the one exception (D-72).
  3. Controllers and guards hold no business logic: a controller reads input, calls a service and maps the response; a guard decides access.
  Spec 3 writes these rules into `backend.md`, applies them to the existing code, and checks rule 2 automatically where it is cheap to do so.
- **Why:** These rules are what make the module split (D-75) real. Without them, modules share tables and logic leaks between them, until the same rules live in two places, as happened in a comparable larger codebase that ended up with two user services. Rule 2 is also what makes a later split possible: a call to an exported service becomes an HTTP call, and nothing else changes.
- **Alternatives:** Rely on `backend.md`'s existing two lines ("one module per feature", "controllers stay thin") and on review; enforce boundaries with a dedicated tool such as dependency-cruiser (one more dependency for three modules).
- **Trade-off:** Some small reads take a service call instead of a direct query, and cross-module data is fetched in two steps instead of one join.

## D-77: Every non-public route declares what it needs
- **Decision:** A route needs either `@RequirePermissions(...)` (the caller must hold at least one of the listed permissions) or `@Authenticated()` (any signed-in user). A second global guard, `PermissionsGuard`, registered as `APP_GUARD` after `AuthGuard`, checks it on every request. A non-public route with neither marker gets 403, so forgetting the marker closes the route instead of opening it. An e2e test lists every route with what it requires, as AC-42 of spec 2 does for public routes. Spec 3 marks `GET /api/auth/me` `@Authenticated()` and the events routes `@RequirePermissions('events:read:all', 'events:read:own')`. 403 body: `{ "error": "Forbidden" }`.
- **Why:** Deny by default for authorization, as spec 2 did for authentication (OWASP Authorization Cheat Sheet, ASVS 8.2.1, API5:2023). Spec 4 adds admin routes; one forgotten decorator must not open a user-management endpoint to every analyst.
- **Alternatives:** Same decorator, but a route without it is open to any signed-in user (today's behaviour; less code, fails open); `@UseGuards` on each controller (no global default, easiest to forget).
- **Trade-off:** Every new route needs a marker, even a harmless one. Two guards run on every request.

## D-78: The plain array of events is capped at 100
- **Decision:** `GET /api/events` without `page` or `pageSize` still returns a plain array, as in the contract, but at most the 100 newest visible events. The cap equals the largest page size. `api-spec.md` documents it. Amends D-11.
- **Why:** OWASP API4:2023 asks for a server-side cap on records per response. Today there are 50 events, so nothing changes visibly, but an unbounded response would grow with the table. The frontend (spec 5b) uses paged mode, because the page lives in the URL (D-54).
- **Alternatives:** No cap (D-11 as written; unbounded as the table grows); always paged (breaks the contract's plain array).
- **Trade-off:** A client that relies on the plain array silently gets only 100 events once there are more; the client cannot tell from the response. Documented; paged mode gives `total`.
- **Not applied to users:** the user list has no cap (D-99).

## D-79: Authorization failures in the security log
- **Decision:**
  - A 403 from `PermissionsGuard` is logged as `access.denied`, with `targetId` set to the route template (for example `GET /api/users`), which comes from our code, not from the request.
  - Every 404 from `GET /api/events/:id` is logged as `events.not_found`, `result: denied`, with the requested id as `targetId`. The line does not say whether the event is missing or belongs to someone else; no unscoped query is made to find out.
  - 400 validation errors are not logged.
  Amends D-21.
- **Why:** ASVS 5.0 16.3.2 (L2) requires failed authorization attempts to be logged, and a hidden cross-user read is one. Logging every by-id 404 shows an investigator the pattern of an actor walking through ids, without adding a second, unscoped way to read events, which is exactly what the scope function (D-6) exists to prevent. Validation errors are mostly typos and would bury the signal (OWASP Logging Cheat Sheet, "alarm fog").
- **Alternatives:** Also run an unscoped existence check only for the log, to mark "exists but not yours" (meets 16.3.2 precisely, but adds the read path D-6 forbids); log only 403s (misses BOLA attempts); log 400s too (ASVS 16.3.3; noisy).
- **Trade-off:** A by-id 404 line cannot tell a typo from a probe; the investigator reads the pattern. ASVS 16.3.3 (validation failures) is not met; noted in the report.
- **Amended by D-97:** refused self-actions and last-admin changes on users are logged as `denied`.

## D-80: A per-user rate limit on the events routes
- **Decision:** The events routes allow 120 requests per minute per user, counted by user id, with the existing `@nestjs/throttler` setup (in-memory, D-63). A blocked request gets the same `429 { "error": "Too many requests" }` with `Retry-After` as the auth routes and is logged as `api.rate_limited` with the user id. Other authenticated routes are not limited in this spec.
- **Why:** OWASP API4:2023 and ASVS 2.4.1 (L2) ask for a per-user limit on read APIs, naming data exfiltration and resource use. Search runs `LIKE '%…%'`, which no index can serve. Counting by user, not IP, keeps users behind one proxy from sharing a limit.
- **Alternatives:** No limit, documented as a gateway concern in production (D-63 covers only auth); one per-user limit on every authenticated route, including `/me` and spec 4's routes (broader; changes existing behaviour and decides for spec 4).
- **Trade-off:** In-memory counters reset on restart and are per instance (README, as for D-63). A very fast scripted client is slowed; a human paging through events never reaches 2 requests per second.
- **Amended by D-98:** the users routes share the same per-user budget.

## D-81: Module boundaries checked by two small tests
- **Decision:** Two unit tests, no new dependency:
  1. No file named `index.ts` exists under `src/` (D-74).
  2. No file outside `src/users/`, `src/seed/` and `src/database/` imports `users/user.entity.js` or `users/role-permission.entity.js` as a value; `import type` is allowed (D-72, D-76 rule 2). Tests (`test/`) may read tables directly.
  To pass the second test, `RefreshToken` drops its TypeORM `@ManyToOne` relation to `User` and keeps only `userId`. The foreign key with `ON DELETE CASCADE` stays in the migration, so the schema does not change and deleting a user still deletes their tokens (spec 1, AC-12).
- **Why:** D-76 asks to check rule 2 automatically where it is cheap. A rule that is only written down drifts; a test reading source files costs a few lines. The relation was the one place where `auth` still reached into the users module's entity, which D-72 means to stop.
- **Alternatives:** Only the D-74 test, and D-72 by review; `dependency-cruiser` (rejected in D-76 as one more dependency for three modules); keep the relation and list the entity file as an exception.
- **Trade-off:** The checks match import paths as text, so a renamed entity file needs the test updated. TypeORM no longer knows the relation, so a join from tokens to users is not possible through the entity (and D-76 forbids it anyway).

## D-82: Permissions are read from the database on every request
- **Decision:** After loading the user, the guard reads the user's role's permissions from `role_permissions` (one primary-key lookup) through `UsersService.permissionsOf(role)`. Nothing is cached and nothing is put in the token. Strings in the table that are not in the fixed `PERMISSIONS` list are ignored.
- **Why:** A role change or a change to `role_permissions` must take effect on the next request, as disabling a user does (D-3, D-64; ASVS 8.3.2). The extra cost is one indexed lookup next to the two the guard already makes. Ignoring unknown strings means a typo in the table can only take access away, never grant it.
- **Alternatives:** An in-memory cache with a short lifetime (fewer queries, changes take effect only after expiry); load the mapping once at startup (changes need a restart); permissions in the access token (stale for up to 15 minutes, and D-68 keeps the token to identifiers).
- **Trade-off:** Three small queries per request. Adding a cache later would break the "next request" guarantee, so the spec says so.
- **Superseded by D-150:** permissions are read from the database at login and refresh and put in the token. Only routes that need `users:manage` read them on every request.

## D-83: The request carries a plain user, not the entity
- **Decision:** `AuthGuard` attaches `{ id, email, role, status, permissions }` to the request, built from the user entity and D-82. `@CurrentUser()` returns this object. The entity, with its `passwordHash`, never reaches controllers.
- **Why:** Today `request.user` is the `User` entity, including the password hash. Any controller that returns or logs it by mistake would leak the hash. A plain object with only what access decisions need makes that impossible, and carries the permissions the scope function needs (D-84).
- **Alternatives:** Keep the entity and add the permissions to it (the hash stays one mistake away from a response); load permissions separately in each guard and service (more queries, and two places to keep in sync).
- **Trade-off:** One more type, and a small mapping step in the guard.

## D-84: The scope function returns all, own or none
- **Decision:** A pure function `eventScope(user)` turns the caller's permissions into `{ kind: 'all' }` (`events:read:all`), `{ kind: 'own', userId }` (`events:read:own`) or `{ kind: 'none' }`. `EventsService` has one private method that builds the scoped query from it, and every read starts there: the list, its `total`, and the lookup by id. Tags are loaded only for ids that came out of the scoped query. `none` gives an empty result or 404, even though the guard already blocks such callers.
- **Why:** D-6 requires one scope function that the list and the by-id query share. A pure function is unit-testable on its own; one starting point in the service means a new read cannot forget the condition without visibly bypassing it. Ownership is decided in SQL, not after loading (D-7).
- **Alternatives:** A scoped repository wrapper that is the only way to reach events (stronger isolation, more structure for two queries); Postgres row-level security (database-specific, breaks D-1); filtering after loading (the pattern D-7 rejects).
- **Trade-off:** The rule "start from the scoped query" is enforced by structure and tests, not by the type system.

## D-85: Search escapes wildcards and is case-insensitive for ASCII
- **Decision:** `search` matches title, description and asset hostname with `LOWER(column) LIKE LOWER(:term) ESCAPE '\'`, where `:term` is `%` + the input with `\`, `%` and `_` each prefixed by `\` + `%`. Bound parameters only. 1-200 characters, not trimmed. Matching ignores case for ASCII letters on both databases; for non-ASCII letters it ignores case only on Postgres. TypeORM's `ILike` is not used. Amends the search line of D-1.
- **Why:** Without escaping, `%` and `_` typed by a user act as wildcards, so a search for `5%` or `svchost_update` matches more than it says. The `ESCAPE` clause must be explicit: SQLite has no default escape character, Postgres defaults to backslash, so without it the two databases differ. SQLite's `lower()` and `LIKE` fold ASCII only (sqlite.org), and the mock data has no non-ASCII letters. `ILike` emits `UPPER() LIKE UPPER()` on SQLite with no `ESCAPE`.
- **Alternatives:** No escaping (wildcards in input stay active, results differ by database); a stored lowercased search column (a migration and duplicate data, still ASCII-only on SQLite without ICU); `ILIKE` on Postgres only (breaks D-1).
- **Trade-off:** Searching non-ASCII text behaves differently on the two databases; documented and tested only for ASCII. `LIKE '%…%'` cannot use an index; acceptable at this size, with D-80 and the length limit bounding the cost.

## D-86: Strict rules for event query parameters
- **Decision:**
  - The parameter list is closed: `severity`, `search`, `tag`, `page`, `pageSize`. Anything else → 400.
  - Every value is exactly one non-empty string. A repeated parameter (an array) or an empty value → 400.
  - `severity` is exactly `HIGH`, `MEDIUM` or `LOW`. `tag` matches `^[a-z0-9-]{1,50}$`, the seed's rule.
  - `page` (1-10000) and `pageSize` (1-100) must match `^[1-9][0-9]*$` before they are converted to numbers.
  - Paging mode starts when either is present; the other defaults to `page=1` or `pageSize=20`. A page past the end → 200 with `items: []` and the real `total`.
  - `:id` is 1-64 characters, else 400.
  Amends D-11.
- **Why:** Express 5's default query parser turns `?page=1&page=2` into an array, and `@Type(() => Number)` turns `''` into `0` and `'1e2'` into `100`, so loose rules would accept values nobody meant (parameter pollution, ASVS 15.3.7). Rejecting instead of guessing keeps the server's interpretation and the client's identical (ASVS 2.2.1). An empty page past the end is the usual REST answer; a 404 would confuse "no such page" with "no such event".
- **Alternatives:** Take the first or last of repeated values (common, but ambiguous); treat empty values as absent (friendlier to hand-typed URLs, but hides client bugs); 404 or 400 for a page past the end.
- **Trade-off:** A client that sends `search=` for "no search" gets 400; spec 5b omits empty filters (D-54).

## D-87: Events in a stable order, tags sorted
- **Decision:** Results are ordered by `timestamp` descending, then `id` ascending. Each event's `tags` array is sorted alphabetically.
- **Why:** Newest first is D-11's rule; without a second key, events with the same timestamp may change places between queries and appear on two pages or none. `event_tags` does not store the order of the original file, so a fixed order makes responses identical on SQLite and Postgres and easy to test.
- **Alternatives:** Timestamp only (unstable paging); keep the file's tag order (needs a position column and a migration).
- **Trade-off:** Tags no longer appear in the mock file's order.

## D-88: Our own permission guard, not `@nestjs/authorization`
- **Decision:** The permission decorators and guard are written in the project with `Reflector.createDecorator` and an `APP_GUARD`, as the NestJS guards documentation shows.
- **Why:** The NestJS authorization page now presents `@nestjs/authorization` (version 0.1.4, first released 2026-09-29). It is pre-1.0 and requires `@nestjs/authentication`, which D-65 rejected. Our need is one decorator and one short guard that a reviewer can read in full.
- **Alternatives:** `@nestjs/authorization` with its policy classes and `@Can()` (official direction, deny by default built in; worth revisiting once both packages are stable); CASL (attribute-based rules, a dependency and a rule language for three permissions).
- **Trade-off:** We maintain the guard and its tests ourselves.

## D-89: Black-box QA of each feature with `/qa-feature`
- **Decision:** After a spec's tasks are done, `/qa-feature <spec>` checks the feature from the outside. It runs the built app with its real startup path and a file database, over real HTTP, and through the browser once the feature has a UI. A subagent that reads only the documents (spec, API spec, decisions, threat model) writes the test plan, with happy, unhappy, abuse, edge and cross-feature cases. The results go to `qa-report.md` in the spec folder. Findings are reported, not fixed during the run; each fix follows the normal workflow with a regression test.
- **Why:** The e2e suite runs the app inside the test process with test settings, and its cases were written by the same person who wrote the code. Black-box QA covers the gaps: startup and configuration, responses as a client receives them, flows that span features, and cases taken from the documents rather than the implementation.
- **Alternatives:** Only the e2e suite (misses the real startup path, and tends to confirm the implementation); a separate automated black-box suite in CI (another harness to maintain, for a small project); an external scanner such as OWASP ZAP (finds generic issues, not the authorization rules of this product).
- **Trade-off:** A manual step per spec that costs time and is not repeated automatically. Its findings become e2e tests, which are repeated on every run.

## D-90: No NUL character in any input string
- **Decision:** The global validation pipe refuses, with 400, a NUL character (`\0`) in any string of a body, query or route parameter, at any depth. It sits next to the check for names inherited from `Object.prototype`.
- **Why:** Black-box QA of spec 3 (D-89, finding F-1) showed that `?search=%00` and `/api/events/evt-001%00` gave a 500 on Postgres, which cannot store or compare a NUL in text. On SQLite, `%00` silently matched every event in scope, because SQLite stops reading a `LIKE` pattern at the NUL. The two databases answered differently, against D-1 and D-85. No legitimate value in this API contains a NUL.
- **Alternatives:** A control-character pattern on `search` and the event id only (each new DTO would have to remember it); a strict id pattern plus a search rule (a new rule on id format for the same result).
- **Trade-off:** The rule lives in one place, not on each DTO field, so a reader of a DTO does not see it; `backend.md` (Input) names it. Other control characters are still accepted: both databases handle them.

## D-91: Sessions get their own module
- **Decision:** The `RefreshToken` entity, `RefreshTokenService` and the session lifetimes move from `auth/` into a new `SessionsModule` (`src/sessions/`), which exports only `RefreshTokenService`. `AuthModule` and `UsersModule` both import it. A boundary test fails on a value import of the `RefreshToken` entity outside `sessions/` and `database/`, as D-81 does for the users entities. The move is its own commit with no behaviour change.
- **Why:** Spec 4 must end a user's sessions when the user is disabled (D-93). `AuthModule` already imports `UsersModule`, so a call from `users` into `auth` would close a cycle. Sessions depend only on a user id, not on login or on user data, so they can sit below both. `RefreshTokenService` already has that one responsibility (D-76 uses it as the example).
- **Alternatives:**
  - An orchestrating service in a third module that imports `users` and `auth` (works, but the user endpoints leave `UsersModule`, and a module exists only to call two others).
  - An event (`@nestjs/event-emitter`) that `auth` listens to (a new dependency, control flow hidden from the reader, and a failed listener silently leaves sessions alive).
  - `forwardRef` on both modules (NestJS documents it as a last resort: instantiation order becomes undefined, and the cycle is hidden instead of removed).
  - A per-user "sessions valid after" time checked by `auth` (no call across modules, but a migration and a second revocation mechanism next to `revokedAt`).
- **Trade-off:** One more module and a commit of moves. `AuthGuard` now uses a service from another module, as it already does with `UsersService`.

## D-92: Password hashing lives in `common/`
- **Decision:** `password.ts` (`hashPassword`, `verifyPassword`, `createDummyHash`) and its tests move from `auth/services/` to `common/`. Moved in the same commit as D-91.
- **Why:** `UsersService` hashes the password of a new user, `AuthService` verifies at login, and the seed hashes seed passwords. The functions are stateless helpers with no data of their own, which is what `common/` holds. Leaving them in `auth/` would make `users` import another module's internals, against the dependency direction of D-91.
- **Alternatives:** Move them into `users/` (users own the hash column, but `auth` would then import `users` internals, and `users/` would pass ten files, D-73); `UsersService.verifyCredentials()` used by login (moves the timing-safe login logic of D-15 out of `auth`, a behaviour change in a structural step).
- **Trade-off:** Login's password logic is split: the policy of when to verify stays in `auth`, the hashing itself in `common/`.

## D-93: Disabling a user ends all their sessions; a role change does not
- **Decision:** `PATCH /api/users/:id` with `status: "disabled"` revokes every refresh-token family of the user (`RefreshTokenService.revokeAllForUser`). Deleting a user removes their tokens through the existing `ON DELETE CASCADE` on `refresh_tokens.userId`, with no extra call. A role change revokes nothing. Re-enabling a user needs no action: they log in again. Amends D-15's "revokes their refresh tokens" with the reason and the role-change case.
- **Why:** ASVS 5.0 7.4.2 (L1) and NIST 800-63B-4 §4.5 require ending sessions on disable and delete. The guard already refuses a disabled user on the next request (D-3, D-64), so revocation is not what stops them today; it stops their old sessions from working again if the account is re-enabled within the 8-hour session limit (D-61). A role change already takes effect on the next request, because permissions are read from the database every time (D-82); revoking would only force a new login.
- **Alternatives:** Also revoke on a role change (the OWASP Session Management Cheat Sheet renews sessions on any privilege change, mainly against session fixation, which a server-issued access token does not allow; costs the user a login); revoke on disable only through the cascade-free guard check (D-15 as written would not be met after re-enabling).
- **Trade-off:** A demoted user keeps their session with their new, smaller permissions. An admin cannot end a user's sessions without disabling them (ASVS 7.4.5, L2): a known limitation.
- **Amended by D-150:** after disabling, admin routes and refresh refuse at once; other routes keep working until the access token expires (at most 15 minutes). A role change applies at once on admin routes and from the next refresh elsewhere.

## D-94: An "active admin" is an active user whose role grants `users:manage`
- **Decision:** The last-admin rule of D-15 counts users with `status = 'active'` whose role has a `users:manage` row in `role_permissions`, read at the moment of the change. It does not look at the role name.
- **Why:** The rule exists so that someone can always manage users. Permissions are data (D-6): a role named `admin` without `users:manage` cannot manage users, and another role given `users:manage` can. Counting the permission keeps the rule true to its purpose and consistent with "code checks permissions, never role names". Both tables belong to `UsersModule`, so the count stays inside it (D-76).
- **Alternatives:** Count `role = 'admin'` (D-15's wording; simpler query, but wrong as soon as the permission mapping changes).
- **Trade-off:** The count joins two tables. With today's seed the two definitions give the same answer.

## D-95: The last-admin rule is one conditional statement under an in-process lock
- **Decision:**
  - A change that can remove an active admin (a role change, disabling, deleting) runs as one `UPDATE` or `DELETE` whose `WHERE` also requires another active admin to exist (D-94). `affected = 0` on an existing target means 409 `At least one active admin must remain`.
  - These changes run one at a time inside the process, through a small promise-chain lock in `UsersService` (a few lines, no dependency).
  - No multi-statement transaction is used in a request path. Recorded in `backend.md`.
  - With several application instances on Postgres, the lock no longer covers every request; the README names the production step (a transaction that locks the active admin rows with `SELECT … FOR UPDATE`, or `SERIALIZABLE` with retry).
- **Why:** With the self-action rule (D-15), no single request can remove the last admin, so the rule matters exactly when two admins act at once (ASVS 15.4.2, L3; 2.3.3, L2). Measured on 2026-12-04:
  - Postgres 18, READ COMMITTED: two overlapping conditional updates both succeed (`[1, 1]`, no admin left), and plain parallel statements ended with no admin in 40 of 50 rounds, because each statement's subquery reads its own snapshot and the two touch different rows.
  - SQLite: the same statements are atomic on the one connection (`[1, 0]`), but two concurrent TypeORM transactions both fail ("cannot start a transaction within a transaction"); spec 2 removed a transaction from refresh rotation for the same reason. Statements of other requests would also run inside an open transaction.
  - The lock makes the statements of two changes run one after the other on both databases, without any database-specific code (D-1).
- **Alternatives:**
  - The conditional statement alone (correct on SQLite, broken on Postgres as measured).
  - Read, check, then write (broken on both under concurrency).
  - The lock plus a transaction that first locks the active admin rows with a plain `UPDATE` (holds across instances on Postgres, but on SQLite other requests' statements can join the open transaction).
  - `FOR UPDATE` or `SERIALIZABLE` only on Postgres (database-specific code paths, against D-1; `pessimistic_write` throws on SQLite).
  - A database trigger (raw, database-specific SQL).
- **Trade-off:** The guarantee holds for one instance, like the in-memory rate limits (D-63); the README describes what several instances need. User changes are serialized, which costs nothing at the rate admins make them.

## D-96: Admin-set passwords follow the same length rule, with no blocklist and no forced change
- **Decision:** `POST /api/users` accepts a password of 15 to 128 characters (D-60), with no composition rules. There is no check against common or breached passwords and no forced change at first login. The response and the log never contain it. The deviations from ASVS 6.2.4 (L1), 6.2.12 (L2), 6.4.1 (L1) and 6.4.6 (L3) are listed in the README with the production direction.
- **Why:** The contract has the admin set the password, and no self-service password change is in the roadmap; a forced change needs exactly that endpoint (A-0.5). NIST 800-63B-4 discourages password changes without evidence of compromise. The 15-character minimum already rejects almost every entry in common-password lists, which are dominated by short passwords. A breached-password service adds an external call to every create (D-32).
- **Alternatives:** A small offline blocklist checked on create (meets 6.2.4; a data file to maintain, and it overlaps with the length rule); a must-change-at-first-login flag (needs a password change endpoint and a login flow change, outside the roadmap); a generated one-time password shown to the admin (meets 6.4.1; changes the contract and the UI).
- **Trade-off:** The admin knows the user's password until a change mechanism exists, and a long but common password is accepted. Both are stated as known limitations.

## D-97: Admin actions are logged with the changed fields, without email or secrets
- **Decision:**
  - `POST`, `PATCH` and `DELETE` on `/api/users` log `user.create`, `user.update` and `user.delete` with `actorId` (the admin), `targetId` (the user's id), `ip` and `result`.
  - The security log entry gains one optional, typed field, `changes: { role?, status? }`, holding only the new values, set on `user.create` (the role and initial status) and `user.update`.
  - A refused self-action (400) and a refused last-admin change (409) are logged with `result: denied`. A duplicate email (409) and validation errors (400) are not logged, nor are reads (`GET /api/users`).
  - Never logged: passwords, hashes, emails of the target or the actor, request bodies.
  Amends D-21 (fields) and D-79 (which refusals are logged).
- **Why:** The OWASP Logging Cheat Sheet lists user administration and every admin action as events to log, with what changed and to whom (ASVS 16.2.1, L2). The user id identifies the target without putting personal data in the log; the Logging Cheat Sheet lists email addresses as personal data needing special handling (ASVS 16.2.5). A typed field keeps free text out of the log line (D-21).
- **Alternatives:** Only the fixed fields (an investigator sees that a user changed, not how); the old and new values (needs a read before the write, and the old value is in earlier log lines anyway); the target's email (easier to read, but personal data copied into every log store).
- **Trade-off:** Reading the log needs the users table to turn ids into people. Duplicate-email attempts leave no line.

## D-98: The users routes share the per-user rate limit with events
- **Decision:** The users controller uses `UserThrottlerGuard`, so an admin's 120 requests a minute (D-80) cover events and users routes together. Amends D-80, which limited only the events routes.
- **Why:** A create runs argon2id with 64 MiB of memory, so parallel creates with a stolen admin token could exhaust the server (API4 asks for tighter limits on sensitive operations). The existing guard needs no new code; its key is the user id, so the budget is shared (spec 3 known limitation).
- **Alternatives:** No limit on the users routes (admin-only, but unbounded hashing); a separate, smaller named throttler for users routes (a fourth named limit and a guard change for little gain at this size).
- **Trade-off:** An admin who reads events heavily can be slowed on user management in the same minute.

## D-99: The user list is complete and ordered by email
- **Decision:** `GET /api/users` returns a plain array of every user, ordered by `email`, then `id`, with no paging and no cap. Each item is `{ id, email, role, status }`. Deviates from the cap of D-78 and from OWASP API4.
- **Why:** The list is the admin's tool for managing every account; a silent cap would hide users from the only person who can manage them, and paging adds UI work the contract does not ask for. The table grows only through admin action, and the route is admin-only and rate limited (D-98). A unique last sort key keeps the order identical on both databases (D-87).
- **Alternatives:** A cap of 100 like events (hides users once there are more); paging as for events (more API and UI for an internal tool with few users).
- **Trade-off:** The response grows with the number of users. Paging is the next step if that ever matters; the README says so.

## D-100: A duplicate email is decided by the unique constraint
- **Decision:** `POST /api/users` inserts without looking the email up first. A unique violation (`QueryFailedError` with `code` `23505` on Postgres or `SQLITE_CONSTRAINT_UNIQUE` on SQLite, both measured) becomes `409 { "error": "Email already exists" }`. The check is one helper in `database/`, the only module that knows driver details (D-1).
- **Why:** A lookup before the insert leaves a window in which two creates with the same email both pass, and the second then fails as a 500. The constraint is the only check that holds under concurrency, so it is the one that decides.
- **Alternatives:** A lookup first plus the constraint as a backstop (two code paths for one rule; the race still ends in a 500 unless the error is mapped anyway).
- **Trade-off:** The helper lists two driver error codes; a third database would need its own.

## D-101: User DTOs are written by hand
- **Decision:** `CreateUserDto` (`email`, `password`, `role`) and `UpdateUserDto` (`role?`, `status?`) are plain classes with class-validator decorators. No `@nestjs/mapped-types`. "At least one field" is checked with `@ValidateIf` and `@IsDefined` on one field.
- **Why:** The two DTOs share no field, so mapped types would save nothing. `PartialType` would also add `@IsOptional` to every field, which skips the "at least one" check. class-validator has no class-level "at least one property" decorator. An explicit list of writable fields per operation is what the Mass Assignment Cheat Sheet and ASVS 15.3.3 ask for.
- **Alternatives:** `@nestjs/mapped-types` with `PartialType` or `PickType` (a new dependency; the NestJS-documented way when DTOs overlap); a custom class-level validator (more code for one rule).
- **Trade-off:** The `@ValidateIf` rule needs a comment to be readable.

## D-102: Seed users are created on the first start only
- **Decision:** The seed creates the four users of D-19 only while the `users` table is empty, that is, on the first start. Events and role permissions stay insert-only on every start (D-26, D-31). Amends D-26 for users.
- **Why:** Black-box QA of spec 4 (D-89, findings F-1 and F-2) showed two failures of the per-id check. An admin deletes a seed user (for example a compromised analyst); on the next start the seed finds the id missing and creates the account again, active, with the password from the environment and with the old events attached through the reused id. This breaks D-20 and the purpose of deleting a user (D-93). If the deleted user's email had been given to a new user, the seed failed on the unique email and the app did not start. Once the system runs, users belong to the API; the seed only bootstraps an empty database. The table cannot become empty through the API, because one active admin always remains (D-95).
- **Alternatives:** Record deleted seed ids and skip them (a table and a migration to keep a "fill in missing users" behaviour nobody needs); also check the email before inserting (fixes the failed start but still restores a deleted user).
- **Trade-off:** A seed user added in a later version is not created in an existing database. Deleting the database file reseeds everything, as before.

## D-103: The move into feature folders is its own commit
- **Decision:** Spec 5b starts by moving the frontend into the folders of D-50 (`src/api/`, `src/auth/`, `src/features/events/`, `src/features/users/`, with `src/components/ui/` and `src/styles/` unchanged), in one commit that only moves files and fixes import paths. Every existing test still passes afterwards. The rewrites follow in later commits. Amends D-50, which moved files only when 5b rewrote them.
- **Why:** A commit that moves and rewrites a file at once shows as a deleted file and a new one, so a reviewer cannot see what changed. With the move first, every later diff shows only changed content, and each K fix stays readable on its own (D-59).
- **Alternatives:** Move each file when it is rewritten (D-50 as written; fewer commits, but diffs mix moves with changes).
- **Trade-off:** Files that are rewritten soon after still move once first, so the history has one extra commit.

## D-104: `GET /api/auth/me` returns the caller's permissions
- **Decision:** `/me` returns `{ id, email, role, status, permissions }`, where `permissions` is the sorted list the guard already loads for the request (D-82, D-83). Login and refresh responses do not change. The frontend calls `/me` after login and after every refresh, and shows navigation links and pages from `permissions`, never from the role name. A small backend task with its own e2e test; spec 2's AC-43 is updated on purpose.
- **Why:** Permissions are data (D-6): a role's permissions can change without a code change, so a role-to-link map copied into the client would drift from the server. The guard already holds the list, so returning it costs nothing. The check stays display only; the server enforces every route (security.md).
- **Alternatives:** Derive the links from the role on the client (no backend change, but a second copy of the role mapping); add `permissions` to the login and refresh responses too (saves one request, but changes three responses instead of one).
- **Trade-off:** One extra request after each login and refresh. Spec 2's contract test for `/me` changes.

## D-105: Login is a page; the return target is an internal path from router state
- **Decision:** Login is the `/login` route, outside the protected layout. The route guard sends a signed-out user there with `<Navigate to="/login" replace state={{ from }} />`. After login the app goes back to `from` only if it is an internal path: a string that starts with exactly one `/`, whose second character is neither `/` nor `\`, with no control characters, and that resolves to the app's own origin. Anything else goes to `/events`. The return target is never read from the query string. Amends D-50, which named a login dialog.
- **Why:** Router state is set only by the app's own navigation, so a link from another site cannot choose the target; the check covers the rest, as the OWASP Unvalidated Redirects Cheat Sheet asks (allow local URLs only, parse rather than match prefixes). A page also gives the login form its own URL, heading and focus order, and removes the inaccessible modal (K7, K27).
- **Alternatives:** A login dialog over the protected page (the provided design; the protected page would render behind it before authentication); a `?next=` query parameter (shareable, but attacker-controlled and the usual open-redirect source).
- **Trade-off:** The target is lost when the user reloads the login page; they land on `/events`.
- **Amended by D-115:** after a logout the target is dropped.

## D-106: One refresh at a time, started outside React
- **Decision:** All refreshes go through one function in `src/auth/`:
  - In a tab, a module-level promise holds the refresh in flight; every caller (page load, every request that got 401) awaits the same promise.
  - Across tabs, the refresh runs inside `navigator.locks.request('penguwave-refresh', …)`, as D-62 planned. Where the Web Locks API is missing (old browsers, jsdom), the in-tab promise still applies.
  - The refresh on page load is started once from module code before the first render, not from an effect, and the auth provider reads its result.
  - A request that got 401 is retried once with the new token. If the refresh fails, the user is signed out (D-3).
  Extends D-62.
- **Why:** The server revokes the whole session when a rotated refresh token is reused (D-3, D-64), so any second refresh with the same cookie logs the user out. That happens when several requests get 401 together, when two tabs refresh together, and in development, where React's `StrictMode` runs every effect twice (react.dev, "You Might Not Need an Effect"). A shared promise and a lock remove all three without weakening reuse detection.
- **Alternatives:** Refresh from an effect with an `ignore` flag (still sends two requests under StrictMode); a server grace window (rejected in D-62); refresh before expiry on a timer (a timer per tab, and it still needs the lock).
- **Trade-off:** Module-level state is shared by every test in a file, so tests reset it explicitly. A refresh response lost on the network still ends the session (D-62).

## D-107: Tabs tell each other about login and logout
- **Decision:** On logout, on a failed refresh and after a login, the tab posts `{ type: 'logout' }` or `{ type: 'login' }` on a `BroadcastChannel` named `penguwave-auth`. The other tabs clear their query cache and their access token. After `logout` they show the login page; after `login` they run the refresh again, which picks up the new user. Any other message is ignored. No token or user data is ever posted.
- **Why:** Cookies are shared by every tab (Session Management Cheat Sheet), but each tab keeps its own token and its own cached data. Without a message, a tab left open after logout keeps showing the previous user's data until its next request fails. ASVS 14.3.1 asks the client to clear authenticated data when the session ends. `BroadcastChannel` is built into browsers and reaches only the same origin.
- **Alternatives:** No message: each tab learns at its next request (data stays visible until then); a `storage` event on `localStorage` (works, but writes to the storage `frontend.md` keeps us out of).
- **Trade-off:** A few lines and a test. A browser without `BroadcastChannel` falls back to learning at the next request.

## D-108: Frontend tests mock `fetch`, not the network library
- **Decision:** Tests replace the global `fetch` with a small helper in `src/test/` that matches method and path against a table of responses, records every request, and fails the test on an unmatched one. Page and hook tests use real components, the real API client and the real query client. No MSW.
- **Why:** The API client is the only code that calls `fetch` (D-111), so a fake `fetch` exercises everything we wrote: headers, status handling, refresh and retry. Recording requests lets tests assert "exactly one refresh". MSW 3 would bring 12 direct dependencies (including a CLI prompt library) for what one function does here (A-0.5).
- **Alternatives:** MSW 3 (the Testing Library recommendation, mocks at the network level, no install script; more dependencies and a server to set up and tear down per file); `vi.fn()` per test with no shared helper (repeats the matching logic in every file).
- **Trade-off:** The helper is ours to maintain, and tests see only what we put in the table. Cookies are not simulated: the browser handles the refresh cookie, so tests model it as "refresh succeeds or fails".

## D-109: Each event opens on its own route
- **Decision:** `/events/:id` shows one event, loaded with `GET /api/events/:id`. The table rows are links to it, so keyboard, middle-click and Back work. A 404 shows "Event not found", with no hint whether the event exists (D-5). The id from the URL is encoded with `encodeURIComponent` before it goes into the request path.
- **Why:** The provided page shows the detail from list data (K12) inside an already long component (K30), and the rows open only by mouse (K26). A route gives a shareable link, uses the by-id endpoint and its 404 rule as designed, and makes the row a real link.
- **Alternatives:** An inline panel filled from the list data (no extra request, but no link, and the by-id endpoint unused).
- **Trade-off:** Opening an event costs one request; it is cached by TanStack Query.

## D-110: Export downloads every filtered event, up to 100
- **Decision:** Export requests `GET /api/events` with the current filters and no `page` or `pageSize`, which returns the plain array capped at 100 (D-78), and downloads it as JSON. When the paged `total` is above 100, the page says the file holds the newest 100.
- **Why:** F5 asks to export "the currently filtered events", not the visible page. The API already returns filtered events as a plain array with a server-side cap, so no paging loop is needed, and the server decides what the user may see (threat model).
- **Alternatives:** Export only the current page (one click exports 20 rows, surprising); fetch every page in a loop (unbounded client work against the rate limit, D-80).
- **Trade-off:** More than 100 matches are cut at 100, with a notice.

## D-111: Feature boundaries in the frontend, checked by ESLint
- **Decision:** The frontend counterpart of D-72 to D-76:
  1. A feature folder (`src/features/<name>/`) never imports another feature. Shared code lives in `src/api/`, `src/auth/`, `src/components/ui/` or `src/lib/`.
  2. Only `src/api/client.ts` calls `fetch`.
  3. Components render; logic lives in hooks in the feature folder (D-56).
  Rules 1 and 2 are checked with ESLint's built-in `no-restricted-imports` and `no-restricted-globals`, configured per folder. Rule 3 is checked in review. No barrel files (D-50).
- **Why:** The same reason as the backend: rules that live only in writing drift. Both checks are configuration of a tool we already run, with no new dependency.
- **Alternatives:** Rules in `frontend.md` only (reviews must catch every slip); `eslint-plugin-boundaries` or `dependency-cruiser` (a dependency for three folders, as D-76 decided for the backend).
- **Trade-off:** The ESLint patterns match paths as text; a renamed folder needs the config updated.
- **Amended by D-116:** the API calls of a feature live in its `api/` folder; the rules are unchanged.
- **Amended by D-117:** the client is `src/lib/api/client.ts` and the boundary rules apply to `src/pages/`.

## D-112: Query defaults, error messages and passwords in forms
- **Decision:**
  - Queries retry only network failures and 5xx responses, at most twice. A 4xx is never retried.
  - The API client turns every error into one `ApiError` with the status, the server's `error` string and `Retry-After` in seconds. One function maps it to the text shown to the user: 401 at login → "Invalid email or password"; 429 → "Too many requests. Try again in N seconds."; 400, 404 and 409 → the server's `error` string; 403 → "You do not have access to this page."; 5xx and network failures → a fixed generic message. All of it is rendered as text.
  - A 403 from the users API refetches `/me`, so the navigation follows a demotion.
  - After an add-user request, successful or not, the password field is emptied and the mutation is reset, so its stored variables no longer hold the password. Passwords are only sent in a POST body, never in a URL, and never logged.
- **Why:** TanStack Query retries every error three times by default. Retrying a 401, 403 or 404 cannot succeed, and retrying a 429 makes the rate limit worse (D-63, D-80). One mapping keeps the messages consistent and keeps server text out of HTML. TanStack Query keeps a mutation's variables until it is garbage-collected, so the password would stay in memory for minutes.
- **Alternatives:** Library defaults (three retries on everything); `retry: false` everywhere (a brief network drop becomes an error page); messages written in each component.
- **Trade-off:** One more module, and the mapping must grow when the API adds a status code.

## D-113: Our own error boundary
- **Decision:** One small class component in `src/components/ui/ErrorBoundary.tsx` catches render errors below the router and shows a fixed message with a "Reload" button. It shows no error text or stack trace, and logs nothing to the console.
- **Why:** React 19 still offers error boundaries only as class components (react.dev). Ours needs about 20 lines and no dependency. Showing the error's text could reveal internal details.
- **Alternatives:** `react-error-boundary` (well known and small, but one more dependency for 20 lines); no boundary (a render error leaves a blank page).
- **Trade-off:** We write and test it ourselves. It does not catch errors in event handlers or async code; those reach the user through query states and toasts (D-57).

## D-114: Logout is not rate limited
- **Decision:** `POST /api/auth/logout` no longer counts toward the per-IP auth limit of D-63, and is never refused with 429. Login and refresh keep the limit. From the spec 5b QA (F-1).
- **Why:** The QA showed that a few logins and reloads in one minute used up the shared budget, so the next logout got 429. The client still cleared itself (D-52), but the server session and the refresh cookie stayed valid, and a reload signed the user back in. Logout can only remove access, so limiting it protects nothing and breaks server-side termination (ASVS 7.4.1).
- **Alternatives:** A separate, higher limit for logout (still refusable, so the same failure at a higher rate); keep the limit and warn the user in the UI when logout fails (the session still stays alive).
- **Trade-off:** An unauthenticated client can call logout without limit. Each call is one token lookup, like `/api/auth/me` and health, which are not limited either. A logout lost on the network still leaves the session until it expires (D-61).

## D-115: After a logout, the next login starts at `/events`
- **Decision:** The session records why it ended: `expired` (a refused refresh) or `signedOut` (logout in this tab or another). After `signedOut`, the route guard sends the tab to `/login` without a return target. After an expiry, or for a visitor who arrives signed out, the target is kept as D-105 says. From the spec 5b QA (F-2).
- **Why:** The QA showed that after the admin logged out on `/users`, the analyst who signed in next landed on `/users`. The return target is meant for the person who asked for the page; after a logout the next person may be someone else, and the path alone tells them what the previous user had open.
- **Alternatives:** Clear the target in the logout hook only (misses a logout from another tab); never keep a target (an expired session would lose its place).
- **Trade-off:** A user who logs out and signs straight back in starts at `/events`.


## D-116: Each feature folder has `api/`, `hooks/` and `components/`
- **Decision:** Inside a feature folder, files are grouped by kind, following the module layout of a comparable larger codebase:
  - The page components (`EventsPage.tsx`, `UsersPage.tsx`) stay at the folder root. They are the entry points and only render.
  - `api/`: the feature's API calls, `<name>Api.ts` (`src/api/events.ts` moves to `src/features/events/api/eventsApi.ts`, `users.ts` to `features/users/api/usersApi.ts`, `auth.ts` to `src/auth/api/authApi.ts`).
  - `hooks/`: every hook and the pure logic behind it (for example `useEvents.ts`, `eventQuery.ts`).
  - `components/`: the components that only this feature uses, each with its CSS Module.
  - `src/auth/` uses the same layout: `LoginPage.tsx`, `AuthProvider.tsx` and the session files at its root, plus `api/`, `hooks/` and `components/` (the route guards).

  What stays shared does not move: `src/api/client.ts` (the only `fetch`, D-111), `errors.ts` and `types.ts` (the wire types), `src/components/ui/`, `src/lib/`, `src/styles/` and `src/app/`. The API-layer tests (`src/api/*.test.ts`) stay in `src/api/`, because they check the client's behaviour across calls. Unchanged: no barrel files (D-50), TanStack Query and no Redux (D-52), CSS Modules (`frontend.md`). The move is its own commit, as D-103 asked of the first move.
- **Why:** The flat feature folder mixes pages, components, hooks and pure logic: `features/events/` holds 15 files of four kinds. With a fixed place for each kind, a reader finds the API call, the logic and the view without opening files, and a component holding logic stands out (D-56). Moving the API calls into the feature keeps everything one feature needs in one folder, while the client that owns the token and the refresh stays shared.
- **Alternatives:** Keep the flat folders (D-50 as built; fewer folders, but kinds mix as the feature grows); adopt that codebase's layout in full, with Redux Toolkit, RTK Query and barrel files (rejected again for the reasons in D-50 and D-52: a store and slices for an app whose only client-wide state is the session, and a rewrite of the session layer the spec 5b QA already checked); keep the API calls in `src/api/` (one folder for every call, but a feature's code splits across two places).
- **Trade-off:** Three more folder levels for a small app, and paths in older commits and documents no longer match the tree. Amends D-50 and D-111 (paths only; the boundary rules are unchanged).
- **Amended by D-117:** `features/` is now `pages/`, and the shared API layer is `lib/api/`.

## D-117: The frontend follows the larger codebase's layout: `pages/`, `shared/`, `lib/`
- **Decision:** `frontend/src` is arranged the way the comparable larger codebase arranges its frontend:
  - `pages/<Name>/`: one folder per page area (`Events`, `Users`, `Login`), with the page components at its root and `api/`, `hooks/`, `components/` and `tests/` inside (D-116 as before, renamed from `features/`).
  - `shared/components/<kebab-name>/`: one folder per base component (`button/`, `select/`, `table/`…), with its CSS Module and tests (was `components/ui/`).
  - `shared/utils/`: pure helpers (`formatTimestamp`, `downloadJson`, `cx`). `shared/hooks/` when a hook is used by more than one page.
  - `lib/api/`: the HTTP client and error mapping (was `src/api/`). `lib/auth/`: the session, the provider, the auth hooks and the route guards (was `src/auth/`, without the login page).
  - `app/`: the app root, routes and query client; `app/layout/`: the shell (`AppLayout`, `Navbar`, `NotFound`).
  - `test/` (test helpers) and `styles/` stay.
- **Why:** The aim is that someone who knows the larger codebase finds every kind of file where they expect it. The old tree mixed a flat `components/ui/` of 40 files with features, auth and the API layer at the same level.
- **Alternatives:** Keep D-116's tree (works, but differs from the codebase the team already reads); adopt the larger codebase in full, with Tailwind, Redux Toolkit and CVA (rejected for the reasons in D-52: a rewrite of tested code for no change in behaviour).
- **Trade-off:** Every file moves and every import changes once more, and paths in older specs and reports no longer match the tree. Amends D-39, D-50, D-111 and D-116 (paths only; the rules are unchanged). The move is its own commit (D-103).

## D-118: Tests live in a `tests/` folder and end in `.spec.ts(x)`
- **Decision:** Each folder with code keeps its tests in a `tests/` folder next to its source files (for example `pages/Events/tests/EventsPage.spec.tsx`, `shared/components/button/tests/Button.spec.tsx`). Test files end in `.spec.ts` or `.spec.tsx`, like the backend. Test names still start with the AC id.
- **Why:** With tests next to the code, half of each folder was tests and the source files were hard to find. The larger codebase's written standard asks for a `tests/` folder and `.spec` names; the backend already uses `.spec`.
- **Alternatives:** Keep tests next to the code (D-49 as built; one less folder, but mixed listings); `__tests__/` folders (also used in the larger codebase, but its written standard names `tests/`); one top-level `src/tests/` tree (tests far from the code they check).
- **Trade-off:** A test imports its subject from `..`, and one more folder per area. Amends D-49 (placement only).

## D-119: Frontend imports use the `@/` alias
- **Decision:** Code under `frontend/src` imports other `src` files as `@/…` (for example `@/lib/api/client`), set in `tsconfig.app.json` and `vite.config.ts`. A file may import its own folder's files with `./`; it never climbs with `../../`.
- **Why:** Paths like `../../../api/types` break on every move and do not say where a file lives. The larger codebase uses the same alias.
- **Alternatives:** Relative imports (no config, but brittle); several aliases (`@components`, `@pages`…; more config for no gain).
- **Trade-off:** Two config files must agree. The ESLint boundary rules (D-111) now match `@/` paths as well.

## D-120: Barrel `index.ts` files only for shared components and `lib/auth`
- **Decision:** Each `shared/components/<name>/` folder and `lib/auth/` has an `index.ts` that exports its public pieces, and other code imports the folder (`@/shared/components/button`). Page folders, hooks, `lib/api` and `shared/utils` have no barrel: code imports the file that defines what it uses.
- **Why:** A component folder holds several files (component, CSS Module, tests, later sub-components); the barrel gives it one public entry, as in the larger codebase. That codebase also warns that broad barrels pull whole areas into the first bundle, so barrels stay narrow.
- **Alternatives:** No barrels anywhere (D-50 as built); a barrel in every folder (the bundle risk above, and two import paths for one symbol).
- **Trade-off:** Two kinds of import in one codebase. Amends D-50 (barrels) for these folders only.

## D-121: One shared types module for the frontend and the backend
- **Decision:** The API's wire types live once, in `penguwave/shared/types/`: the allowed-value lists and their types (`SEVERITIES`/`Severity`, `ROLES`/`Role`, `USER_STATUSES`/`UserStatus`, `PERMISSIONS`/`Permission`), their guards (`isSeverity`, `isRole`, `isPermission`), and the response shapes (`SecurityEvent`, `EventPage`, `User`, `SessionUser`, `SessionResponse`, `Me`, `NewUser`, `MessageResponse`). Narrower shapes are derived (`SessionUser = Pick<User, …>`, `Me extends User`), never re-listed. The frontend imports them as `@shared/types`; the backend imports the same files, and its build now compiles `shared/` alongside `src/`. Backend entities and DTOs stay in the backend; the response mappers are typed with the shared shapes.
- **Why:** The same eight types and lists were written twice, in `frontend/src/api/types.ts` and across the backend's entities and responses, so a change on one side could silently disagree with the other. The larger codebase solves this with one shared types library for every app.
- **Alternatives:** Unify the types inside the frontend only (simpler build, but the frontend–backend duplication stays); a separate npm package with its own build (closest to the larger codebase, but a build step and a dependency for a few files).
- **Trade-off:** The backend's `rootDir` widens to `penguwave/`, so its output moves from `dist/main.js` to `dist/backend/src/main.js` (scripts and the e2e helper follow). `shared/` uses `.js` import suffixes so both the bundler and Node's ESM resolution accept it. The `frontend.md` rule "types mirror `api-spec.md` exactly" now applies to `shared/types/`.

## D-122: Components are arrow functions with a named props interface
- **Decision:** A component is written `const EventsTable = ({ events }: EventsTableProps) => { … }`, with its props in a named `interface <Name>Props` above it, and exported as `export const` (or `export default` for a page). Handlers, callbacks and helpers are arrow functions too. Never `export function X(...)`, and never inline prop types (`{ events }: { events: SecurityEvent[] }`). The one exception is `ErrorBoundary`, which React still requires to be a class (D-113). Existing code is converted file by file in the frontend alignment rounds; ESLint's `func-style: ['error', 'expression']` is switched on in the round that converts the last function declaration.
- **Why:** One way to write a component, the same as the larger codebase's standard ("always use arrow functions for component functions, handlers, callbacks"). A named props interface can be exported, extended and documented; an inline type cannot.
- **Alternatives:** Function declarations everywhere (the React docs' default, and what most of our code uses today, but it differs from the codebase we align with); allow both (the mixed style we have now).
- **Trade-off:** Arrow functions are not hoisted, so a helper must be declared before it is used. Until the last file is converted, the rule is checked in review, not by lint.
- **Done:** The last 109 function declarations (tests included) were converted in one alignment round. ESLint now enforces `func-style: ['error', 'expression']` everywhere, and a `no-restricted-syntax` rule refuses an inline type on the props of a component (a `const` whose name starts with a capital letter).

## D-123: Tables are a generic `DataTable` driven by column definitions
- **Decision:** `src/shared/components/data-table/` holds `DataTable<T>`. A page passes `columns` (each with `key`, `header`, `renderCell(row)` and an optional `cellClassName`), `data`, `getRowId`, a `caption`, and optionally `isLoading` and `emptyContent`; the table renders the header, the rows, and a single full-width row for the loading or empty state. A page defines its columns in its own file (`eventColumns.tsx`, `userColumns.tsx`) and never writes table markup. `Table` stays as the styled `<table>` that `DataTable` renders. ESLint refuses `<table>`, `<thead>`, `<tbody>`, `<tr>`, `<th>` and `<td>` outside `src/shared/components/`.
- **Why:** Each table repeated the same header and row markup by hand, so every new list meant a new hand-written table and a new place for mistakes. The larger codebase drives every table from column configuration, with loading and empty states inside the table. Columns as data keep a page down to what is particular to it: which fields, and how each cell looks.
- **Alternatives:** Keep `Table` with hand-written rows (what we had); a table library such as TanStack Table (sorting, filtering and virtualization we do not need, for one more dependency); copy the larger codebase's `DataTable` in full (compact mode, sticky columns, selection and expandable rows we do not use).
- **Trade-off:** A column's cell is a render function, so a table with per-row state (the users table's self row) builds its columns from the page's handlers. Sorting, selection and expandable rows are added to `DataTable` when a page needs them, not before.
- **Amended by D-125:** loading and errors come from `QueryBoundary`; `DataTable` no longer takes `isLoading` and keeps only the empty state.

## D-124: `Select` takes typed options; labels live in each page's `constants.ts`
- **Decision:** `Select<T extends string>` takes `options: { value: T; label: string }[]`, a `value: T` and `onValueChange(value: T)`, and renders the `<option>` elements itself. It reports only a value from its options, so callers never re-check it with `isRole` or `isSeverity`. Display labels for wire values live in the page's `constants.ts` as a `Record` over the shared type (`ROLE_LABELS: Record<Role, string>`, `SEVERITY_LABELS: Record<Severity, string>`), and the options are built from the shared lists (`ROLES.map(...)`). ESLint refuses `<option>` outside `src/shared/components/`.
- **Why:** The role options were written by hand twice and the severity options once, although `ROLES` and `SEVERITIES` already exist in `@shared/types`, and each caller narrowed the returned string again. A `Record` over the shared type makes a new role or severity fail the build until it has a label. The larger codebase keeps such label maps in per-page constants files.
- **Alternatives:** Keep `<option>` children (what we had: hand-written lists and a check at every call site); put the labels in `@shared/types` (they are display text for this app, not part of the API contract); a headless select library like the larger codebase's (a dependency for a native control that already works).
- **Trade-off:** A select with an "all" entry adds it as an option of its own and maps it back (`"ALL"` → no filter) in its handler.

## D-125: A page's query states come from one `QueryBoundary`
- **Decision:** `src/shared/components/query-boundary/` holds `QueryBoundary<T>`. It takes a TanStack Query result and a render function: while the query is pending it shows `LoadingState`; on an error it shows `ErrorState` with the text from `messageFor` and a Retry button that refetches; on success it renders `children(data)`. `notFoundMessage` shows a fixed text without Retry on a 404 (D-5). Every page query goes through it; `DataTable` keeps only the empty state (amends D-123). Errors of mutations (export, create user) and fixed messages still use `ErrorState` directly. ESLint refuses importing `LoadingState`, and `ErrorState` with `onRetry`, outside `src/shared/components/`.
- **Why:** The events, users and event pages each wrote the same error-with-Retry branch, and loading was shown two ways (inside the table, or by the page). The larger codebase has a `ListStateBoundary` for exactly this, so no list hand-rolls its own states. One component also means one place for the rule that error text comes from `messageFor`, never from the response (D-112).
- **Alternatives:** Keep each page's own branches (what we had); a `ListStateBoundary` with boolean props like the larger codebase's (each page would still read `isPending`, `isError` and `error` itself); React Suspense with `useSuspenseQuery` and an error boundary per page (changes how every query is written, for the same result).
- **Trade-off:** During the first load a list shows "Loading…" without its table header. A page that needs a different state per error status adds a prop here, not a branch in the page.

## D-126: Label–value details are a `DetailList` driven by field definitions
- **Decision:** `src/shared/components/detail-list/` holds `DetailList<T>`. A page passes `fields` (each with `key`, `label`, `renderValue(item)` and an optional `valueClassName`) and the `item`; the list renders a `<dl>` with one `<dt>`/`<dd>` pair per field. A page defines its fields in its own file (`eventFields.tsx`), the same way it defines table columns (D-123). ESLint refuses `<dl>`, `<dt>` and `<dd>` outside `src/shared/components/`.
- **Why:** The event page wrote six label–value pairs by hand, each a new place for a missing label or a broken layout. The larger codebase renders detail fields through a shared field component (`DrawerField`), never as page markup. Fields as data match the table columns, so a page has one way to say "show these properties of this record".
- **Alternatives:** Keep the hand-written `<dl>` (what we had); a `DetailRow` component the page repeats per field (less markup, but the list of fields is still spread through the page); render the fields from the object's keys (no control over order, labels or formatting).
- **Trade-off:** A field's value is a render function, like a column's cell. The list's layout (two columns, label in bold) is the same everywhere; a page that needs another layout adds a variant here.

## D-127: Every page title comes from `PageHeader`
- **Decision:** `src/shared/components/page-header/` holds `PageHeader`: a `title` rendered as the page's `<h1>`, an optional `description` under it, optional `actions` on the right, and a `size` (`lg` for list pages, the default; `md` for the sign-in card; `sm` for a record's title; `display` for the 404). Pages pass `className` only to place the header. ESLint refuses `<h1>` outside `src/shared/components/`.
- **Why:** Five pages each wrote their own `<h1>` with a `.title` class, and two of those classes were identical. The larger codebase has a `PageHeader` for this. One component gives every page the same heading level, spacing and title-with-actions layout.
- **Alternatives:** A shared `.title` class in a global stylesheet (fewer files, but the heading level and the actions layout stay hand-written); keep each page's own title (what we had).
- **Trade-off:** Spacing around the titles changes slightly where pages used their own margins. Sub-headings (`<h2>`) are not covered yet.

## D-128: Every form is a `Form`, and its error shows in one place
- **Decision:** `src/shared/components/form/` holds `Form`: a `<form>` that stacks its fields, shows an optional `title` (`<h2>`), and announces `error` as text in a `role="alert"` paragraph. Other props go to the `<form>` (`action`, `onSubmit`, `aria-label`). `TextField` takes a `hint`, linked to the input through `aria-describedby`. ESLint refuses `<form>` and `role="alert"` outside `src/shared/components/`.
- **Why:** The sign-in page and the new-user form each wrote the `<form>`, the error paragraph, the field spacing and the error CSS by hand, and the two error classes were identical. The larger codebase builds forms from shared form parts. One component keeps every submit error announced the same way, as text only.
- **Alternatives:** The larger codebase's schema-driven form (fields from a schema, a footer with submit and cancel; far more than two forms need, and it brings a form library); only a shared `FormError` component (the error is shared, the layout is not).
- **Trade-off:** Field spacing comes from the form's gap, so a page cannot space one field differently without its own class.

## D-129: A component that knows nothing of its page lives in `shared/components`
- **Decision:** `Pagination` moves from `pages/Events/components/` to `src/shared/components/pagination/`. A component under `pages/<Name>/components/` must use something of its page (its hooks, constants or api) or the wire types from `@shared/types`; `src/app/tests/sourceRules.spec.ts` fails on one that uses neither. The row layout that `Pagination` and `ErrorState` both wrote is `shared.module.css`'s `.inlineRow`.
- **Why:** `Pagination` takes only numbers and a callback, yet sat inside the events page, where no other page could use it without crossing a page boundary (D-111). Its CSS was the same as `ErrorState`'s. The larger codebase keeps such pieces with its shared components.
- **Alternatives:** Build paging into `DataTable` (couples the table to how the server pages, which only one list does); leave it in the page until a second list needs it (the misplacement stays invisible).
- **Trade-off:** The placement check reads imports, so a generic component that imports a page constant by habit would pass; review still has to catch that.

## D-130: A style written twice moves to a shared stylesheet
- **Decision:** `TextField` and `Select` take their label, control, focus and size classes from `src/shared/components/field.module.css`. `shared.module.css` holds the small styles several components repeated: `.mutedText` (hints, notes, the signed-in email), `.buttonRow` (buttons side by side), `.statusText` (the loading and empty messages, now one rule for `LoadingState` and `EmptyState`) and `.inlineRow` (D-129). `src/app/tests/sourceRules.spec.ts` reads every CSS Module and fails when two rules hold the same declarations (two or more).
- **Why:** `TextField` and `Select` repeated seven rules line for line, `LoadingState` and `EmptyState` were the same rule under two names, and the muted small text and the button row were written in four places. The larger codebase styles its fields from one set of shared classes. A change to how a field looks is now one edit.
- **Alternatives:** CSS Modules `composes` from each component's own file (keeps a file per component, but the duplicate check would have to understand `composes`); a stylelint plugin (no stock rule finds repeats across files).
- **Trade-off:** Two rules that match by chance must now share a class or differ, even where the two places are unrelated. The test reads the files from disk through a one-function Node declaration in `src/test/node-fs.d.ts`, since the app is typed for the browser.

## D-131: User-facing text lives in each page's `constants.ts`
- **Decision:** Every text a page shows (titles, labels, placeholders, button text, column headers, empty and not-found messages, dialog and toast text) sits in one `<PAGE>_TEXT` object in that page's `constants.ts`: `EVENTS_TEXT`, `USERS_TEXT`, `LOGIN_TEXT`, and `APP_TEXT` in `src/app/constants.ts` for the navigation bar and the 404 page. Text with values is a function (`resultsCount(total)`). ESLint refuses, in `src/pages/` and `src/app/`, letters in JSX text, a string literal rendered directly (also through `?:` and `&&`), a string literal for a prop users read (`title`, `label`, `placeholder`, `caption`, `message`, `aria-label` and the like), and a string literal for a `header`, `label`, `text`, `title`, `message`, `confirmLabel` or `description` key outside `constants.ts`. Label keys for credentials are named `emailLabel` and `passwordLabel`, so the K1 check for `password: "…"` keeps working unchanged.
- **Why:** About 60 strings were spread over eleven files, so changing a word meant searching the tree, and the same label ("Severity", "Asset") was typed in two files. The larger codebase keeps all display text in a `<MODULE>_TEXT` object per module.
- **Alternatives:** An i18n library (only one language is planned); text constants inside each component file (still scattered, and not checkable).
- **Trade-off:** Reading a component now means looking up its text in another file. The shared components keep their own default text (`Loading…`, `Retry`, `Previous`), since they belong to no page. Error messages stay in `lib/api/errors.ts`, which is already a constants module.

## D-132: A cool-neutral palette with an indigo primary and tinted status colors
- **Decision:** `tokens.css` moves from flat greys (`#f5f5f5`, `#333`) and `#0066cc` to cool neutrals (page `#f6f7f9`, text `#1d2939`, muted `#5d6679`, hairline borders `#e4e7ec`) and an indigo primary `#3451d1` with `-hover` and `-subtle` steps. Danger, success, neutral and each severity get a matching pale background (`--color-severity-high-bg` and the like) so they can be shown as tinted pills. Every text color keeps 4.5:1 on white and on the page, written next to the token.
- **Why:** The old palette read as an unstyled 2010s admin page. Cool neutrals and one saturated accent are what current ops and developer dashboards use (Linear, Vercel, Sentry), and tinted backgrounds let severity be seen before it is read.
- **Alternatives:** Keep the colors and change only shapes (the dated look is mostly the colors); a full brand palette with several accents (nothing in the product needs more than one).
- **Trade-off:** Token names stay the same, but every screen changes color at once, so screenshots in older docs no longer match.

## D-133: Form controls have a 3:1 border, a focus ring and one select chevron
- **Decision:** Inputs and selects (`field.module.css`) get a `#7f899b` border (3.53:1 on white, 3.29:1 on the page), 36px/30px heights shared with buttons, a hover border, a 2px primary outline plus a soft ring on `:focus-visible`, and a muted disabled look. `select` drops the native arrow (`appearance: none`) for an inline SVG chevron and gets a minimum width so it does not collapse in a narrow table cell.
- **Why:** The old `#ccc` border was 1.6:1, below the WCAG 1.4.11 minimum for a control's edge, and native select arrows differ on every browser. Equal heights make a toolbar of field and button line up.
- **Alternatives:** A lighter border like most design kits (`#d0d5dd`, 1.47:1, fails 1.4.11); a custom dropdown component (code, and the native select is already accessible).
- **Trade-off:** Fields look a little darker-edged than in the lightest modern kits.

## D-134: Depth and shape: a radius and shadow scale, cards, pills and a translucent bar
- **Decision:** New tokens: radii 6/8/12/full, shadows `xs`/`sm`/`md`/`lg`, a focus ring shadow and a login glow. Tables, the event detail, the add-user form and the login box are cards (12px radius, hairline border, soft shadow); the table keeps rounded corners through `border-collapse: separate`, hovers rows, and uses `tabular-nums`. Badges are pills with a dot (`::before`). The navbar is sticky and translucent with a blur, and the current page is a filled pill. Event titles read as text and turn primary on hover; detail tags are pills. All of it is CSS: no component, prop or markup changed.
- **Why:** Flat boxes with 1px borders and underlined links were the other half of the dated look. Layered shadows and pills give hierarchy without adding elements.
- **Alternatives:** A component library (Radix, shadcn) for the look (new dependencies and a rewrite, against D-39); heavier borders instead of shadows (busier).
- **Trade-off:** `backdrop-filter` costs a little paint on scroll; browsers without it show the bar at 82% white, which still reads.

## D-135: Short motion, and none for users who ask for less
- **Decision:** Hover and focus changes fade in 120ms; the dialog, its backdrop, toasts and the add-user panel enter in 180ms with `ease-out`. Entrance animations sit under `prefers-reduced-motion: no-preference`, and `global.css` cuts every transition and animation under `reduce`. Nothing loops.
- **Why:** Small transitions make the UI feel responsive; long or looping ones get in the way of a tool people use all day and can make some users ill.
- **Alternatives:** No motion (feels static); a motion library (a dependency for a few keyframes).
- **Trade-off:** The `reduce` override uses `!important`, the one place the stylesheets do.

## D-136: Below 720px the layout reflows instead of overflowing
- **Decision:** Under `max-width: 720px` tables scroll sideways inside their own card (`display: block; overflow-x: auto`), the search and severity filters take full width, the navbar wraps and truncates the email, the detail list becomes one column, the page padding shrinks and toasts sit at the top with the screen's side margins (D-138). The breakpoint is the one literal pixel value in the modules, since a media query cannot read a custom property.
- **Why:** At phone width the navbar and both tables pushed the page wider than the screen and the role select collapsed to its arrow.
- **Alternatives:** Card-per-row layouts on mobile (needs different markup); leave mobile as is (the product is desktop-first, but the overflow looked broken).
- **Trade-off:** A table on a phone still needs a sideways swipe to see its last columns.

## D-137: The system font stays, and there is no dark mode yet
- **Decision:** Text keeps the system font stack (now with tighter letter-spacing on headings, antialiasing and `tabular-nums` in tables). No webfont is loaded and no dark theme is added.
- **Why:** A webfont means a self-hosted file and a CSP review for little gain on macOS and Windows, whose system fonts are already modern. Dark mode doubles the colors to check for contrast; the tokens are ready for it, so it can come later as one override block.
- **Alternatives:** Inter, self-hosted in `public/` (consistent across systems, one more asset); `prefers-color-scheme: dark` now (more review than this pass needs).
- **Trade-off:** Linux and older Windows show their own fonts, so the look varies slightly by system.

## D-138: Toasts appear at the top center
- **Decision:** The toast region sits at the top center of the screen, just under the navbar (`top: navbar-height + space-3`), and toasts slide down into place. Under 720px it sits at the top with the screen's side margins, over the wrapped navbar.
- **Why:** The user asked for it. The top center is where the eye is after clicking a button in the page header or a table row, and it matches the bar the message comes from.
- **Alternatives:** Bottom right (the earlier place, common in dashboards but easy to miss on a wide screen); top right (near the account menu, far from most actions).
- **Trade-off:** For a few seconds a toast covers the top of the page content, and on phones the navbar.

## D-139: Emails are compared in NFKC form, through one function
- **Decision:** One function, `normalizeEmail()` in `backend/src/common/`, NFKC-normalises an email and then lowercases it. Every place that stores or compares an email uses it: creating a user, the login lookup and the login rate-limit key. A check fails the build if an email is lowercased anywhere else. Existing rows are not migrated, because every seed email is ASCII and NFKC leaves ASCII unchanged. Amends D-4. Fixes QA finding N-1 of spec 4.
- **Why:** QA created `ａnalyst@penguwave.io`, with a fullwidth `a`, next to `analyst@penguwave.io`. The two look the same to an admin reading the users table or the log, but they are separate accounts with separate rate-limit counters. NFKC folds compatibility forms such as fullwidth letters and ligatures into their plain form, so both spellings become the same account and the duplicate gets 409 (D-100).
- **Alternatives:** Document it as a limitation (only an admin can create users, so the risk was confusion rather than an attack); ASCII-only emails (closes every look-alike, but rejects valid international addresses).
- **Trade-off:** NFKC does not fold look-alikes from other scripts, such as a Cyrillic `а`. That needs a confusables check (Unicode TR 39), which is listed as a known limitation. A database created before this change that holds a non-NFKC email would need that row fixed by hand.

## D-140: Password length counts Unicode code points
- **Decision:** No code change. `api-spec.md` states that the 15-128 character rule (D-60) counts Unicode code points, not UTF-16 units or bytes, so 100 emoji count as 100 characters. Closes QA finding N-2 of spec 4.
- **Why:** NIST SP 800-63B-4 counts characters and asks that all printing characters, including emoji, be accepted. The behaviour was already correct and tested; only the documentation was missing.
- **Alternatives:** Count bytes (a non-Latin password would reach the limit sooner, for no security gain); count UTF-16 units (what JavaScript's `length` gives, an implementation detail).
- **Trade-off:** At most 128 code points can be up to 512 bytes of UTF-8, well within the 10 kB body limit (D-27) and argon2id's input.

## D-141: An out-of-range page in the URL is replaced with the last page
- **Decision:** On the events page, once the response gives the total, a `page` past the last page replaces the URL with the last page (`replace`, so Back does not return to the empty page). `frontend.md` gets the rule: a valid URL value that is out of range is corrected, just as an invalid one falls back to the default (D-54). A test covers it.
- **Why:** A user with 12 events who opened `/events?page=2` saw an empty list, "Page 2 of 1" and an enabled Previous button. Nothing leaked, because the server scopes every query (D-84), but a reviewer can reach this in two clicks.
- **Alternatives:** Document it as a known limitation (smaller spec, visible bug); clamp only the label in `Pagination` (the table would still be empty).
- **Trade-off:** One extra request when the URL is out of range: the first page request returns no items, then the last page is fetched.

## D-142: One command to run locally: a root npm script with `concurrently`
- **Decision:** `penguwave/package.json` has two scripts. `npm run setup` runs `npm ci` in `backend/` and `frontend/`. `npm run dev` starts the backend and the Vite dev server together through `concurrently`, with prefixed output, and Ctrl-C stops both. `concurrently` is a dev dependency pinned to a version published at least 7 days before it is installed (D-51). Creating `backend/.env` stays a manual, documented step, because it holds the reader's own secrets.
- **Why:** A-7.1 and `tech-stack.md` ask for one command to start both apps. npm is already required, and `concurrently` works the same on macOS, Linux and Windows and handles stopping both processes.
- **Alternatives:** A small Node script of our own (no dependency, more code to keep); a shell script (no Windows, fiddly cleanup); Docker Compose (needs Docker and native builds in an image, against D-1).
- **Trade-off:** One more dev dependency and a third `package.json`. A setup script that wrote `.env` with generated secrets was rejected: it would hide where secrets come from, which is what the README should teach.

## D-143: Dependency updates inside the current ranges, an install-script allowlist, and a blocking frontend audit
- **Decision:** Fixes K13.
  - The frontend is updated with `npm update --before=<7 days ago>` inside its current ranges. This fixes both high-severity production findings in `react-router` (7.13.0 to 7.18.7), and 17 of the 19 findings in total. `@testing-library/user-event`'s range is lowered from `^14.6.14` to `^14.6.13`, because 14.6.14 was only 3 days old. The backend has nothing newer inside its ranges, and its production audit is clean.
  - The frontend gets an `allowScripts` list like the backend's (D-43): `esbuild` allowed by exact version, `fsevents` denied.
  - In `frontend-ci.yml`, the production audit (`npm audit --omit=dev --audit-level=high`) loses `continue-on-error`, so it blocks as in the backend (D-51). The full report stays informational.
  - Only versions released at least 7 days earlier are used.
- **Why:** D-58 made the frontend audit report-only until this fix. With the findings gone, a blocking audit catches the next vulnerable production dependency on the PR that adds it. Install scripts run arbitrary code at install time, and the frontend was the one place still running them unchecked (spec 5b report).
- **Alternatives:** Updates only, without `allowScripts` (leaves the gap); major upgrades too, such as TypeScript 7 (more risk and churn in the delivery spec, and no security finding needs them).
- **Trade-off:** Majors stay for Dependabot to propose later. Upgrading `esbuild` (through Vite) now needs an explicit approval step. The 7-day rule leaves two dev-only findings until their fixes are old enough: `cross-spawn` 7.0.6 (critical, Windows only, used by ESLint with fixed arguments; fixed in 7.1.1, released 2026-11-28 late in the day) and `minimatch` (low). They show in the informational full audit, and Dependabot will propose them.

## D-144: Node.js 26 declared and enforced in both apps
- **Decision:** Fixes K34.
  - The frontend declares `engines.node` `>=26` and has `.nvmrc` (26), like the backend (D-35).
  - Both apps get an `.npmrc` with `engine-strict=true`, so `npm ci` on an older Node.js stops at once with a message naming the required version.
  - `frontend-ci.yml` reads `node-version-file: penguwave/frontend/.nvmrc` instead of a hard-coded `'26'`.
  - `frontend/README.md` no longer says "Node.js 18+".
  - The README states the requirement first.
- **Why:** On Node.js 22.11, Vitest and the NestJS 12 backend fail with `ERR_REQUIRE_ESM`, an error that does not point to the cause. Without `engine-strict`, npm only warns about `engines`. One source for the version (`.nvmrc`) keeps CI and local runs the same.
- **Alternatives:** `engines` only (a warning that is easy to miss); a preinstall version check script (our own code doing what npm already does).
- **Trade-off:** A reviewer on an older Node.js cannot install at all until they switch (for example with `nvm use`), but they get a clear message instead of a confusing failure.

## D-145: The frontend CSP is documented and enforced by `vite preview`
- **Decision:** Fixes K33. The policy is `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`, unless checking the build shows that a directive must change. Any change is recorded here. It is set in `preview.headers` in `vite.config.ts`, so `npm run preview` serves the production build under it. The README's deployment section gives the same header for the reverse proxy that would serve the static files in production. The dev server is not covered, because Vite's hot reload injects inline code.
- **Why:** The threat model promises to "block injected scripts with a browser policy". Rendering event text as plain text (D-18) is the first defense; a CSP limits the damage if a future change reintroduces an HTML sink. Setting the policy where the build is served makes the README's claim checkable rather than aspirational. A `<meta>` tag cannot carry `frame-ancestors`.
- **Alternatives:** README only (the policy would never be tested against the build); a `<meta http-equiv>` tag in `index.html` (no `frame-ancestors`, and it breaks the dev server).
- **Trade-off:** The development server runs without a CSP. A future dependency that needs inline styles would fail under `preview` and need a reviewed change to the policy.

## D-146: `.env.example` is kept complete by a test
- **Decision:** A backend unit test reads `backend/.env.example`, takes every variable name, including commented ones such as `# TRUST_PROXY=`, and checks that the set equals `KNOWN_VARIABLES` in `environment.ts`. Spec 1 already checked one direction (every known variable is in the file); this adds the other (no stale or misspelled variable in the file). Completes D-23.
- **Why:** D-23 asked spec 6 to check the file. With both directions a test keeps it true for every later change: a variable cannot be added to the code without telling the person who deploys it, and the file cannot name a variable the code ignores.
- **Alternatives:** Keep the one-direction test (a renamed variable would leave its old name in the file); generating the file from the code (more machinery than one file needs).
- **Trade-off:** Comments in `.env.example` must keep the `NAME=` form for commented variables.

## D-147: The README states only what the code does, and cites where
- **Decision:**
  - `penguwave/README.md` is written for an engineer who is not a security specialist (A-0.3). It is ordered: what it is, prerequisites, quick start, how to check it works (including at least one security check), how authentication works, how authorization is enforced, how we would deploy securely, known limitations, and where to read more.
  - It links to `docs/threat-model.md` and to decision entries instead of repeating them.
  - Each security claim names the file or test that proves it, and the spec's report has a table: claim, then code or test, then checked.
  - The quick start is run on a clean clone before the spec is done.
  - It shows how to generate secrets (`openssl rand -base64 32`) but never shows a real one.
  - The root `README.md` points to `penguwave/`.
- **Why:** Reviewers grade reasoning (A-0.6). A README that promises more than the code does is worse than a short one, because an operator would trust it in production.
- **Alternatives:** A long README that repeats the decision log (two copies drift apart); a short README with links only (does not answer A-7.2 to A-7.4 on its own).
- **Trade-off:** Cited paths must be kept current when code moves; the claims table in the report is the place to check them.
- **Amended by D-151:** the README is shorter; a claim links to its code file, and the tests behind each claim are named in the spec 6 report and the decision entries.

## D-148: The two QA fixes stay in spec 6, as their own commits
- **Decision:** The NFKC email fix (D-139) and the out-of-range page fix (D-141) are built in spec 6, each as a separate `fix:` or `security:` commit in its own task group, not in a new spec.
- **Why:** Spec 6 is the last spec, both fixes are small, and the user chose to run the whole spec at once. Separate commits keep the history readable: a reviewer can tell delivery work from behaviour changes.
- **Alternatives:** A small spec "5c — QA fixes" before spec 6 (cleaner story, one more round of shaping for two small changes).
- **Trade-off:** Spec 6 is no longer documentation and delivery only; its report lists the two fixes separately.

## D-149: Documentation is written so a junior engineer can follow it
- **Decision:** Every document a person reads (README, reviewer docs, specs) is written for a junior engineer: short sentences, numbered one-action steps, exact commands before explanations, and each security term defined in one sentence when it first appears. Added to `documentation.md`.
- **Why:** The user asked for documentation that is simple and clear. The assignment's reader is an engineer who is not a security specialist (A-0.3); text a junior can follow is text that reader can follow.
- **Alternatives:** Write for a security reviewer (shorter, but loses the stated audience).
- **Trade-off:** Documents get a little longer where a term needs its one-line definition.

## D-150: The access token is checked without the database, except on admin routes
- **Decision:**
  - At login and refresh, the server reads the user and their role's permissions and puts `email`, `role` and `perms` in the access token, next to `sub` and `sid`. The token still lives 15 minutes.
  - `AuthGuard` only verifies the token (signature, algorithm, type, issuer, audience, expiry, claim types). It builds the caller from the claims and does not touch the database. An unknown role is rejected; unknown permission strings are dropped.
  - Routes that need a permission in `FRESH_CHECK_PERMISSIONS` (today only `users:manage`) are checked against the database on every request by `PermissionsGuard`, through `AuthService.currentUser`: the user must exist and be active (else 401), the session must be alive (else 401), and the permission is taken from `role_permissions` now (else 403).
  - Supersedes D-82, amends D-64, D-68 and D-93.
- **Why:** The user chose to avoid a database read on every request, which is the main reason to use a signed access token (D-3). Changing users and roles is the dangerous action, so those routes keep the instant check: a disabled, demoted or logged-out admin is refused at once. This is the common OAuth pattern (RFC 9700): short-lived self-contained access tokens, state checked at refresh, a fresh check for sensitive actions.
- **Alternatives:**
  - Keep D-64 and D-82: every request checks the database (instant revocation everywhere, three lookups per request).
  - Fully stateless, admin routes included: simplest, but a disabled admin could still manage users for up to 15 minutes.
  - An in-memory cache invalidated on logout and disable: few database reads and instant revocation, but correct on one instance only, and more code.
  - A 5-minute access token: a shorter window for the same design. The user chose to keep 15 minutes.
- **Trade-off:** On ordinary routes (events, `/me`), logout, theft detection, disabling, deleting and role or permission changes take effect only when the access token expires: up to 15 minutes. This is a known gap against ASVS 5.0 7.4.1 (L1), which expects a self-contained token to stop working at logout, accepted for the read-only routes. The refresh token still dies at once, so the session cannot be extended. Tests: `AC-24`, `AC-28`, `AC-38` to `AC-45` in `guard.e2e-spec.ts`; `AC-13`, `AC-13b` in `authorization.e2e-spec.ts`.

## D-151: A short README
- **Decision:** `penguwave/README.md` is cut from about 300 lines to about 130. It keeps the order of D-147 (what it is, run, one security check, authentication, authorization, production, limitations) but gives each topic a few bullets or one table. A security claim links to the code file that does it; test names and the longer reasoning stay in the decision log, the threat model and `docs/architecture.md`. The authentication and authorization sections describe D-150. Amends D-147.
- **Why:** The user found the README too long and asked for a shorter, simpler one. A reviewer should understand how to run it, how login works and how access is enforced in a few minutes (A-0.3, A-0.5).
- **Alternatives:** Keep the long README and add a summary at the top (still long to scroll); split it into several files (more places to look).
- **Trade-off:** Fewer details in one place: a reader who wants the proving test for a claim follows the decision link.

## D-152: `npm run setup` creates the .env file with random secrets
- **Decision:**
  - `npm run setup` ends with `scripts/create-env.mjs`. If `backend/.env` does not exist, it copies `backend/.env.example` and fills in a random `JWT_SECRET` (32 bytes from `crypto.randomBytes`), a random password for each of the four demo users, and `TRUST_PROXY=loopback`. The file is created with mode 600.
  - It prints the demo users and their passwords once, in the terminal. The server never logs them.
  - Passwords are 4 groups of 4 characters from an alphabet without look-alikes (`k7Qm-vXr9-Lp4w-Ze8n`): 19 characters, about 92 bits, inside the 15-128 rule (D-17, D-60).
  - An existing `.env` is never overwritten: the database keeps the users created with the old passwords.
- **Why:** A reviewer should run the project with two commands and no hand editing. Today they run `openssl`, edit six lines and uncomment one. Random values keep the security rule "no default or hard-coded credentials" (security standard) and are stronger than passwords a person would pick.
- **Alternatives:** Keep manual editing (works, but six steps where a mistake stops the start); fixed demo passwords in the README (breaks the no-default-credentials rule); a "create the first admin" page (whoever reaches the server first becomes admin, more code, and the seeded analysts with events would still be needed); self-registration (wrong for an internal portal where admins decide who gets in).
- **Trade-off:** One more script to maintain. Deleting `.env` but not the database gives passwords that do not match the users; the README says to delete both. Test: `create-env.spec.ts`.

## D-153: The README labels the process folders as optional reading
- **Decision:** One line after the README's "More detail" links says that `agent-os/`, `.claude/` and `.archify/` hold how we worked (specs, standards, the full decision log) and are optional reading. Reviewer documents hold no interview or preparation wording; the "interview" line in `docs/architecture.md` is removed.
- **Why:** An independent review (2026-12-09, `docs/assignment-mapping.md`) found that a grader meets about 60 process files and cannot tell whether they must read them. The assignment asks for a clear, focused submission (A-0.1) and allows AI tools, and the process shows how we reasoned, so the folders stay and are labelled.
- **Alternatives:** Delete the folders from the submission (loses the record of how decisions were made, which the assignment values); move them to a separate branch (the grader would not find them); leave them unlabelled (the grader may read them as noise).
- **Trade-off:** The folders still add size to the repository. A grader who skips them misses the longer reasoning, which the README links reach anyway.
- **Amended (2026-12-09):** `.archify/` is not committed, so the README no longer names it. The line became a short "Repository layout" note that points to the decision log and the threat model. The pasted spec-session prompt (`agent-os/spec-session-prompt.md`) was removed: it was a one-time session tool, not documentation.

## D-154: A "Beyond the brief" section in the README
- **Decision:** README §5 lists, in one line each, the four features that go past the assignment: the database check on admin routes (D-150), the per-user rate limit (D-80), PostgreSQL by configuration, and the last-admin rule under concurrency (D-95). Known limitations becomes §6. Login rate limiting is not listed: it is a baseline defense against password guessing, not an extra.
- **Why:** An independent review (2026-12-09, `docs/assignment-mapping.md`) said a grader could read these features as over-engineering against "keep it clear and focused" (A-0.1). Naming them as deliberate, with the reason, answers that without removing tested security code.
- **Alternatives:** Remove the features (loses working, tested defenses close to submission; the per-user limit was the only real candidate); say nothing (the grader decides alone whether they are sprawl).
- **Trade-off:** The README grows by about ten lines.
- **Superseded (2026-12-09):** a second review found §5 repeated §2 and §3. Its points moved into §3 (per-user limit) and §4 (PostgreSQL); the other two were already in §2 and §3. Known limitations became §5 and now states the two main trade-offs (the 15-minute token window and the per-email lockout) plainly.

## D-155: Node.js 22.23.4, the same version as the Gmail add-on
- **Decision:** `.nvmrc` in `penguwave/`, `backend/` and `frontend/` is `22.23.4`, and `engines.node` is `^22.22.3 || ^24.15.0 || >=26`. `engine-strict=true` stays (D-144). Supersedes D-35.
- **Why:** The repository has two projects, and the Gmail add-on pins Node.js 22.23.4 with `engine-strict`. With PenguWave on Node.js 26, a reviewer with one Node.js install could not run both. The range is the strictest one among our dependencies (`@angular-devkit/*`, used by the NestJS CLI). On 22.23.4 the full setup, lint, build and every test pass, with npm 10.9; the `ERR_REQUIRE_ESM` failure behind D-144 was on 22.11, before Node.js 22.12 loaded ES modules from `require`.
- **Alternatives:** Keep Node.js 26 (two Node.js versions for one repository); drop `engine-strict` (a wrong version gives a confusing error instead of a clear one).
- **Trade-off:** Node.js 22 is in maintenance LTS, not active LTS. It still gets security fixes until April 2027, past the life of this assignment.

## D-156: `DB_SSL` turns on TLS for PostgreSQL
- **Decision:** An optional `DB_SSL` variable, `true` or `false`, off when unset. With `true`, the PostgreSQL connection uses TLS and verifies the server's certificate (`rejectUnauthorized: true`) against Node.js's trusted CAs; a private CA is added with Node.js's own `NODE_EXTRA_CA_CERTS`. SQLite ignores it. Tests: `environment.spec.ts`, `database.module.spec.ts`.
- **Why:** The README recommends PostgreSQL in production, where the database usually runs on another machine. Without TLS, passwords and event data would cross the network in clear text. A review found there was no way to turn it on.
- **Alternatives:** Always on (breaks the local Docker database used by the PostgreSQL tests, which has no certificate); separate variables for a CA file and client certificates (more settings than this project needs; `NODE_EXTRA_CA_CERTS` covers a private CA).
- **Trade-off:** One more variable. Mutual TLS (client certificates) is not supported.

## D-157: The dev proxy follows the API's `PORT`
- **Decision:** `frontend/vite.config.ts` sends `/api` to `localhost:<PORT>`, where `PORT` comes from the environment, else from `backend/.env`, else 3001. The backend already reads `PORT` the same way, so one setting moves both. `PORT=3917 npm run dev` starts everything on another API port.
- **Why:** A review found that with port 3001 taken, `npm run dev` failed with `EADDRINUSE` and the API could not move without editing code.
- **Alternatives:** A separate `API_PORT` variable for the frontend (two settings that must match); a fixed port with a "port must be free" note (the previous behavior).
- **Trade-off:** The frontend config reads one value from the backend's `.env`. Checked by hand (`PORT=3917 npm run dev` with 3001 and 5173 taken); there is no automated test of the Vite config.
