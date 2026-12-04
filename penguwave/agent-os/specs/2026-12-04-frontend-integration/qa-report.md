# Spec 5b — Black-box QA report

- **Date:** 2026-12-04
- **Commit:** `592d076` (spec 5b with its report), backend built with `npm run build`
- **Node.js:** 26.13.1
- **Database:** SQLite files in the scratch directory
- **Two stacks:**
  - **QA stack, for the HTTP cases.** A fresh database seeded on first start, with passwords and the JWT secret generated for this run. Started from `backend/` with every variable on the command line:
    ```
    PORT=3901 DB_TYPE=sqlite DB_PATH=<scratch>/qa.sqlite SEED_EVENTS_FILE=data/mock_events.json \
      SEED_ADMIN_PASSWORD=<generated> SEED_ANALYST_PASSWORD=<generated> \
      SEED_VIEWER_PASSWORD=<generated> SEED_DISABLED_PASSWORD=<generated> \
      JWT_SECRET=<generated> TRUST_PROXY=loopback NODE_ENV=production node dist/main.js
    ```
    The frontend dev server ran on port 5190, with `/api` proxied to 3901 (`xfwd` on). All HTTP cases went through that proxy.
  - **Local stack, for the browser cases.** The same backend code (no backend change since `c03d732`) on port 3101 and `NODE_ENV=development`, with the dev server on 5180. The browser cases ran here because the QA stack's passwords stay inside its environment file and are never printed, so they could not be typed into the browser.

The test plan was written by a separate agent from the documents only: the spec, shape, API spec, decisions, standards, threat model, API contract, and the spec 2 and spec 4 reports. It did not open `frontend/src/`, `backend/src/`, `backend/test/` or this spec's report. HTTP cases ran with Node's `fetch` using real logins and refresh cookies. Browser cases ran in a real Chromium tab pair, with DevTools-style checks through page scripts. Three temporary users (`qa-b`, `qa-c` and one with a hostile email) were created through the API or the UI on the local stack; two were deleted through the UI, and `qa-b` went with the scratch database at cleanup.

Result labels:
- **pass:** run in this QA.
- **pass (T37):** run in the same-day browser check of `report.md`, on the same build.
- **tests:** not run by hand here; covered by the named frontend or backend tests, which pass.
- **blocked:** could not be set up.

## Summary

| Category | Cases | Pass | Pass (T37) | Tests | Fail | Note | Blocked |
|---|---|---|---|---|---|---|---|
| happy | 20 | 1 | 12 | 7 | 0 | 0 | 0 |
| unhappy | 16 | 7 | 2 | 5 | 0 | 0 | 2 |
| abuse | 28 | 25 | 0 | 0 | 0 | 1 | 2 |
| flow | 8 | 3 | 2 | 2 | 1 | 0 | 0 |
| edge | 8 | 6 | 0 | 2 | 0 | 0 | 0 |
| exploratory | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| **Total** | **81** | **42** | **16** | **16** | **2** | **1** | **4** |

## Findings

Both findings were brought to the user and are fixed, each with a regression test that failed before the fix:

| Finding | Severity | Fix | Commit |
|---|---|---|---|
| F-1: a logout refused by the rate limit left the session alive | medium | Logout is not rate limited (D-114) | `1521847` |
| F-2: the next user landed on the previous user's last page | low | No return target after a logout (D-115) | `2e53d4e` |

After the fixes: frontend 30 files, 213 tests; backend 48 unit tests and 329 e2e tests on SQLite and on Postgres; lint, build and type check pass. The browser was not rechecked after the fixes. The notes below are not fixed.

### F-1 (medium): a logout the server does not receive leaves the session alive (Q-69)
**Steps:**
1. Sign in as analyst in the browser.
2. Use up the per-IP budget for auth routes (20 requests a minute across login, refresh and logout, D-63). In this run that took a few logins and reloads in one minute while testing return targets.
3. Click Logout.

