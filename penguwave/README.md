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

## Architecture

```mermaid
flowchart LR
  B["Browser: React app<br/>access token in memory,<br/>refresh token in a cookie"]
  P["Vite dev proxy (dev)<br/>or reverse proxy with TLS (production)"]
  subgraph API["Backend API: NestJS, under /api"]
    G["Guards: token check, then permission check,<br/>then rate limits"]
    A["auth: login, refresh, logout, me"]
    U["users: admin user management"]
    E["events: list and read, scoped to the caller"]
    S["seed: runs at startup"]
  end
  D[("Database<br/>SQLite in dev, PostgreSQL in production")]
  J["backend/data/mock_events.json"]
  B -->|"/api calls with Authorization: Bearer token"| P --> G
  G --> A & U & E
  A & U & E --> D
  J -->|"copied once at startup"| S --> D
```

- **Browser.** The React app. It keeps the access token in memory and sends it as `Authorization: Bearer`; the refresh token is an `HttpOnly` cookie sent only to `/api/auth`.
- **Proxy.** In development, Vite serves the app and forwards `/api` to the backend, so both share one origin. In production, a reverse proxy does the same and adds TLS (section 4).
- **Guards.** Run on every request before any route code: [`auth.guard.ts`](backend/src/auth/guards/auth.guard.ts) checks the token, [`permissions.guard.ts`](backend/src/auth/guards/permissions.guard.ts) checks the route's permission, and the rate limiters count requests ([`auth-throttler.guard.ts`](backend/src/auth/guards/auth-throttler.guard.ts) on login and refresh, [`user-throttler.guard.ts`](backend/src/common/user-throttler.guard.ts) on events and users).
- **auth** ([`auth/`](backend/src/auth)). Signs users in, issues and rotates tokens, and ends sessions. Sessions are stored as hashed refresh tokens ([`sessions/`](backend/src/sessions)).
- **users** ([`users/`](backend/src/users)). Lists, creates, changes and deletes users; admins only.
- **events** ([`events/`](backend/src/events)). Lists and reads security events, only the ones the caller may see.
- **seed** ([`seed/`](backend/src/seed)). At startup, adds the default role permissions and the 50 mock events to the database when they are missing, and the four demo users on the first start only.
- **Database.** SQLite, one file, by default. `DB_TYPE=postgres` switches to PostgreSQL with no code change ([`database.module.ts`](backend/src/database/database.module.ts)).

**One protected call, `GET /api/events/evt-001`:**
1. **Token check:** the token's signature, algorithm and expiry are valid, or `401`.
2. **Permission check:** the route needs `events:read:own` or `events:read:all`, or `403`.
3. **Rate limit:** at most 120 requests a minute for this user, or `429`.
4. **Ownership filter:** the SQL query only matches events the caller may see; someone else's event is not found, so `404`.
5. **Response:** the event as JSON.

