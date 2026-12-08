# PenguWave

PenguWave is a portal for a company's security analysts. They sign in, review security events, and admins manage who has access.

We received the frontend only, with no backend and several security flaws. This folder adds a secure backend and fixes the frontend.

- `backend/` — the API: NestJS 12, TypeScript, SQLite.
- `frontend/` — the web app: React 19, Vite.
- `shared/` — TypeScript types used by both.

To understand the security thinking, read these:
- [Threat model](docs/threat-model.md): what an attacker wants and how we stop them (half a page).
- [Decision log](agent-os/product/decisions.md): every choice, with the reason and the trade-off. Start with the "Key decisions" table at the top.

This README says what the code does, not what we hope it does. Each security claim links to the code or the test that proves it.

---

## 1. Run it

### What you need
- **Node.js 26.** Check with `node -v`. With an older version, installing stops with an `EBADENGINE` error. This is on purpose: older versions fail later with confusing errors such as `ERR_REQUIRE_ESM`. With [nvm](https://github.com/nvm-sh/nvm), run `nvm install 26`, then `nvm use`.
- **npm 11.** It comes with Node.js 26.
- **Free ports 3001 and 5173.** The API uses 3001, and the web app uses 5173.
- **No database server and no Docker.** The data lives in one SQLite file, which is created on first start.

### Steps
1. Go to this folder:
   ```bash
   cd penguwave
   ```
2. Install everything (the backend, the frontend, and the small tool that starts both):
   ```bash
   npm run setup
   ```
3. Create your settings file from the template:
   ```bash
   cp backend/.env.example backend/.env
   ```
4. Open `backend/.env` and fill in these values:
   - `JWT_SECRET`: the key that signs login tokens. Create a random one:
     ```bash
     openssl rand -base64 32
     ```
     Paste the output after `JWT_SECRET=`. The backend refuses to start without it, or if it is shorter than 32 bytes.
   - `SEED_ADMIN_PASSWORD`, `SEED_ANALYST_PASSWORD`, `SEED_VIEWER_PASSWORD`, `SEED_DISABLED_PASSWORD`: passwords for the four demo users. Choose your own, each 15 to 128 characters. They are used only on the first start, when the users are created.
   - `TRUST_PROXY=loopback`: remove the `#` in front of this line. In development the web app forwards API calls to the backend, and this tells the backend to read the browser's real address from that forwarding. Rate limits and logs need the real address.
5. Start both apps:
   ```bash
   npm run dev
   ```
   Lines from the API start with `[api]`, and lines from the web app start with `[web]`. Press Ctrl-C to stop both.
6. Open http://localhost:5173 and sign in.

`backend/.env` holds secrets. Git ignores it. Never commit it.

### Demo users
They are created on the first start, with the passwords you chose in step 4.

| Email | Role | What they can do |
|---|---|---|
| `admin@penguwave.io` | admin | See all 50 events; manage users |
| `analyst@penguwave.io` | analyst | See only their own 17 events |
| `viewer@penguwave.io` | viewer | See only their own 12 events |
| `disabled@penguwave.io` | analyst, disabled | Cannot sign in |

To start over with fresh data, stop the apps, delete `backend/data/penguwave.sqlite`, and start again.

### Check that it works
Each check below is also an automated test.

1. **Sign in as the admin.** You see 50 events and a "Users" link.
2. **Sign in as the viewer.** You see 12 events and no "Users" link.
3. **The page hides what you may not use.** Still signed in as the viewer, open http://localhost:5173/users. You see "You do not have access to this page." The app decided this from the permissions the server gave it.
4. **The server refuses it too.** Hiding a page is not security, so check the API directly. In a terminal, get a token for the viewer (replace `YOUR_VIEWER_PASSWORD` with the password from your `.env`):
   ```bash
   TOKEN=$(curl -s -X POST http://localhost:5173/api/auth/login -H 'Content-Type: application/json' -d '{"email":"viewer@penguwave.io","password":"YOUR_VIEWER_PASSWORD"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
   ```
   Then call the admin-only users API:
   ```bash
   curl -i http://localhost:5173/api/users -H "Authorization: Bearer $TOKEN"
   ```
   You get `HTTP/1.1 403 Forbidden` and `{"error":"Forbidden"}`.
5. **Other people's events stay hidden.** Ask for one of the analyst's events with the same token:
   ```bash
   curl -i http://localhost:5173/api/events/evt-001 -H "Authorization: Bearer $TOKEN"
   ```
   You get `404` and `{"error":"Event not found"}`, exactly what a made-up id such as `evt-nope` gets. The viewer cannot even learn that the event exists. In the app, http://localhost:5173/events/evt-001 shows "Event not found".
6. **A disabled user cannot sign in.** Sign in as `disabled@penguwave.io` with its password. You see "Invalid email or password", the same message as for a wrong password.

The command in step 4 leaves the viewer's password in your shell history. That is fine for a demo password, but never type a real password into a command like this.

### Run the tests
```bash
cd backend && npm run build && npm run lint && npm test && npm run test:e2e
cd ../frontend && npm run lint && npm run build && npm test
```
Optional: `npm run test:e2e:postgres` in `backend/` runs the same tests against PostgreSQL in a temporary Docker container ([D-45](agent-os/product/decisions.md#d-45-the-postgres-portability-check-runs-in-a-throwaway-docker-container)). This one needs Docker.

---

## 2. How login works (authentication)

*Authentication* answers the question "who are you?".

### Signing in
- You sign in with an email and a password.
- **Passwords are never stored.** We store an *argon2id hash*: a one-way scramble that is slow and memory-hungry on purpose, so guessing billions of passwords from a stolen database is impractical. Code: [`common/password.ts`](backend/src/common/password.ts).
- **One error for every failure.** A wrong email, a wrong password and a disabled account all get the same `401 Invalid email or password`. An unknown email still runs a hash check against a dummy hash, so the response time does not reveal whether the email exists. Code: [`auth.service.ts`](backend/src/auth/services/auth.service.ts). Test: `AC-9: an unknown email takes about as long as a wrong password` in [`auth.e2e-spec.ts`](backend/test/auth.e2e-spec.ts).
- **Emails are compared in one normal form.** Spaces are trimmed, letters are lowercased, and look-alike "fullwidth" letters are turned into plain ones (Unicode NFKC). So `ａnalyst@` cannot become a second account next to `analyst@`. Code: [`common/email.ts`](backend/src/common/email.ts). Tests: `AC-2 (spec 6)` and `AC-3 (spec 6)` in [`users.e2e-spec.ts`](backend/test/users.e2e-spec.ts).
- **Password rules:** 15 to 128 characters, with no rules about symbols or digits. Length matters more than composition (NIST SP 800-63B). One emoji counts as one character. ([D-17](agent-os/product/decisions.md#d-17-password-policy--length-over-composition), [D-60](agent-os/product/decisions.md#d-60-minimum-password-length-is-15-characters))

### Staying signed in: two tokens
After a successful sign-in the server gives the browser two things:

| | Access token | Refresh token |
|---|---|---|
| What it is | A signed *JWT* (a small signed message with the user id and session id) | A long random value |
| Lifetime | 15 minutes | The session lasts until 1 hour without use, or 8 hours after sign-in, whichever comes first |
| Where it lives | In the web app's memory only, never in `localStorage` | In a cookie that page scripts cannot read |
| Sent with | Every API call, as `Authorization: Bearer …` | Only calls to `/api/auth` (refresh and logout) |

Why two? If a script injected into the page (*XSS*) ever ran, it could not read the refresh cookie, and an access token is useless after 15 minutes. Code: [`auth.constants.ts`](backend/src/auth/auth.constants.ts), [`sessions.constants.ts`](backend/src/sessions/sessions.constants.ts). Decisions: [D-3](agent-os/product/decisions.md#d-3-access-token--refresh-token), [D-61](agent-os/product/decisions.md#d-61-sessions-end-after-1-hour-idle-or-8-hours-in-total).

**The refresh cookie** is named `__Secure-refresh_token` and has these flags:
- `HttpOnly`: scripts cannot read it.
- `Secure`: sent only over HTTPS. Browsers treat `http://localhost` as secure, so development works.
- `SameSite=Strict`: other websites cannot make the browser send it.
- `Path=/api/auth`: sent only to refresh and logout.

There is no setting to turn these off. Test: `AC-7: sets the refresh cookie with every required attribute` in [`auth.e2e-spec.ts`](backend/test/auth.e2e-spec.ts). Decision: [D-66](agent-os/product/decisions.md#d-66-the-refresh-token-lives-only-in-a-hardened-cookie).

**The access token is checked strictly.** The server accepts only its own algorithm, type, issuer and audience. Tokens with `alg: none`, another algorithm, or a changed payload are refused. Tests: `AC-33`, `AC-34` and `AC-35` in [`guard.e2e-spec.ts`](backend/test/guard.e2e-spec.ts). Decision: [D-68](agent-os/product/decisions.md#d-68-access-tokens-carry-an-explicit-type-issuer-and-audience).

### Refresh, theft detection and logout
- **Rotation.** Each refresh gives a new refresh token and retires the old one. The server stores only a hash of each refresh token.
- **Reuse detection.** If a retired refresh token is used again, someone probably copied it. The server then ends the whole session, for the thief and the real user alike. Test: `AC-23: a reused cookie ends the session and is logged` in [`auth.e2e-spec.ts`](backend/test/auth.e2e-spec.ts).
- **The session is checked on every request.** The access token carries its session id, and the server checks that the session is still alive on each call. So logout, theft detection and disabling a user stop access at once, not 15 minutes later. Tests: `AC-24` and `AC-28` in [`guard.e2e-spec.ts`](backend/test/guard.e2e-spec.ts). Decision: [D-64](agent-os/product/decisions.md#d-64-the-access-token-is-tied-to-its-session).
- **Logout** ends the session on the server and clears the cookie. It is never rate limited, so it always works ([D-114](agent-os/product/decisions.md#d-114-logout-is-not-rate-limited)).
- **Disabling a user** ends all their sessions immediately ([D-93](agent-os/product/decisions.md#d-93-disabling-a-user-ends-all-their-sessions-a-role-change-does-not)).

### Slowing down password guessing
Three limits apply to sign-in ([D-63](agent-os/product/decisions.md#d-63-three-rate-limits-on-authentication)):
- 20 requests a minute per IP address, on login and refresh;
- 5 login attempts per 15 minutes per IP address and email;
- 100 login attempts per hour per email, from all addresses (the NIST ceiling).

A blocked request gets `429 Too many requests` with a `Retry-After` header. Accounts are never locked permanently, because that would let anyone lock out any user on purpose. Code: [`auth-throttler.guard.ts`](backend/src/auth/guards/auth-throttler.guard.ts). Tests: [`rate-limit.e2e-spec.ts`](backend/test/rate-limit.e2e-spec.ts).

### Cross-site requests (CSRF)
*CSRF* is when another website makes your browser send a request to our API. Two defenses stop it:
- The cookie is `SameSite=Strict`.
- The server refuses state-changing requests whose `Origin` is not our own site, including a cross-site login.

Code: `enableCsrfProtection()` in [`app.setup.ts`](backend/src/app.setup.ts). Tests: [`csrf.e2e-spec.ts`](backend/test/csrf.e2e-spec.ts). Decision: [D-67](agent-os/product/decisions.md#d-67-origin-check-on-state-changing-requests-in-addition-to-samesite).

---

## 3. How access is controlled (authorization)

*Authorization* answers the question "what may you do?". The rule is simple: **the server decides every time; the web app only reflects it.**

### Roles and permissions
Roles map to *permissions*, and that mapping is data in the `role_permissions` table, not code ([D-6](agent-os/product/decisions.md#d-6-permissions-are-data-enforcement-lives-in-one-place)):

| Role | Permissions |
|---|---|
| admin | `events:read:all`, `users:manage` |
| analyst | `events:read:own` |
| viewer | `events:read:own` (the same as analyst for now, [D-8](agent-os/product/decisions.md#d-8-analyst-and-viewer-have-the-same-permissions-for-now)) |

The code checks permissions, never role names. Source: [`permissions.ts`](backend/src/users/permissions.ts).

### Two checks run on every request
1. **Who are you?** [`auth.guard.ts`](backend/src/auth/guards/auth.guard.ts) checks the token and the session, then loads the user, their status and their permissions **from the database on every request**. A role change or a disabled account applies on the next request, with no new login. Test: `AC-13: a permission added in the database shows on the next request with the same token` in [`authorization.e2e-spec.ts`](backend/test/authorization.e2e-spec.ts).
2. **May you do this?** [`permissions.guard.ts`](backend/src/auth/guards/permissions.guard.ts) reads what the route requires: public, any signed-in user, or a named permission. A route that does not say what it needs is refused, even for the admin. This is called *deny by default*: forgetting a check closes a route instead of opening it. Tests: `AC-6: a route with no marker is refused, even for the admin, and logged` and `every route and what it requires` (a list that fails when a new route appears) in [`authorization.e2e-spec.ts`](backend/test/authorization.e2e-spec.ts). Decision: [D-77](agent-os/product/decisions.md#d-77-every-non-public-route-declares-what-it-needs).

### You see only your own events
- **One function decides what you may see.** [`event-scope.ts`](backend/src/events/event-scope.ts) turns your permissions into "all events", "only my events" or "nothing".
- **The filter is part of the database query itself.** Every events query starts from that scope: the list, the count, the lookup by id, and the tags. So search, filters, paging and the total can never include someone else's events. Tests: `AC-9`, `AC-17`, `AC-18` and `AC-19` in [`events.e2e-spec.ts`](backend/test/events.e2e-spec.ts). Decision: [D-84](agent-os/product/decisions.md#d-84-the-scope-function-returns-all-own-or-none).
- **Someone else's event looks missing.** It gets `404 Event not found`, exactly like an id that does not exist, so you cannot even learn which ids exist. Test: `AC-10: the … asking for an event of … gets exactly what a missing id gets` in [`events.e2e-spec.ts`](backend/test/events.e2e-spec.ts). Decision: [D-5](agent-os/product/decisions.md#d-5-event-visibility--non-admins-see-only-their-own-events).
- **No owner id in responses.** Event responses do not include the owner id ([D-13](agent-os/product/decisions.md#d-13-event-responses-do-not-include-the-owner-id)).

### Only admins manage users
- All four `/api/users` routes need `users:manage`. Anyone else gets `403` before the server even looks at the request body or the user id, so they learn nothing about users.
- **Strict input.** Each route accepts only its own fields. Create takes `email`, `password` and `role`; change takes `role` and `status`. Anything else gets `400` and nothing is written, including `id`, `passwordHash` or `"role": "admin"` slipped into the wrong place.
- **Passwords and hashes never appear in a response.** Each response is built field by field as `{ id, email, role, status }`. Code: [`user.response.ts`](backend/src/users/user.response.ts).
- **Safety rules** ([D-15](agent-os/product/decisions.md#d-15-safety-rules-for-login-and-user-management), [D-95](agent-os/product/decisions.md#d-95-the-last-admin-rule-is-one-conditional-statement-under-an-in-process-lock)):
  - An admin cannot change their own role or status, or delete themselves.
  - No change may leave the system without an active admin. This holds even when two admins try to remove each other at the same moment. Test: `two admins removing each other at once` in [`users.e2e-spec.ts`](backend/test/users.e2e-spec.ts), run on SQLite and PostgreSQL.

### Input and abuse limits
- **Unexpected fields are refused.** Unknown fields in a body or query get `400`, never silently ignored ([`strict-validation.pipe.ts`](backend/src/common/strict-validation.pipe.ts)).
- **No SQL injection.** All database queries use bound parameters. Search escapes the wildcards `%` and `_` ([D-85](agent-os/product/decisions.md#d-85-search-escapes-wildcards-and-is-case-insensitive-for-ascii)).
- **Size and rate limits.** JSON bodies are at most 10 kB, and lists return at most 100 events. Each user gets 120 events and users requests a minute ([D-78](agent-os/product/decisions.md#d-78-the-plain-array-of-events-is-capped-at-100), [D-80](agent-os/product/decisions.md#d-80-a-per-user-rate-limit-on-the-events-routes)).

### Security log
- **What is logged.** Sign-ins, refused requests, rate-limit hits and every admin change are written as one JSON line each, with who did it, to whom, from which address, and whether it was allowed.
- **What is never logged:** passwords, hashes, tokens or emails. Tests check this after every authentication test.
- Code: [`security-log.service.ts`](backend/src/common/security-log.service.ts). Decisions: [D-21](agent-os/product/decisions.md#d-21-security-events-are-logged-as-structured-json), [D-97](agent-os/product/decisions.md#d-97-admin-actions-are-logged-with-the-changed-fields-without-email-or-secrets).

### What the web app does
- **It shows or hides links using the permissions the server returns** from `GET /api/auth/me`. This is only for convenience: hiding a link protects nothing, and the server checks every call anyway ([D-104](agent-os/product/decisions.md#d-104-get-apiauthme-returns-the-callers-permissions)).
- **Event text is shown as plain text, never as HTML**, so a malicious event cannot run a script in an analyst's browser ([D-18](agent-os/product/decisions.md#d-18-event-descriptions-are-rendered-as-plain-text)).
- **After sign-in it returns only to a page inside this app**, never to another website ([D-105](agent-os/product/decisions.md#d-105-login-is-a-page-the-return-target-is-an-internal-path-from-router-state)).

---

## 4. Running it in production (not deployed)

We did not deploy PenguWave. This section is the checklist we would follow. Each item says what to set, and what goes wrong if you don't.

### 1. Use PostgreSQL, not SQLite
SQLite allows one writer at a time and lives in a file on one machine.
- **What to set:** `DB_TYPE=postgres` and `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`. No code changes ([D-1](agent-os/product/decisions.md#d-1-backend-stack--nestjs-typescript-typeorm-sqlite)). The full test suite already runs on PostgreSQL (`npm run test:e2e:postgres`).
- **The database user** should own only this database, with no superuser rights.
- **Backups:** turn on automatic daily backups with point-in-time recovery, and test a restore.

### 2. Keep secrets out of the code and the image
- **What to set:** `JWT_SECRET` and `DB_PASSWORD` come from a secret store (for example AWS Secrets Manager or Vault) as environment variables. Never put them in a file in the image.
- **Rotating `JWT_SECRET` after a leak** makes every current access token invalid at once. Browsers then quietly get new ones with their refresh cookie. To also sign everyone out, delete all rows of the `refresh_tokens` table.
- **Seed passwords:** on a fresh production database, set the `SEED_*` passwords for the first start only, sign in as the admin, create the real admins, then delete or disable the demo users and remove the variables.

### 3. Put HTTPS and one reverse proxy in front
A *reverse proxy* (for example nginx, or a cloud load balancer) receives the internet traffic and passes it to the app.
- **TLS (HTTPS) ends at the proxy**, with HTTP redirected to HTTPS and HSTS on. The refresh cookie is always `Secure`, so the app does not work over plain HTTP. This is on purpose.
- **What to set:** `TRUST_PROXY=1`, the number of proxies in front of the app. The app then trusts exactly one `X-Forwarded-For` hop to learn the client's real address.
  - Never trust every proxy (`true` is refused at startup): a client could then choose its own address and escape the rate limits ([D-69](agent-os/product/decisions.md#d-69-proxy-trust-comes-from-configuration-and-is-never-trust-everything)).
  - If `TRUST_PROXY` is left unset behind a proxy, all users share the proxy's address and one rate limit.
- **The proxy must pass the original `Host` header** to the app. The CSRF check compares the request's `Origin` with it.
- **Serve the frontend from the same domain**, for example `https://portal.example.com/` for the app and `https://portal.example.com/api/` for the API. No CORS is needed, and the `SameSite=Strict` cookie keeps working.

### 4. Security headers
- **The API** already sends its own headers through `helmet`: `nosniff`, a restrictive CSP, and frame protection. It also sends `Cache-Control: no-store` on every response ([`app.setup.ts`](backend/src/app.setup.ts)).
- **The frontend's static files** need these headers from the proxy:
  ```
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Strict-Transport-Security: max-age=63072000; includeSubDomains
  ```
- **What the CSP does.** A *Content Security Policy* tells the browser to run only scripts and styles from our own site. Even if an attacker got HTML into a page, the browser would refuse to run it.
- **It is tested.** `npm run preview` in `frontend/` serves the production build with exactly this policy ([`vite.config.ts`](frontend/vite.config.ts), [D-145](agent-os/product/decisions.md#d-145-the-frontend-csp-is-documented-and-enforced-by-vite-preview)). We checked that the app works under it and that an injected inline script is blocked.

### 5. Run one instance, or add shared state first
Two things live inside the app's memory:
- the rate-limit counters;
- the lock behind the last-admin rule.

With **one instance** both are correct. Before running **several instances**:
- move the rate-limit counters to a shared store such as Redis ([D-63](agent-os/product/decisions.md#d-63-three-rate-limits-on-authentication));
- make the last-admin change lock the admin rows in PostgreSQL (`SELECT … FOR UPDATE`) ([D-95](agent-os/product/decisions.md#d-95-the-last-admin-rule-is-one-conditional-statement-under-an-in-process-lock)).

Otherwise limits are counted per instance, and two admins on two instances could remove the last admin.

### 6. Logs and monitoring
- **Collect the logs.** The app writes JSON lines to standard output. Ship them to a central log system and keep them out of reach of the app itself.
- **Alert on these events:**
  - many `auth.login` failures or `auth.rate_limited` events (password guessing);
  - `auth.refresh_reuse` (a stolen refresh token);
  - `access.denied` and `events.not_found` bursts from one user (probing);
  - any `user.update` or `user.delete` (admin changes).

### 7. Keep dependencies current
- **CI checks:** builds, lints and tests every change on SQLite and PostgreSQL, and **fails on any high or critical vulnerability in production dependencies**, for both apps ([D-51](agent-os/product/decisions.md#d-51-backend-ci-on-github-actions-with-a-hardened-workflow-and-dependabot), [D-143](agent-os/product/decisions.md#d-143-dependency-updates-inside-the-current-ranges-an-install-script-allowlist-and-a-blocking-frontend-audit)).
- **Dependabot** proposes updates weekly, at least 7 days after each release.
- **Install scripts:** packages may run them only from an approved, version-pinned list (`allowScripts` in each `package.json`).

### 8. Migrations
- Database migrations run automatically when the app starts ([D-31](agent-os/product/decisions.md#d-31-migrations-and-seed-run-on-every-start)).
- In production, run the new version once against a copy of the database before switching traffic.

---

## 5. Known limitations

These are deliberate, or left for later. Each one is explained in the linked decision.

- **No multi-factor login, password reset, self-service password change or breached-password check.** Passwords are the only factor (out of scope for the assignment).
- **Admins set a user's first password and know it**, with no forced change on first login ([D-96](agent-os/product/decisions.md#d-96-admin-set-passwords-follow-the-same-length-rule-with-no-blocklist-and-no-forced-change)).
- **Look-alike emails from other alphabets** (for example a Cyrillic `а`) are not merged. Only "fullwidth" and similar look-alikes are ([D-139](agent-os/product/decisions.md#d-139-emails-are-compared-in-nfkc-form-through-one-function)).
- **Rate limits and the last-admin lock are in memory:** one instance only (see section 4.5). Counters reset on restart.
- **Admins can end a user's sessions only by disabling them.** There is no separate "sign out everywhere" action.
- **Requests without a token are not rate limited.** Each one costs one signature check and no database read.
- **Search ignores case only for English letters (A to Z)** ([D-85](agent-os/product/decisions.md#d-85-search-escapes-wildcards-and-is-case-insensitive-for-ascii)).
- **Export downloads at most 100 events**, and the page says so ([D-110](agent-os/product/decisions.md#d-110-export-downloads-every-filtered-event-up-to-100)).
- **Safari versions from before April 2026** do not treat `http://localhost` as secure, so they drop the login cookie in development. Use Chrome, Firefox, or a current Safari.
- **The frontend's development server runs without a CSP**, because hot reload needs inline code. The production build and `npm run preview` have it.

---

## 6. Where to read more
| Topic | File |
|---|---|
| Threats and defenses, in half a page | [`docs/threat-model.md`](docs/threat-model.md) |
| Every decision and its trade-off | [`agent-os/product/decisions.md`](agent-os/product/decisions.md) |
| API routes, bodies and errors | [`agent-os/product/api-spec.md`](agent-os/product/api-spec.md) |
| Requirements and where they came from | [`agent-os/product/requirements.md`](agent-os/product/requirements.md) |
| How the work was split into specs | [`agent-os/product/roadmap.md`](agent-os/product/roadmap.md) and [`agent-os/specs/`](agent-os/specs/) |
| Coding rules we followed | [`agent-os/standards/`](agent-os/standards/) |
