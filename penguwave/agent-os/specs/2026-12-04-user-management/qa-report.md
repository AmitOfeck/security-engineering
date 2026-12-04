# Spec 4 — Black-box QA report

- **Date:** 2026-12-04
- **Commit:** `eb914c2` (spec 4 with `main` merged in), built with `npm run build`
- **Node.js:** 26.13.1
- **Database:** SQLite file in the scratch directory (a fresh file, seeded on first start)
- **Start command** (from `backend/`, run with a clean environment so no `.env` can interfere):
  ```
  env -i PATH=… PORT=3901 DB_TYPE=sqlite DB_PATH=<scratch>/qa.sqlite \
    SEED_EVENTS_FILE=../frontend/data/mock_events.json \
    SEED_ADMIN_PASSWORD=<generated> SEED_ANALYST_PASSWORD=<generated> \
    SEED_VIEWER_PASSWORD=<generated> SEED_DISABLED_PASSWORD=<generated> \
    JWT_SECRET=<generated> TRUST_PROXY=loopback node dist/main.js
  ```
  The direct-client case Q-118c ran without `TRUST_PROXY`.

The test plan was written by a separate agent from the documents only (spec, shape, report, API spec, decisions, threat model, earlier reports), without opening `backend/src/` or `backend/test/`. The cases ran over real HTTP with Node's `fetch`, with real logins and refresh cookies. The few database writes were made only by cases marked [DB-SIM]: they simulate an administrator changing a role or permission, and each was restored afterwards.

## Summary

| Category | Cases | Pass | Fail | Blocked |
|---|---|---|---|---|
| happy | 13 | 13 | 0 | 0 |
| unhappy | 31 | 30 | 0 | 1 (Q-72) |
| abuse | 42 | 41 | 1 (Q-45) | 0 |
| edge | 19 | 19 | 0 | 0 |
| flow | 15 | 15 | 0 | 0 |
| exploratory | 2 | 1 | 1 (Q-121) | 0 |
| **Total** | **122** | **119** | **2** | **1** |

Three findings were made, plus four notes. All three findings are fixed (see "Fixes" at the end). Q-121 (F-1) and the restart failure (F-2) came from one cause and were found while exploring after the planned cases. They break spec 1's seeding together with spec 4's delete. Q-45 (F-3) is a validation gap in the PATCH body.

Nothing secret reached the log or a response:
- **Log (Q-113).** 322 passwords, tokens and cookie values, and 166 created emails, were searched for in 1,164 log lines. None was found, and the log contains no email-like text at all.
- **Responses (Q-114, Q-115).** All 1,154 responses from the users routes were checked across both runs. No `passwordHash` key, hash or sent password appeared. Every user object had exactly four keys, and every error body was exactly `{ "error": string }`.

## Findings, most severe first

### F-1 (high): a deleted seed user comes back on the next start, with the seed password and the old events
- **Case:** Q-121 (exploratory).
- **Steps:**
  1. As an admin, `DELETE /api/users/usr-003` → 200.
  2. Restart the app with the same database and the same `SEED_*` variables.
  3. `POST /api/auth/login` as `viewer@penguwave.io` with `SEED_VIEWER_PASSWORD`.
  4. Call `GET /api/auth/me` and `GET /api/events`.
- **Expected:** login 401. The account stays deleted (D-20, D-93), and its 12 events are visible only to admins (AC-22).
- **Actual:** login 200. `/me` returns `usr-003`, active. The account sees its 12 old events. The startup log shows `usersAdded: 1`.
- **Breaks:**
  - D-20: ids are never reused, and a new user never inherits events.
  - D-93: deleting a user ends their access for good.
  - The intent of AC-21 and AC-22.

  An admin who deletes a compromised seed account (the analyst, for example) gets it back, active, on the next deploy or restart.
- **Cause:** the seed is insert-only and runs on every start (D-26, D-31). It checks each seed user by id and inserts the ones that are missing, so a deleted seed user counts as "missing".
- **Suggested fix:** seed users only when the `users` table is empty, that is, on first start, and keep the insert-only rule for events and role permissions. This changes D-26, so it needs a decision.
  - **Alternative:** keep a record of every deleted id and skip those ids. This needs one more table.