More detail, including every module and guard, is in the [architecture document](docs/architecture.md).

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
Sign in as the viewer: there is no Users link. Hiding a link is not security, so ask the API directly (use the viewer's password printed by setup; if the web app started on another port, use that port instead of 5173):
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
- **Events come from the database.** At startup the seed copies the 50 events from [`backend/data/mock_events.json`](backend/data/mock_events.json) into the database, and the API reads them from there, not from the file. This lets the access rule, filters and paging run inside one SQL query. The seed only adds events whose id is new; it never changes an existing one.
- **You see only your own events.** One function turns your permissions into "all" or "only mine", and it becomes part of the SQL query: the list, the count and the lookup by id ([`event-scope.ts`](backend/src/events/event-scope.ts)). Someone else's event returns `404`, like a missing one.
- **Only admins manage users.** Each route accepts only its own fields; anything else, such as `"role": "admin"` in the wrong place, gets `400`. Responses never include a password or hash ([`user.response.ts`](backend/src/users/user.response.ts)).
- **There is always an admin.** An admin cannot demote, disable or delete themselves, and the last active admin cannot be removed, even by two admins at the same moment ([`users.service.ts`](backend/src/users/users.service.ts)).
- **Input is checked.** Unknown fields get `400`, queries use bound parameters, and bodies are at most 10 kB.
- **Each user gets 120 requests a minute** on events and users, so a stolen token cannot copy all the data in seconds ([`user-throttler.guard.ts`](backend/src/common/user-throttler.guard.ts)).
- **Security events are logged** as JSON lines (sign-ins, refusals, admin changes), never with passwords, tokens or emails ([`security-log.service.ts`](backend/src/common/security-log.service.ts)).
- **Event text is shown as plain text**, never as HTML, so an event cannot run a script in the browser.

---

## 4. Running it in production (not deployed)

| Area | What to do |
|---|---|
| Database | Use PostgreSQL: set `DB_TYPE=postgres` and the `DB_*` variables, with no code change (CI runs the API tests on SQLite and PostgreSQL). Set `DB_SSL=true` so the connection uses TLS and checks the server's certificate ([`database.module.ts`](backend/src/database/database.module.ts)). A database user with no superuser rights. Daily backups. |
| Secrets | `JWT_SECRET` and `DB_PASSWORD` from a secret store, never in the image. Use the `SEED_*` passwords for the first start only, then replace the demo users. |
| HTTPS | A reverse proxy ends TLS, redirects HTTP and sets HSTS, and passes the original `Host` header. |
| Client IP | Set `TRUST_PROXY` to the number of proxies in front of the app, for example `1`. The app then takes the client's address from `X-Forwarded-For`, counting back that many hops, so a client cannot fake it to dodge the per-IP login limits. Do not use `loopback` in production: `npm run setup` sets it for local development, where the Vite proxy is the only hop. |
| One domain | Serve the app and `/api` from the same domain, so no CORS is needed and the cookie keeps working. |
| Headers | The API already sends `helmet` headers and `no-store`. The proxy adds the frontend CSP, tested by `npm run preview` in `frontend/` ([`vite.config.ts`](frontend/vite.config.ts)). |
| Instances | Run one instance. Before running more, move the rate limits to Redis and lock admin rows in PostgreSQL. |
| Monitoring | Ship the JSON logs out of the app. Alert on login failures, `auth.refresh_reuse`, bursts of `access.denied`, and admin changes. |
| Updates | CI tests every change on SQLite and PostgreSQL and fails on high or critical vulnerabilities in production dependencies. Dependabot proposes updates weekly. |

---

## 5. Known limitations

These are deliberate trade-offs, not oversights.

- **An access token works for up to 15 minutes after logout, disabling, deleting or a role change.** Events and `/api/auth/me` check only the token's signature and expiry, not the database. So a demoted admin can still read every event, and a stolen token still works after its owner logs out, until the token expires. Admin routes and refresh check the database and stop at once. We chose this to keep a database read off every request; a shorter token or a check on every route would close the window ([D-150](agent-os/product/decisions.md#d-150-the-access-token-is-checked-without-the-database-except-on-admin-routes)).
- **Anyone can block one account's sign-in for up to an hour.** After 100 sign-in attempts for one email in an hour, counted across all IPs, that email gets `429` until the hour ends, even with the right password. This limit stops slow password guessing spread across many IPs; the cost is that it can be used to lock out a known user. Each block is logged ([`auth-throttler.guard.ts`](backend/src/auth/guards/auth-throttler.guard.ts)).
- **One instance only:** rate limits and the last-admin lock live in memory.
- **No MFA, password reset or self-service password change.** Admins set a user's first password.
- **Look-alike emails from other alphabets** (such as a Cyrillic `а`) are not merged; only fullwidth look-alikes are.
- **Export downloads at most 100 events.**
- **The dev server runs without a CSP**, because hot reload needs inline code. The production build has it.
- **Old Safari** (before April 2026) drops the login cookie on `http://localhost`. Use Chrome, Firefox or a current Safari.
