# Threat Model

Written before any backend code. Updated once, when we decided that only admin routes check the database on every request. The reasoning behind each defense is in the [decision log](../agent-os/product/decisions.md).

**What an attacker wants:** event data (a map of the company's hosts, accounts and open investigations), admin access (control over who sees everything), and credentials.

| Threat | What an attacker might try | We plan to |
|---|---|---|
| **No real login** | Read events and admin passwords shipped in the app's public JavaScript; close the login window. | Serve data only through the API; login required by default. Never reuse the leaked passwords. |
| **Malicious event content** | Get a script into a logged event; the app renders it as HTML in an admin's browser. | Show event text as plain text; block injected scripts with a browser policy (a Content Security Policy) in the production build; the dev server runs without it. |
| **Stolen session** | Read a token from page scripts; forge a request from another site; keep working after being disabled. | Short-lived token in memory; long-lived token in a cookie scripts can't read and other sites can't send; logout and disabling end the refresh token at once and admin routes at once; other routes stop within 15 minutes, when the access token expires. |
| **Access beyond your role** | Open another analyst's event, call the admin API, or send `"role": "admin"`. | Every route states its permission, checked on every request (from the token, and from the database on admin routes); ownership filtered in the database query, the same for lists, counts and lookups; another user's event looks missing; unexpected fields rejected. |
| **Password guessing** | Try common passwords; learn which emails exist. | Rate limits, one identical error, slow hashing, 15+ characters. |
| **Leaked secrets** | Find passwords in logs, the console, or git. | No secrets in code or logs. |
| **Admin mistakes or abuse** | Remove the last admin, alone or with two admins acting at once; change roles without a trace. | Safety rules that hold under concurrent requests; log every admin action with who changed what. |
| **Injection and overload** | SQL through search; huge requests. | Parameterized queries; search wildcards escaped; strict query parameters; size and page limits; per-user rate limit on events. |

Export covers only events the user may see. Vulnerable dependencies are updated; production hardening is in the README.

**Out of scope:** multi-factor login and single sign-on, password reset, verifying where event data comes from, and network-level protections (the README's production section covers HTTPS and the proxy).
