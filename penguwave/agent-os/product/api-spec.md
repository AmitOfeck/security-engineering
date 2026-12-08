# API specification

The API we implement. Based on the provided contract (`frontend/docs/api_contract.md`, source **C**), which allows deviations if documented. Every deviation is marked **Δ** and points to a decision in `agent-os/product/decisions.md`.

## Conventions
- Base path `/api`. Backend listens on port 3001 (contract base URL `http://localhost:3001`). In development the frontend reaches it through the Vite proxy (D-10).
- JSON in and out. Every error body is `{ "error": "<human-readable message>" }` (C-3.3).
- Unknown body fields are rejected with 400 (D-1).
- Authentication: `Authorization: Bearer <access token>` on every endpoint except login, refresh and logout, which use the refresh cookie instead (D-3).
- The refresh cookie is `__Secure-refresh_token`: `httpOnly`, `Secure`, `SameSite=Strict`, with path `/api/auth`, so the browser sends it only to `/api/auth/*`, and only refresh and logout read it (D-3, D-66). A session ends after 1 hour without a refresh or 8 hours after login (D-61).
- Cross-site state-changing requests are rejected with 403 by an origin check (D-67).
- Authorization is by permission, not role name (D-6). Every non-public endpoint requires a stated permission or any signed-in user (D-77).

## Status codes
| Code | Meaning | Source |
|------|---------|--------|
| 200 | Success | C |
| 201 | Created | C |
| 400 | Bad request / validation error | C |
| 401 | Not authenticated (missing, invalid or expired token) | C |
| 403 | Authenticated but not permitted: `{ "error": "Forbidden" }` | C, D-77 |
| 404 | Resource not found, or not visible to this user | C, **Δ** D-5 |
| 413 | Request body too large (limit 10 kB) | **Δ** D-27 |
| 409 | Conflict: duplicate email, or would remove the last active admin | **Δ** D-14, D-95, D-100 |
| 429 | Too many requests (rate limits on auth, events and users endpoints): `{ "error": "Too many requests" }` with `Retry-After` | **Δ** D-14, D-63, D-80, D-98 |
| 500 | Server error; no internal details in the body | C |

## Health

### `GET /api/health` — public (**Δ** new endpoint, D-25)
- **200:** `{ "status": "ok" }`. No version, database or environment details.

## Authentication

### `POST /api/auth/login` — public
- **Body:** `{ "email": string, "password": string }`. The email is compared in the same normal form as it is stored (D-139).
- **200:** `{ "token": "<access token>", "user": { "id", "email", "role" } }` and sets the refresh-token cookie (**Δ** D-3).
- **401:** `{ "error": "Invalid email or password" }` for a wrong email, wrong password, or a disabled user. Same message and similar timing in all three cases (D-15).
- **400:** malformed body. **429:** rate limit exceeded.

### `POST /api/auth/refresh` — public, requires refresh cookie (**Δ** new endpoint, D-3)
- **200:** `{ "token": "<new access token>", "user": { "id", "email", "role" } }` and rotates the refresh cookie.
- **401:** `{ "error": "Authentication required" }` when the cookie is missing, expired, revoked, reused, or the user is disabled. Reuse revokes the whole token family.

### `POST /api/auth/logout` — uses the refresh cookie, no Bearer token required (as in the contract)
- **200:** `{ "message": "Logged out" }`. Revokes the refresh token family identified by the cookie and clears the cookie. Idempotent: returns 200 even when there is no valid cookie, so logout always succeeds from the user's point of view (D-3). Not rate limited, so it is never refused with 429 (D-114).

### `GET /api/auth/me` — authenticated
- **200:** `{ "id", "email", "role", "status", "permissions" }`. `permissions` is the sorted list of the caller's permissions from the access token, for example `["events:read:all", "users:manage"]` (**Δ** D-104). They were read at login or the last refresh, so they can be up to 15 minutes old, and `status` is always `"active"` (D-150). It tells the frontend what to show; every route still checks permissions itself.
- **401:** `{ "error": "Authentication required" }`

## Events
All event endpoints require `events:read:all` or `events:read:own` (D-77). Visibility: `events:read:all` sees every event; `events:read:own` sees only events whose owner is the caller (D-5, D-6, D-84). A signed-in user with neither gets **403** `{ "error": "Forbidden" }`. Each user may make 120 requests per minute to these endpoints; beyond that, **429** `{ "error": "Too many requests" }` with `Retry-After` (**Δ** D-80).

