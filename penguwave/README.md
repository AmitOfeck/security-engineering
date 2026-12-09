# PenguWave

A portal for security analysts: they sign in and review security events, and admins manage users.

We got the frontend only, with no backend and several security flaws. This folder adds a secure backend and fixes the frontend.

| Folder | What it is |
|---|---|
| `backend/` | The API: NestJS, TypeScript, SQLite |
| `frontend/` | The web app: React, Vite |
| `shared/` | Types used by both |

More detail: the [threat model](docs/threat-model.md) (half a page, written before the code), the [architecture](docs/architecture.md), and the [decision log](agent-os/product/decisions.md) (start with the "Key decisions" table).

**Repository layout.** Besides the code, two kinds of files show how the work was done with an AI assistant. You do not need them to run or review the project:
- `agent-os/`: the product documents, the [decision log](agent-os/product/decisions.md), the coding standards, and one folder per spec with its plan and test report.
- `CLAUDE.md` and `.claude/commands/`: the instructions and the workflow commands the assistant followed.

They show the process. The best evidence of the reasoning is the threat model and the decision log linked above.

---

## 1. Run it

You need:
- **Node.js 22.23.4**, the same version as the Gmail add-on (`.nvmrc`). Any 22.x from 22.22.3, 24.x from 24.15, or 26 also works. Check with `node -v`. To install it: with nvm, `nvm install` in this folder; without nvm, download Node.js 22 LTS from https://nodejs.org/en/download. An older Node.js stops `npm run setup` with `EBADENGINE` and the version it needs.
- Free ports **3001** (the API) and **5173** (the web app). If one is taken, see "Ports" below.

No database server or Docker: the data is one SQLite file.

1. Install and create the settings file:
   ```bash
   cd penguwave
   npm run setup
   ```
   This creates `backend/.env` with a random signing key and random passwords for the demo users, and **prints the passwords at the end**. Lost them? They are the `SEED_*_PASSWORD` lines in `backend/.env`.
2. Start:
   ```bash
   npm run dev
   ```
3. Open http://localhost:5173 and sign in with a demo user:

| Email | Role | Sees |
|---|---|---|
| `admin@penguwave.io` | admin | All 50 events, and the Users page |
| `analyst@penguwave.io` | analyst | Only their own 17 events |
| `viewer@penguwave.io` | viewer | Only their own 12 events |
| `disabled@penguwave.io` | analyst, disabled | Cannot sign in |