**Expected:** the session ends on the server, as ASVS 7.4.1 requires; the refresh cookie no longer works.

**Actual:**
- `POST /api/auth/logout` gets **429**.
- The client clears its token and cache and shows `/login` (AC-16 passes).
- The server session and the refresh cookie are still valid. One minute later a reload of `/login` sent `POST /api/auth/refresh` → 200 and signed the analyst back in on `/events`.

The same happens when the logout request is lost on the network (Q-69 in the plan). The user sees "signed out", but anyone at the same browser can reload into the session for up to an hour, the cookie's `Max-Age`.

**Breaks:** ASVS 7.4.1 (server-side termination on logout). Not broken: D-61 and AC-16, which accept a failed request. The gap is that the user is not told, and that a rate limit makes the failure easy to cause.

**Suggested fix (needs a decision):**
- Backend: take `POST /api/auth/logout` out of the per-IP auth limit. Logout can only remove access, so throttling it protects nothing.
- Frontend, optional: when the logout request fails, still show `/login`, but with a note that the server could not be reached and the session may stay valid until it expires.

**Regression tests:**
- `backend/test/rate-limit.e2e-spec.ts`: after the per-IP auth limit is used up, logout still returns 200 and the old refresh cookie gets 401.
- `App.test.tsx` if the note is added.

### F-2 (low): the next user lands on the previous user's last page (X-1)
**Steps:**
1. Admin signs in and opens `/users` (or `/events?severity=HIGH`).
2. Admin clicks Logout.
3. In the same tab, the analyst signs in.

**Expected:** the analyst lands on `/events`. D-105: the return target is the page the user asked for before signing in, not a page another user had open.

**Actual:** the analyst lands on `/users` and sees "You do not have access to this page." (`screenshots/analyst-after-admin-logout.jpg`). After a logout on `/events?severity=HIGH`, the next user lands on that filtered list. The same happens after a logout in another tab.

The protected page sends the signed-out tab to `/login` with `state.from` set to the current page. The explicit logout keeps that state. The next user learns only which path the previous user had open (no data, and every request is still checked by the server), but the redirect is wrong.

**Breaks:** D-105 (intent), AC-17 (no trace of the previous user; the data part passes).

**Suggested fix:** keep `from` only when the visitor was signed out on arrival or the session expired (`reason: "expired"`). After a logout, in this tab or another, go to `/login` with no state.

**Regression test:** `App.test.tsx`: the admin logs out on `/users`, the analyst signs in, and the location is `/events`. Also from a `logout` message on the channel.

## Notes (not defects)
- **N-1, documentation (Q-41).** AC-11 says the Bearer token goes "only to `/api/*` routes outside `/api/auth/*`". But `GET /api/auth/me` needs it (api-spec), and the app sends it there. Login, refresh and logout carry no token. The AC wording should exclude `/me` from the exception.
- **N-2 (Q-79).** Two clicks on the dialog's Confirm in the same JavaScript task send two `DELETE`s; the second gets 404. A real mouse double click sends one, because the button is disabled while the request is pending. Not reachable by a person; a guard in the handler would close it fully.
- **N-3 (Q-76).** A search of spaces only is sent as is (`search=+++`) and shows "Showing results for:  (0 events)". The spec only says an empty search is not sent. Trimming would be a small UX fix.
- **N-4 (Q-49).** Through the dev proxy, a client on the same machine chooses its logged IP and rate-limit key with `X-Forwarded-For`. 30 logins with 30 forged addresses all got 401, never 429, and the log recorded `ip: 203.0.113.9`. This is because the real client is itself on loopback, which `TRUST_PROXY=loopback` trusts. In a deployment with external clients, the proxy's own entry is the rightmost untrusted address. The dev server listens on `[::1]` only. For the spec 6 README: set `TRUST_PROXY` to the real proxy's address, never `loopback`, when clients can share the proxy's host.
- **N-5 (Q-48).** With the viewer's per-user budget used up, `GET /api/users` answered 403, not 429. The permission check runs before the per-user limit, which is reasonable. The planned case (an admin with no budget left) was not run, so as not to lock the local admin.

