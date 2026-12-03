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
- No default or hard-coded credentials, including for seed or demo users.

## Authentication and authorization
- Enforcement happens on the server. Client-side checks are UX only.
- Every protected operation checks both identity (authentication) and permission (authorization), including object ownership.
- Deny by default: a new endpoint is protected unless explicitly marked public.

## Dependencies
- Prefer few, well-known dependencies. Pin versions through the lock file.
- Run the ecosystem's audit tool before finishing a spec and note unresolved findings.

## Logging
- Log security-relevant events (login success/failure, permission denials, admin actions) without sensitive values.
- Never log passwords, tokens, or full email bodies.

## Least privilege
- Request the minimum permissions/scopes needed. Explain each one in the README.