No password is fixed in the code: every machine gets its own ([D-152](agent-os/product/decisions.md#d-152-npm-run-setup-creates-the-env-file-with-random-secrets)).

**Ports.** If port 3001 is taken, `npm run dev` stops with `EADDRINUSE`. Start it on another port instead:
```bash
PORT=3917 npm run dev
```
`PORT` moves the API, and the web app's `/api` proxy follows it ([`vite.config.ts`](frontend/vite.config.ts)). To keep the change, set `PORT` in `backend/.env`. If 5173 is taken, the web app picks the next free port and prints it; open that address instead.

To start fresh, stop the app, delete both `backend/data/penguwave.sqlite` and `backend/.env`, and run `npm run setup` again. Deleting only `.env` gives new passwords that the existing users do not have. Never commit `backend/.env`.

### Check the security yourself
Sign in as the viewer: there is no Users link. Hiding a link is not security, so ask the API directly (use the viewer's password printed by setup):
```bash
TOKEN=$(curl -s -X POST http://localhost:5173/api/auth/login -H 'Content-Type: application/json' -d '{"email":"viewer@penguwave.io","password":"YOUR_VIEWER_PASSWORD"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
curl -i http://localhost:5173/api/users -H "Authorization: Bearer $TOKEN"
curl -i http://localhost:5173/api/events/evt-001 -H "Authorization: Bearer $TOKEN"
```
The first call gets `403 Forbidden`: only admins manage users. The second gets `404 Event not found`, the same as an id that does not exist, because the event belongs to someone else.

### Run the tests
```bash
cd backend && npm run build && npm run lint && npm test && npm run test:e2e
cd ../frontend && npm run lint && npm run build && npm test
```
`npm run test:e2e:postgres` in `backend/` runs the same tests on PostgreSQL (needs Docker).

---

## 2. How login works (authentication)

- **Passwords are stored only as an argon2id hash**, which is slow to guess on purpose ([`password.ts`](backend/src/common/password.ts)). Rules: 15 to 128 characters, no symbol rules (NIST).
- **Every failure gets the same answer:** a wrong email, a wrong password and a disabled user all get `401 Invalid email or password`, in the same time ([`auth.service.ts`](backend/src/auth/services/auth.service.ts)).
- **Sign-in is rate limited** per IP, per IP and email, and per email. There is no permanent lockout. The per-email limit (100 tries an hour) can block a targeted account for up to an hour; this is logged ([`auth-throttler.guard.ts`](backend/src/auth/guards/auth-throttler.guard.ts), [D-63](agent-os/product/decisions.md#d-63-three-rate-limits-on-authentication)).

After sign-in the browser holds two tokens ([D-3](agent-os/product/decisions.md#d-3-access-token--refresh-token)):

| | Access token | Refresh token |
|---|---|---|
| What | A signed JWT: user id, session id, role, permissions | A random value; the server stores only its hash |
| Lives | 15 minutes | 1 hour idle, 8 hours at most |
| Kept in | The app's memory (not `localStorage`) | An `HttpOnly`, `Secure`, `SameSite=Strict` cookie that scripts cannot read |
| Sent | On every API call | Only to `/api/auth/*`; only refresh and logout read it |

- **Refresh rotates.** Each refresh replaces the refresh token. If an old one comes back, someone copied it, so the whole session ends ([`refresh-token.service.ts`](backend/src/sessions/refresh-token.service.ts)).
- **Logout and disabling a user end the session at once:** refresh stops working and admin routes refuse the token. Other routes accept the access token until it expires, at most 15 minutes ([D-150](agent-os/product/decisions.md#d-150-the-access-token-is-checked-without-the-database-except-on-admin-routes)).
- **Requests from other sites are refused** by the `SameSite` cookie and an `Origin` check ([`app.setup.ts`](backend/src/app.setup.ts)).

---

## 3. How access is controlled (authorization)

The server decides on every request. The web app only hides what you cannot use.

| Role | Permissions |
|---|---|
| admin | `events:read:all`, `users:manage` |
| analyst, viewer | `events:read:own` |

The code checks permissions, never role names. The defaults live in code ([`permissions.ts`](backend/src/users/permissions.ts)) and are copied into the `role_permissions` table, which the guards read. The seed runs on every start and adds any default row that is missing, so the defaults in code are the source of truth: a row deleted from the table comes back at the next start. The seed never deletes rows, so removing a permission for good means removing it from both `permissions.ts` and the table ([`seed.service.ts`](backend/src/seed/seed.service.ts)).

Every request passes two guards:
1. **Who are you?** [`auth.guard.ts`](backend/src/auth/guards/auth.guard.ts) checks the access token's signature, algorithm and expiry. Your role and permissions come from the token, so no database read is needed.
2. **May you?** [`permissions.guard.ts`](backend/src/auth/guards/permissions.guard.ts) checks the permission the route needs. A route that does not declare one is refused (deny by default). On admin routes (`users:manage`) it also checks the database: the user is still active, the session is still alive, and the role still has the permission.

Then:
- **You see only your own events.** One function turns your permissions into "all" or "only mine", and it becomes part of the SQL query: the list, the count and the lookup by id ([`event-scope.ts`](backend/src/events/event-scope.ts)). Someone else's event returns `404`, like a missing one.
- **Only admins manage users.** Each route accepts only its own fields; anything else, such as `"role": "admin"` in the wrong place, gets `400`. Responses never include a password or hash ([`user.response.ts`](backend/src/users/user.response.ts)).
- **There is always an admin.** An admin cannot demote, disable or delete themselves, and the last active admin cannot be removed, even by two admins at the same moment ([`users.service.ts`](backend/src/users/users.service.ts)).
- **Input is checked.** Unknown fields get `400`, queries use bound parameters, bodies are at most 10 kB, and each user gets 120 requests a minute on events and users.
- **Security events are logged** as JSON lines (sign-ins, refusals, admin changes), never with passwords, tokens or emails ([`security-log.service.ts`](backend/src/common/security-log.service.ts)).
- **Event text is shown as plain text**, never as HTML, so an event cannot run a script in the browser.

---

## 4. Running it in production (not deployed)

| Area | What to do |
|---|---|
| Database | Set `DB_TYPE=postgres` and the `DB_*` variables; no code change. A database user with no superuser rights. Daily backups. |
| Secrets | `JWT_SECRET` and `DB_PASSWORD` from a secret store, never in the image. Use the `SEED_*` passwords for the first start only, then replace the demo users. |
| HTTPS | A reverse proxy ends TLS, redirects HTTP and sets HSTS. Set `TRUST_PROXY` to the number of proxies (never `true`), and pass the original `Host` header. |
| One domain | Serve the app and `/api` from the same domain, so no CORS is needed and the cookie keeps working. |
| Headers | The API already sends `helmet` headers and `no-store`. The proxy adds the frontend CSP, tested by `npm run preview` in `frontend/` ([`vite.config.ts`](frontend/vite.config.ts)). |
| Instances | Run one instance. Before running more, move the rate limits to Redis and lock admin rows in PostgreSQL. |
| Monitoring | Ship the JSON logs out of the app. Alert on login failures, `auth.refresh_reuse`, bursts of `access.denied`, and admin changes. |
| Updates | CI tests every change on SQLite and PostgreSQL and fails on high or critical vulnerabilities in production dependencies. Dependabot proposes updates weekly. |

---

## 5. Beyond the brief

These go past what the assignment asks. Each one is small and deliberate:

- **Admin routes check the database on every request.** A disabled or demoted admin is stopped at once, not after 15 minutes ([D-150](agent-os/product/decisions.md#d-150-the-access-token-is-checked-without-the-database-except-on-admin-routes)).
- **A per-user rate limit on events and users** (120 requests a minute), so a stolen token cannot copy all the data in seconds ([`user-throttler.guard.ts`](backend/src/common/user-throttler.guard.ts)).
- **PostgreSQL by configuration.** SQLite runs with no install; `DB_TYPE=postgres` switches the database with no code change, and CI runs the API tests on both.
- **The last admin is safe even when two admins act at the same moment**, so the system can never be left without an admin ([`users.service.ts`](backend/src/users/users.service.ts)).

---

## 6. Known limitations

- **Up to 15 minutes to cut off ordinary routes.** After logout, disabling, deleting a user or a role change, events and `/api/auth/me` accept the old access token until it expires. Admin routes and refresh stop at once ([D-150](agent-os/product/decisions.md#d-150-the-access-token-is-checked-without-the-database-except-on-admin-routes)).
- **One instance only:** rate limits and the last-admin lock live in memory.
- **No MFA, password reset or self-service password change.** Admins set a user's first password.
- **Look-alike emails from other alphabets** (such as a Cyrillic `а`) are not merged; only fullwidth look-alikes are.
- **Export downloads at most 100 events.**
- **The dev server runs without a CSP**, because hot reload needs inline code. The production build has it.
- **Old Safari** (before April 2026) drops the login cookie on `http://localhost`. Use Chrome, Firefox or a current Safari.