- **Regression test:** in `seed-users.e2e-spec.ts`, start the app on a file database, delete `usr-003`, close the app and start it again on the same file. Then the seed viewer's login → 401, there is no `usr-003` row, and the log reports `usersAdded: 0`.

### F-2 (medium): the app cannot start after a seed user is deleted and their email is reused
- **Case:** found when restarting the app after Q-101.
- **Steps:**
  1. Delete `usr-003`.
  2. `POST /api/users` with `viewer@penguwave.io` → 201, which gets a new id.
  3. Restart the app.
- **Expected:** the app starts.
- **Actual:** the startup fails with `fatal SqliteError: UNIQUE constraint failed: users.email` (context `Bootstrap`) and the process exits. A normal admin action makes the next deploy fail.
- **Breaks:** D-26 (a seed never fails on existing data) and availability.
- **Cause:** the same as F-1. The seed inserts `usr-003` because the id is missing, and the email is taken.
- **Suggested fix:** the F-1 fix also fixes this.
- **Regression test:** delete the seed viewer, create `viewer@penguwave.io` again, then restart on the same file. The app starts, and the user created through the API keeps the email.

### F-3 (low): `PATCH` accepts `"status": null` as if the field were absent
- **Case:** Q-45.
- **Steps:** `PATCH /api/users/usr-002` with `{"status":null}`, then with `{"role":"viewer","status":null}`.
- **Expected:** 400 for both. `null` is not a valid status (AC-18 refuses `{"role":null}`), and a body with no real field fails "at least one field" (D-101).
- **Actual:**
  - `{"status":null}` → 200. Nothing changes, and a `user.update` line is logged with `changes: {}`.
  - `{"role":"viewer","status":null}` → 200, and the role is applied.
  - `{"role":null,"status":"active"}` → 400, as expected.
- **Breaks:** AC-18 (symmetry between the fields) and D-101.

  No data is corrupted: the service treats `null` like a missing field and keeps the current status.
- **Cause:** `@IsOptional()` on `status` skips validation for `null` as well as for `undefined`. The rule for `role` checks only `status === undefined`.
- **Suggested fix:** on `status`, use `@ValidateIf((body) => body.status !== undefined)` instead of `@IsOptional()`. Then `null` is validated, and `@IsIn` refuses it.
- **Regression test:** add `{"status":null}`, `{"role":"viewer","status":null}` and `{"role":null,"status":"active"}` to AC-18 in `users.e2e-spec.ts` → 400, with the row unchanged.

### Notes
- **N-1. Look-alike emails are accepted (Q-59).** `ａnalyst@penguwave.io`, with a fullwidth `a`, was created next to `analyst@penguwave.io`. Emails are lowercased (D-4) but not Unicode-normalised. Only an admin can create users, so the risk is a confusing account rather than an attack. Options are NFKC normalisation or ASCII-only emails; either is a decision.
- **N-2. Password length counts characters (code points), not UTF-16 units or bytes (Q-55).** 100 emoji (200 UTF-16 units) are accepted, and the user can log in with them. This matches NIST "characters", but the API spec does not say so.
- **N-3. A malformed `X-Forwarded-For` is logged as the IP (Q-119).** With `TRUST_PROXY=loopback`, the value `not-an-ip` became the `ip` field. Only a trusted proxy can pass such a value, and it is JSON-escaped, so it cannot forge a line. This existed before spec 4 (D-69).
- **N-4. Login with a 129-character password returns 400, not 401 (Q-56).** This comes from the login DTO's length limit. It reveals nothing about the account, but the API spec lists only 401 for login failures.

## Case table

