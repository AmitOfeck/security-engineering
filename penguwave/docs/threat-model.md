# Threat Model

Written before any backend code; updated for D-150 (the access token is checked without the database). Each defense links to its reasoning (D-n) in [`agent-os/product/decisions.md`](../agent-os/product/decisions.md).

**What an attacker wants:** event data (a map of the company's hosts, accounts and open investigations), admin access (control over who sees everything), and credentials.

| Threat | What an attacker might try | We plan to |
|---|---|---|
| **No real login** | Read events and admin passwords shipped in the app's public JavaScript; close the login window. | Serve data only through the API; login required by default (D-6). Never reuse the leaked passwords (D-9). |
| **Malicious event content** | Get a script into a logged event; the app renders it as HTML in an admin's browser. | Show event text as plain text (D-18); block injected scripts with a browser policy. |
| **Stolen session** | Read a token from page scripts; forge a request from another site; keep working after being disabled. | Short-lived token in memory; long-lived token in a cookie scripts can't read and other sites can't send; logout and disabling end the refresh token at once and admin routes at once; other routes stop within 15 minutes, when the access token expires (D-3, D-10, D-93, D-150). |
| **Access beyond your role** | Open another analyst's event, call the admin API, or send `"role": "admin"`. | Every route states its permission, checked on every request (from the token, and from the database on admin routes); ownership filtered in the database query, the same for lists, counts and lookups; another user's event looks missing; unexpected fields rejected (D-1, D-5, D-6, D-77, D-84, D-150). |
| **Password guessing** | Try common passwords; learn which emails exist. | Rate limits, one identical error, slow hashing, 15+ characters (D-14, D-15, D-17, D-60, D-63). |
| **Leaked secrets** | Find passwords in logs, the console, or git. | No secrets in code or logs (D-9, D-21). |
| **Admin mistakes or abuse** | Remove the last admin, alone or with two admins acting at once; change roles without a trace. | Safety rules that hold under concurrent requests (D-15, D-94, D-95); log every admin action with who changed what (D-21, D-97). |
| **Injection and overload** | SQL through search; huge requests. | Parameterized queries; search wildcards escaped; strict query parameters; size and page limits; per-user rate limit on events (D-1, D-11, D-78, D-80, D-85, D-86). |

Export covers only events the user may see. Vulnerable dependencies are updated; production hardening is in the README.

**Out of scope:** multi-factor login and single sign-on, password reset, verifying where event data comes from, and network-level protections (listed in the README as next steps).