## Cases

| ID | Cat | Summary | Result | Evidence |
|---|---|---|---|---|
| Q-1 | happy | Admin login, nav, `aria-current`, page not a dialog | pass (T37) | `admin-events.jpg`; `Navbar.test.tsx` |
| Q-2 | happy | Reload: one refresh, `/me`, then data; nothing before | tests | AC-4, AC-13 (`App.test.tsx`, `session.test.tsx`); one refresh per reload seen in the network log |
| Q-3 | happy | Analyst and viewer nav; analyst 17 events | pass (T37) | `analyst-events.jpg`, `viewer-events.jpg` |
| Q-4 | happy | `/me` keys and permissions per role | pass | Exact keys `id,email,role,status,permissions`; admin `["events:read:all","users:manage"]`; analyst and viewer `["events:read:own"]` |
| Q-5 | happy | Columns, badge, UTC time format | pass (T37) | Screenshots: `2025-02-18 16:40:25 UTC` |
| Q-6 | happy | Search debounce, one request, replace | tests | AC-28 (`EventsPage.test.tsx`) |
| Q-7 | happy | Shared filter link and reload | pass (T37) | `/events?severity=HIGH` opened directly: 12 rows |
| Q-8 | happy | Next and Previous, page 3 disables Next | pass (T37) | Admin 3 pages; AC-29 tests |
| Q-9 | happy | Detail page fields; tag link | pass (T37) | `admin-event-detail.jpg` (no owner field in the raw JSON); tag click by AC-30 tests |
| Q-10 | happy | Keyboard: Tab, Enter, Back keeps filters | tests | AC-34 |
| Q-11 | happy | Export with filters | tests | AC-36 |
| Q-12 | happy | Add user, default role, toast, refetch | pass (T37) | `admin-user-created.jpg`; default role `analyst` seen again here |
| Q-13 | happy | Role change toast and refetch | tests | AC-41 |
| Q-14 | happy | Disable with dialog, enable without | tests | AC-42 |
| Q-15 | happy | Delete: Cancel sends nothing; Confirm deletes | pass (T37) | `admin-confirm-dialog.jpg`, "User deleted" toast |
| Q-16 | happy | Own row "(you)", controls disabled | pass (T37) | `admin-users-after-reload.jpg` |
| Q-17 | happy | `/` and unknown paths | tests | AC-55 |
| Q-18 | happy | Dialog role, focus, Escape, focus return | pass (T37) | Browser check of AC-48 |
| Q-19 | happy | Signed-out deep link returns after login | pass (T37) | `/users` → `/login` → `/users` |
| Q-20 | happy | Several tabs reload together | pass (T37) | AC-14: all refreshes 200 |
| Q-21 | unhappy | Wrong password | pass | Generic message; password emptied; URL clean |
| Q-22 | unhappy | Unknown and disabled user | pass | HTTP: the same 401 body for all three; browser: `disabled-login.jpg`; identical HTML by AC-8 test |
| Q-23 | unhappy | No cookie: protected pages go to login | pass (T37) | AC-5 and AC-6 tests too |
| Q-24 | unhappy | Analyst and viewer open `/users` | pass | No `/api/users` request; `viewer-no-access.jpg` |
| Q-25 | unhappy | Analyst token on four users routes | pass | 403 `{"error":"Forbidden"}` ×4 |
| Q-26 | unhappy | Another user's event and a missing id | pass | Analyst: `evt-011` and `evt-999` both "Event not found", one 404 each, no retry |
| Q-27 | unhappy | Password 14 and 129 characters | tests | AC-40; `minlength=15`, `maxlength=128` and the hint seen in the browser |
| Q-28 | unhappy | Duplicate email in other case | pass (T37) | "Email already exists", password emptied |
| Q-29 | unhappy | Invalid email | tests | AC-40 |
| Q-30 | unhappy | Stale row (deleted elsewhere) | tests | AC-44 (404 → "User not found", refetch) |
| Q-31 | unhappy | Admin demoted while on `/users` | pass | `qa-b` demoted over HTTP; next PATCH 403, `/me` refetched, Users link gone, no-access message, 0 rows |
| Q-32 | unhappy | Disabled while signed in | tests | AC-15; backend D-93 tests |
| Q-33 | unhappy | 5xx and slow network states | tests | AC-37, AC-54 |
| Q-34 | unhappy | 65-character event id | pass | HTTP 400 with the length message; UI by AC-37 tests |
| Q-35 | unhappy | Role with no events permission | blocked | No such role in the seed; AC-24 test covers it |
| Q-36 | unhappy | Two admins disable each other | blocked | Needs two browser profiles; spec 4 AC-27 covers the server race |
| Q-37 | abuse | Re-enable own controls in the DOM | pass | Own Delete: no dialog opens. Own role select: PATCH 400, alert toast "You cannot change your own role or status", value back to Admin |
| Q-38 | abuse | `?next=`, `?returnTo=`, `?redirect=`, `?from=` on `/login` | pass | Ignored; lands on `/events` |
| Q-39 | abuse | Forged router state `from` | pass | `//evil.com`, `/\evil.com`, `/\t/evil.com`, `javascript:alert(1)`, `{pathname:'//evil.com'}` → `/events`; control `/events?severity=HIGH` kept |
| Q-40 | abuse | Storage, cookies, console, URLs | pass | Empty storage after every step; no token or password in console lines or URLs |
| Q-41 | abuse | Authorization header placement | pass | No token on login, refresh, logout; `/me` without Bearer → 401 (see N-1) |
| Q-42 | abuse | Refresh cookie attributes | pass | `__Secure-refresh_token`; `Path=/api/auth; Max-Age=3600; HttpOnly; Secure; SameSite=Strict` |
| Q-43 | abuse | Junk channel messages | pass | Six malformed messages: no request, no navigation, rows kept |
| Q-44 | abuse | What the app posts | pass | Only `{"type":"logout"}` and `{"type":"login"}` |
| Q-45 | abuse | Forged `login` message with token and email | pass | One refresh and `/me`; real user shown; `evil@x` absent |
| Q-46 | abuse | 6 wrong logins, existing and unknown email | pass | `401 ×5, 429` with `Retry-After: 900`, same body for both; UI showed "Too many requests. Try again in 900 seconds." |
| Q-47 | abuse | Per-user events limit | pass | 120 × 200 then 429 with `Retry-After: 60`; UI 429 text by AC-37 tests and seen at login |
| Q-48 | abuse | Add user with no budget left | blocked | See N-5 |
| Q-49 | abuse | Forged `X-Forwarded-For` per login | note | See N-4 |
| Q-50 | abuse | Invalid filters in the URL | pass | URL rewritten to `/events`; request `page=1&pageSize=20` |
| Q-51 | abuse | Invalid pages `abc`, `10001`, `-1`, `1.5`, `01`, `1e3`, `%201` | pass | Each dropped; request `page=1` |
| Q-52 | abuse | 300-character search | pass | URL and input cut to 200 |
| Q-53 | abuse | Duplicate and unknown parameters | pass | URL becomes `?severity=HIGH&search=a&page=2`; no `foo`, `userId` or `pageSize=100` |
| Q-54 | abuse | `&severity=LOW` as search text | pass | One encoded `search` value; echoed as text |
| Q-55 | abuse | XSS in search | pass | Echo shown literally; no `img` element |
| Q-56 | abuse | XSS in a new user's email | pass | Server accepted `"<img src=x onerror=alert(1)>"@penguwave.io`; table and dialog show text, no element |
| Q-57 | abuse | Markup in seed events | blocked | The seed has none; AC-33 tests cover it |
| Q-58 | abuse | Encoded ids `a%2Fb`, `..%2F..%2Fusers`, `x%3F…`, `%23` | pass | HTTP: each → 404 "Event not found"; UI encoding by AC-32 tests |
| Q-59 | abuse | Password field rules | pass | `type=password`, `autocomplete=new-password`, hint "15-128 characters"; form closed after success, field empty after failure |
| Q-60 | abuse | Login fields | pass | `autocomplete=current-password`; the form never submitted by GET in any run |
| Q-61 | abuse | Replay a rotated refresh cookie | pass | Replay 401, and the new cookie then 401 (family revoked) |
| Q-62 | abuse | Tampered, `alg:none`, and post-logout tokens | pass | 401 for all; cookie after logout 401 |
| Q-63 | abuse | Cross-origin POST and cross-site logout | pass | 403 for both |
| Q-64 | abuse | Mock data served by the dev server | pass | `/data/…` paths return the SPA HTML; `/@fs/…/backend/data/mock_events.json` → 403; no `evt-0` in the build |
| Q-65 | flow | Admin → logout → analyst | pass (T37) | 17 events, no admin data; see F-2 for the landing page |
| Q-66 | flow | Back ×3 after logout | pass | Every Back lands on `/login`; 0 rows |
| Q-67 | flow | Logout in one tab | pass (T37) | Other tab on `/login` |
| Q-68 | flow | Login in one tab | pass | Other tab followed as the new user |
| Q-69 | flow | Logout request fails | **fail** | F-1, fixed for the rate-limit cause; a request lost on the network still leaves the session (D-61) |
| Q-70 | flow | Disable, failed login, enable | tests | Spec 4 tests (D-93); disabled login seen in browser |
| Q-71 | flow | Reload on `/login` loses the target | tests | AC-7 tests; D-105 trade-off |
| Q-72 | flow | Promotion and demotion follow `/me` | pass | Demotion part as Q-31; promotion shown by the Users link for `qa-b` after login |
| Q-73 | edge | Page past the end | pass | `page=9999` sent; "No events found."; Next disabled |
| Q-74 | edge | Filter change resets page; Back | tests | AC-26 |
| Q-75 | edge | Empty and lowercase filters | pass | Both cleaned to `/events` |
| Q-76 | edge | Unicode and spaces-only search | pass | Unicode echoed exactly; see N-3 |
| Q-77 | edge | Password 15, 128, emoji | tests | Spec 4 AC-13; emoji counting is spec 4 N-2 |
| Q-78 | edge | 129-character password, 11 kB email at login | pass | 400 with the length message; 413 "Payload too large" |
| Q-79 | edge | Double click Confirm | pass | Mouse double click: one DELETE; see N-2 |
| Q-80 | edge | Signed-in visit to `/login` | pass | Redirected to `/events`; query ignored |
| X-1 | exploratory | Next user's landing page after logout | **fail** | F-2, fixed |

## Secrets check
- The QA server log (112 lines) contains none of the generated passwords, no JWT and no `refresh_token=` value, checked with `grep -F -f` over the secret values without printing them.
- The local server log contains none of the three temporary user passwords.
- No secret appears in this report.

## Not covered
- Two signed-in users at once in separate browser profiles (Q-36). The pane shares one cookie jar.
- Slow-network rendering (no request before `/me`, no flash of data) was not throttled by hand; AC-4 tests cover it.
- Postgres was not used for the QA stack; the backend Postgres suite ran for `report.md`.

## Cleanup
The QA backend and the QA dev server were stopped and the scratch database, log and environment file deleted. The local stack (3101, 5180) was stopped too, and its database and environment file deleted.