| ID | Category | Result | Actual (short) |
|---|---|---|---|
| Q-01 | happy | pass | 200, users in email order, `no-store`, `nosniff`, CSP, no `X-Powered-By`; no `user.*` line (Q-01b) |
| Q-02 | happy | pass | 201, four keys, v4 UUID, lowercased email; `user.create` with `changes {role, status}`, no email |
| Q-03 | happy | pass | `$argon2id$`, password not in the hash |
| Q-04 | happy | pass | Login in upper case 200; `/me` equals the created user |
| Q-05 | happy | pass | New user in sorted position |
| Q-06 | happy | pass | Created admin lists users 200 |
| Q-07 | happy | pass | 201 viewer/active |
| Q-08 | happy | pass | Two distinct v4 UUIDs |
| Q-09 | happy | pass | 200 exact body; `changes {role: admin}` |
| Q-10 | happy | pass | 200 both applied; `changes {role, status}` |
| Q-11 | happy | pass | Re-enable 200, login 200, disable again 200 |
| Q-12 | edge | pass | 200, one line with `changes {}` |
| Q-13 | edge | pass | `changes {role}` only |
| Q-14 | happy | pass | 200 `{"message":"User deleted"}`; gone; `user.delete` success, no `changes` key |
| Q-15 | happy | pass | Disabled admin deleted without 409 |
| Q-16 | unhappy | pass | 401 × 4, no change, no log |
| Q-17 | unhappy | pass | 401 × 3 |
| Q-18 | abuse | pass | Token in query 401; cookie only 401 |
| Q-19 | unhappy | pass | Logout 200, old token 401 (fresh admin) |
| Q-20–Q-23 | unhappy | pass | Analyst 403 × 4; `access.denied` with the four templates; table unchanged; email not logged |
| Q-24 | unhappy | pass | Viewer, same |
| Q-25 | abuse | pass | Analyst self-promotion 403 |
| Q-26 | unhappy | pass | Created viewer 403, 403 |
| Q-27, Q-28 | unhappy | pass | 404 `User not found`, no `user.*` line |
| Q-29 | unhappy | pass | 200 then 404 |
| Q-30, Q-31 | unhappy/edge | pass | 65 characters 400; 64 characters 404 |
| Q-32–Q-37, Q-39, Q-40 | unhappy/edge | pass | 21 invalid bodies → 400, count unchanged |
| Q-38 | unhappy | pass | 409 `Email already exists`, no line |
| Q-41 | unhappy | pass | `text/plain` → 400, nothing written |
| Q-42 | unhappy | pass | Malformed JSON 400 for anonymous and admin |
| Q-43, Q-44, Q-46 | unhappy/abuse | pass | 400, row unchanged; `{}` → `role or status is required` |
| Q-45 | abuse | **fail** | F-3 |
| Q-47–Q-49 | abuse | pass | Extra fields, `__proto__`, `constructor` → 400, nothing written |
| Q-50 | abuse | pass | Duplicate key: last wins, validated, stored and logged as the same value |
| Q-51 | abuse | pass | NUL in email, password, role and path → 400 |
| Q-52 | abuse | pass | 11 kB → 413 for admin, analyst and anonymous |
| Q-53, Q-54, Q-56 | edge | pass | 15 and 128 characters and 15 spaces → 201 and login 200; 129-character login 400 (N-4) |
| Q-55 | edge | pass | Code points counted (N-2) |
| Q-57–Q-60 | edge | pass | 254 characters 201 lowercased; `Ü` lowercased, duplicate 409, login 200; fullwidth 201 (N-1); `+` 201 |
| Q-61, Q-62 | abuse | pass | Markup emails 400, quote email stored literally; injection-like paths 404 |
| Q-63 | abuse | pass | `USR-002`, `%20`, `..%2F`, `__proto__`, `constructor`, `toString` → 404, nothing changed |
| Q-64 | unhappy | pass | Other methods → 404 `Not found` |
| Q-65 | abuse | pass | Method override ignored |
| Q-66, Q-67 | abuse | pass | Query parameters ignored, full list; query never overrides the body |
| Q-68–Q-71 | abuse | pass | `alg: none`, tampered, wrong key, cookie as bearer → 401 |
| Q-72 | unhappy | blocked | 16-minute wait not run; covered by spec 2's e2e tests |
| Q-73–Q-75 | abuse | pass | 120 × 200, then 429 with `Retry-After: 60`; create while limited 429, nothing written; new IP still 429; other admin 200; `api.rate_limited` logged |
| Q-76 | abuse | pass | Analyst 130 × 403, never 429; events then 200 |
| Q-77 | abuse | pass | 20 parallel creates 201; health 200 during the burst |
| Q-78 | edge | pass | 200 after 61 s |
| Q-79, Q-80 | abuse | pass | 10 analyst requests: one identical 403 (same length) |
| Q-81 | abuse | pass | Deleted, unknown and disabled email: identical 401 |
| Q-82–Q-84 | abuse | pass | Cross-origin POST 403, cross-site DELETE 403, no CORS headers |
| Q-85–Q-89 | unhappy/edge | pass | Self → 400 with the messages and `denied` lines; invalid self body → validation message, no line; `USR-001` → 404 |
| Q-90–Q-92 | abuse | pass | 60 rounds of role change, disable and delete between two admins: always ≥ 1 active admin, statuses only 200, 401 or 403, never 500 |
| Q-93–Q-95 | flow | pass | [DB-SIM] Viewer given `users:manage` counts as admin; admin without it 403; analyst with it 200, then 403; restored |
| Q-96–Q-100 | flow | pass | Role change applies on the next request, refresh keeps working; disable ends both sessions (4 token rows, 0 unrevoked); re-enable restores none; delete leaves 0 token rows; logout with an old cookie 200 |
| Q-101 | flow | pass | Seed viewer deleted: admin still reads its 12 events, total 50; new viewer with the same email gets a new id and sees none |
| Q-102–Q-104 | flow | pass | Demoted admin 403; another admin disables and re-enables the seed admin; deleted admin 401 on all four routes |
| Q-105, Q-106 | flow | pass | Disabled login 401 without a cookie; disabled after login → 401 |
| Q-107, Q-108 | abuse | pass | 30 races of refresh against disable or delete: no 500, every token and cookie 401 afterwards |
| Q-109, Q-110 | abuse | pass | 10 create races `[201, 409]`; 10 patch/delete races, delete 200, patch 200 or 404 |
| Q-111 | flow | pass | `actorId` is the creating admin |
| Q-112 | edge | pass | `a-b < a.b < a_b < aa < ab < zz` (SQLite byte order) |
| Q-113 | abuse | pass | No secret or email in the log |
| Q-114, Q-115 | abuse/unhappy | pass | All response bodies clean |
| Q-116 | abuse | pass | Part of Q-32–Q-40: the 14-character password is not echoed |
| Q-117 | unhappy | pass | List, 400, 404 and duplicate write no `user.*` line |
| Q-118, Q-119 | edge/abuse | pass | Logged IP from `X-Forwarded-For`; rightmost address; garbage value logged as is (N-3) |
| Q-118c | edge | pass | Without `TRUST_PROXY`, `X-Forwarded-For` ignored; IP is `::ffff:127.0.0.1` |
| Q-120 | edge | pass | 281 users returned, no cap |
| Q-121 | exploratory | **fail** | F-1 |

