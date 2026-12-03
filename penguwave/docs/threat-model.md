# Threat Model

Written before any backend code. It describes what we plan to protect against; the decisions behind each mitigation (D-n) are in [`agent-os/product/decisions.md`](../agent-os/product/decisions.md).

## What an attacker wants
- **Event data.** It is a map of the company: internal hosts and IPs, cloud accounts, compromised accounts, open investigations.
- **Admin access.** Whoever can create or promote users controls who sees everything.
- **Credentials.** Passwords, session tokens, and the token-signing secret.

## Who attacks, and how
| Threat | Example | We plan to |
|---|---|---|
| **Data exposed without login** | The provided app bundles all events and admin passwords into public JavaScript; the login modal can be closed. | Serve data only from the API; every endpoint requires authentication unless marked public (D-6). Treat the leaked sample passwords as public forever (D-9). |
| **Malicious event content (stored XSS)** | Events quote attacker input (a User-Agent, a command). The app renders descriptions as HTML, so an attacker who gets logged can run script in an admin's browser. | Render all event text as text (D-18); add a Content Security Policy. |
| **Session theft** | A script reads the token from `localStorage`; a fired employee keeps a valid token. | Access token in memory for 15 minutes; refresh token in an `httpOnly` cookie, rotated, with reuse detection; the user is reloaded on each request, so disabling takes effect at once (D-3). |
| **Broken access control** | An analyst requests another user's event by id, calls the user-management API, or adds `"role": "admin"` to a request. | Permission checks on the server; ownership enforced inside the database query; 404 for other users' events; unknown fields rejected (D-1, D-5, D-6). |
| **Password attacks** | Credential stuffing, brute force, and probing which emails exist. | Rate limits; the same error and timing for every failure; argon2id; passwords of 12+ characters (D-14, D-15, D-17). |
| **Secret leakage** | Passwords written to the console or logs, secrets committed to git. | No secrets in code or logs; seed passwords from an untracked `.env` (D-9, D-21). |
| **Admin abuse or mistakes** | An admin deletes the last admin; nobody can tell who changed a role. | Safety rules on user management (D-15); structured logs of every admin action (D-21). |
| **Injection and resource abuse** | SQL in a search box; huge requests; unbounded queries. | Parameterized queries; size limits on input, search and pages (D-1, D-11). |

Dependencies with known vulnerabilities are updated, and production hardening (HTTPS, security headers, no dev server, one origin) is described in the README.

## Out of scope for this assignment
Multi-factor authentication and single sign-on, password reset, integrity of the event ingestion pipeline, tamper-evident audit storage, and network-level protections such as a WAF. The README lists them as production recommendations.
