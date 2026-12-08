# Security Standard

Applies to every change in this project. When a rule is broken on purpose, record why in `agent-os/product/decisions.md`.

## Input
- Treat all external input as attacker-controlled: request bodies, query strings, headers, cookies, files, third-party API responses, and stored data that originated outside the system.
- Validate on the server with an allow-list (type, length, format, enum). Reject unknown fields instead of ignoring them.
- Never build queries, shell commands, or HTML by string concatenation. Use parameterized queries and framework escaping.

## Output
- Render untrusted text as text. Never use `innerHTML`, `dangerouslySetInnerHTML`, or equivalent on untrusted data.
- Never return secrets, password hashes, tokens, or internal error details in responses or logs.
- Use one consistent error shape. Error messages must not reveal whether a user, record, or resource exists when that is sensitive.

## Secrets
- No secrets in source code, commits, build output, or client bundles.
- Secrets come from environment variables or a local untracked file. Commit only an example file with placeholders.
- No default or hard-coded credentials, including for seed or demo users. Local demo passwords are generated at random by `npm run setup` and printed only by it, never by the server (D-152).

## Authentication and authorization
- Enforcement happens on the server. Client-side checks are UX only.
- A redirect after login goes only to an internal path of this app, never to a URL taken from a link or query string (D-105).
- When a session ends, the client clears its own copy of authenticated data (token, cached responses) without waiting for the server (ASVS 14.3.1).
- Every protected operation checks both identity (authentication) and permission (authorization), including object ownership.
- Deny by default: a new endpoint is protected unless explicitly marked public.

## Authorization
Sources: OWASP Authorization and IDOR Prevention Cheat Sheets, OWASP ASVS 5.0 (V8), OWASP API Security Top 10 2023 (API1, API3, API5).
- Every non-public route declares what it needs: `@RequirePermissions(...)` or `@Authenticated()`. One global guard checks it on every request; a route with neither marker is refused (D-77). Code checks permissions, never role names (D-6).
- A request's permissions come from the access token, set at login and refresh. Routes that need a permission in `FRESH_CHECK_PERMISSIONS` (`users:manage`) read user, session and permissions from the database on every request (D-150). A new permission that lets someone change users or roles goes in that list. Unknown permission strings grant nothing.
- Object ownership is enforced inside the database query, through the one scope function for that kind of object (D-84). Never load first and filter afterwards.
- Another user's object returns the same 404 and body as a missing one (D-5). A missing permission returns `403 { "error": "Forbidden" }`.
- Every read path (list, count, by id, and anything loaded alongside, such as tags) starts from the scoped query, so nothing outside the caller's scope can be returned, counted or inferred.
- Authorization failures are logged (D-79); the log never contains the data that was refused.
- A request body may set only the fields its operation allows (one DTO per operation). A field the caller may not change, such as their own role, an `id` or a hash, is refused with 400, never silently dropped (D-101).
- A rule that protects the system as a whole (such as "never zero active admins") must hold when two requests run at once, not only one after the other; it is tested with parallel requests on both databases (D-95).

## Tokens and cookies
Sources: RFC 8725, OWASP JSON Web Token and Session Management Cheat Sheets, OWASP ASVS 5.0 (V3.3, V3.5, V7, V9).
- Access tokens are JWTs signed with HS256 only. The algorithm is pinned on both sign and verify, so `alg: none` and algorithm switching are rejected. `exp`, `iat`, `iss`, `aud` and `typ` are set and checked.
- A token carries the caller's id, session id, email, role and permissions, and lives 15 minutes. The guard accepts it without the database; only fresh-check routes read the database (D-150). Never put a secret or a password hash in a token.
- The signing secret is at least 32 random bytes from the environment, validated at startup. Never a password, never reused for another purpose.
- Refresh tokens are at least 256 random bits from `crypto.randomBytes`. Only a SHA-256 hash is stored, and tokens are looked up by that hash.
- Cookies that hold credentials are `HttpOnly`, `Secure` and `SameSite=Strict`, with the narrowest `Path`, a `__Secure-` prefix and an explicit lifetime. Their values are never readable by scripts and never logged.
- State-changing requests authenticated by a cookie are also checked for origin (Fetch Metadata with an `Origin` fallback). `SameSite` is defense in depth, not the only control.

## Dependencies
- Prefer few, well-known dependencies. Pin versions through the lock file.
- Run the ecosystem's audit tool before finishing a spec and note unresolved findings.

## Logging
- Log security-relevant events (login success/failure, permission denials, admin actions) without sensitive values.
- An admin action records who did it, to whom (by id) and what changed. Personal data such as email addresses stays out of the log; ids are enough (D-97).
- Never log passwords, tokens, or full email bodies.

## Least privilege
- Request the minimum permissions/scopes needed. Explain each one in the README.