Timestamps are ISO-8601 UTC strings with milliseconds, e.g. `2025-02-18T14:32:01.000Z` (D-28).

Event shape (contract): `{ "id", "timestamp", "severity", "title", "description", "assetHostname", "assetIp", "sourceIp", "tags" }`. The owner id is not returned (D-13). `tags` are sorted alphabetically (D-87).

### `GET /api/events`
- **Query (optional, **Δ** D-11, D-86):**
  - `severity` ∈ `HIGH|MEDIUM|LOW` (exact case);
  - `search`: 1-200 characters, case-insensitive for ASCII letters, matches title, description and asset hostname; `%`, `_` and `\` are literal characters (D-85);
  - `tag`: one tag, exact match, `^[a-z0-9-]{1,50}$` (**Δ** D-29);
  - `page`: integer 1-10000; `pageSize`: integer 1-100.
  Filters combine with AND. Each parameter at most once and never empty; unknown parameters are rejected.
- **Order:** newest first, then `id` ascending (D-87).
- **200 without `page` and `pageSize`:** an array of the visible events, at most the 100 newest (**Δ** D-78).
- **200 with `page` or `pageSize`:** `{ "items": [...], "total": n, "page": p, "pageSize": s }`; the missing one defaults to `page=1` or `pageSize=20`. A page past the end returns `items: []` with the real `total` (**Δ** D-11, D-86; pagination is optional in the contract, C-4.4).
- **400:** invalid, repeated, empty or unknown query parameter.

### `GET /api/events/:id`
- `:id`: 1-64 characters, else **400**.
- **200:** a single event.
- **404:** `{ "error": "Event not found" }` when it does not exist **or** belongs to another user; the two cases are indistinguishable (D-5).

## Users
All user endpoints require `users:manage` (admins). Others get **403** `{ "error": "Forbidden" }` (C-5.4), whatever the body or id, so they learn nothing about users. Passwords and hashes are never returned (C-5.5). These routes share each user's 120-requests-a-minute budget with the events routes; beyond it, **429** (**Δ** D-98).

User shape: `{ "id", "email", "role", "status" }`; `role` ∈ `admin|analyst|viewer`; `status` ∈ `active|disabled`. `:id` is 1-64 characters, else **400**.

An "active admin" is an active user whose role grants `users:manage` (D-94). No request, alone or concurrent with another, may leave none (D-15, D-95).

### `GET /api/users`
- **200:** array of every user, ordered by `email`, then `id`; no paging and no cap (**Δ** D-99).

### `POST /api/users`
- **Body:** `{ "email": string, "password": string, "role": "admin"|"analyst"|"viewer" }`, all required, no other field (`status`, `id` → 400).
- **Validation:** valid email, max 254 chars, stored trimmed, NFKC-normalised and lowercased, so `ａnalyst@` (fullwidth `a`) is the same email as `analyst@` (D-4, D-139); password 15-128 characters, counted as Unicode code points (one emoji is one character), no composition rules (D-17, D-60, D-96, D-140); role from the list.
- **201:** the created user: a new random UUID, status `active`.
- **400:** validation error. **409:** `{ "error": "Email already exists" }`, also in another letter case and when two requests race (D-14, D-100).

### `PATCH /api/users/:id`
- **Body:** `{ "role"?: ..., "status"?: "active"|"disabled" }`, at least one field. No other fields accepted.
- **200:** the updated user. Disabling a user revokes all their sessions at once: refresh and admin routes refuse them immediately, and other routes when the access token expires (at most 15 minutes). Re-enabling does not bring them back. A role change applies at once on admin routes and from the user's next refresh elsewhere; it does not end their sessions (D-93, D-150).
- **400:** invalid body, or `{ "error": "You cannot change your own role or status" }` (D-15).
- **404:** `{ "error": "User not found" }`. **409:** `{ "error": "At least one active admin must remain" }` (D-15, D-95).

### `DELETE /api/users/:id`
- **200:** `{ "message": "User deleted" }`. The user's sessions are deleted with them. Their events stay, visible to admins only; ids are never reused (D-20).
- **400:** `{ "error": "You cannot delete your own account" }` (D-15).
- **404:** `{ "error": "User not found" }`. **409:** `{ "error": "At least one active admin must remain" }` (D-15, D-95).