## Fixes
Each fix has a regression test that failed before the change and passes after it. After the fixes, the full suite passes on SQLite and Postgres (325 e2e tests each).

| Finding | Status | Commit | Regression test |
|---|---|---|---|
| F-1 | fixed: seed users are created only while the users table is empty (D-102) | `1dc4861` | `seed-users.e2e-spec.ts` "QA F-1": restart on the same file, the deleted seed user stays deleted, `usersAdded: 0` |
| F-2 | fixed by the same change | `1dc4861` | `seed-users.e2e-spec.ts` "QA F-2": the reused email keeps its owner, and the app starts |
| F-3 | fixed: `status` is validated whenever it is sent | `90af539` | `users.e2e-spec.ts` AC-18: `{"status":null}`, `{"role":"viewer","status":null}`, `{"role":null,"status":"active"}` → 400 |
| N-1 to N-4 | not fixed: notes, recorded in `report.md` (documentation gaps) | — | — |

## Not covered
- **Q-72, token expiry after 15 minutes.** Too slow for this run; spec 2's e2e tests cover it.
- **AC-26, a 409 caused by an actor who is not an active admin.** HTTP cannot produce it, because the caller always counts as an active admin. The races (Q-90–Q-92) and [DB-SIM] Q-93 reach the rule from outside.
- **The QA run on Postgres.** This run used SQLite only. The e2e suite runs the race tests (AC-12, AC-27) on Postgres, and the sort order on Postgres (Q-112) was not checked over HTTP.
- **Several instances (D-95).** This is a known limitation.
- **The browser.** Spec 4 has no UI; spec 5b adds it.
- **Source-only ACs:** AC-1 to AC-4, AC-28, AC-33.
