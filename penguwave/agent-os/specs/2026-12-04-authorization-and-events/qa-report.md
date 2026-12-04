# Spec 3 — QA report (black box)

Run on 2026-12-04 with `/qa-feature` (D-89).

## Setup
- **Code under test:** commit `fa76d70`, which is `main` after PR 7. The QA branch adds documents only.
- **Runtime:** Node.js 26.13.1, the built app (`node dist/main.js`).
- **Database:** SQLite, in a new file. The findings were also re-checked on Postgres 18 (`postgres:18-alpine`, the image pinned by `test:e2e:postgres`).
- **Start command** (secrets generated for this run, never printed):
  ```
  PORT=3901 DB_TYPE=sqlite DB_PATH=<scratch>/qa.sqlite SEED_EVENTS_FILE=../frontend/data/mock_events.json \
  SEED_ADMIN_PASSWORD=<generated> SEED_ANALYST_PASSWORD=<generated> SEED_VIEWER_PASSWORD=<generated> \
  SEED_DISABLED_PASSWORD=<generated> JWT_SECRET=<openssl rand -base64 32> [TRUST_PROXY=loopback] node dist/main.js
  ```
- **Proxy setting.** Most groups ran with `TRUST_PROXY=loopback`, so every login could use its own `X-Forwarded-For` address and stay under the login limit. The cases about direct clients ran without it: QA-117 to QA-129, QA-124 and QA-176.
- **Restarts.** The app was restarted before each group, which resets the in-memory counters.
- **Plan.** A subagent wrote the plan from the documents only (spec 3 and spec 2, `api-spec.md`, `decisions.md`, `requirements.md`, the threat model and `mock_events.json`). It did not open `backend/src` or `backend/test`. Expected ids, orders and totals were computed from the seed data.
- **Running.** Requests were sent with `node:http`, byte for byte, with no client-side path normalisation.
- **Database access.** The database was read with `sqlite3 -readonly`. It was written only to simulate an administrator's change (roles, `role_permissions`, user status, deleting a user), and every change was restored. A final check confirmed that the users and permissions matched the seed again.

## Summary

| Category | Cases | Pass | Fail | Blocked |
|---|---|---|---|---|
| happy | 22 | 22 | 0 | 0 |
| unhappy | 30 | 30 | 0 | 0 |
| abuse | 62 | 60 | 2 | 0 |
| edge | 49 | 49 | 0 | 0 |
| flow | 17 | 16 | 0 | 1 |
| **Total** | **180** | **177** | **2** | **1** |

The QA run found two real defects, both reachable by any signed-in user. Both are now fixed:
- **F-1:** a NUL byte in `search` or in an event id gives a 500 on Postgres, and the wrong results on SQLite.
- **F-2:** query parameters or body fields named after `Object.prototype` members are silently accepted.

Neither one exposes another user's data. The ownership scope held in every case: 37 IDOR variants, 9 forged or altered tokens, 14 database permission changes, and every filter checked against database counts.

## Findings

### F-1 (medium): a NUL byte in `search` or an event id gives a 500 on Postgres and the wrong results on SQLite
- **Cases:** QA-151 (planned), plus follow-up checks on Postgres.
- **Steps:** sign in as the analyst, then:
  - `GET /api/events?search=%00`
  - `GET /api/events?search=a%00b`
  - `GET /api/events/evt-001%00`
- **Expected:** `200 []` or `400 { "error": … }` (U-5), with the same answer on both databases (AC-21, D-1, D-85).

**Actual:**

| Request | SQLite | Postgres |
|---|---|---|
| `?search=%00` | `200` with all 17 of the analyst's own events | `500 {"error":"Internal server error"}` |
| `?search=a%00b` | `200 []` | `500` |
| `/events/evt-001%00` | `404 Event not found` | `500` |

On Postgres the log gets a `QueryFailedError: invalid byte sequence for encoding "UTF8": 0x00` with a stack trace. The response body stays generic, so nothing leaks to the client.

- **Why it matters:**
  - Search does not behave the same on both databases, which AC-21 and D-1 require.
  - Any signed-in user can cause server errors and stack traces in the log at will, up to 120 a minute (D-80), which makes the error log noisy.
  - On SQLite, `LIKE` stops reading the pattern at the NUL byte, so the search matches more than the user typed. That is the problem D-85 exists to prevent.
- **Not affected:** login, because email validation already refuses a NUL (400), and a NUL inside a password just gives 401. Tags are not affected either, since the tag pattern `^[a-z0-9-]{1,50}$` cannot contain one.
- **Suggested fix** (a decision for the user):
  - **(a)** Refuse C0 control characters in `search` and in the event id, with a pattern in the DTOs (`^[^\x00-\x1f\x7f]+$`).
  - **(b)** As (a) for `search`, plus a strict id pattern `^[A-Za-z0-9-]{1,64}$`. Ids are `evt-NNN` in the seed and UUIDs for new rows (D-20).
  - **(c)** A rule in `StrictValidationPipe` that refuses a NUL in any string. This would cover future DTOs too, but it is less visible in each DTO.
- **Regression tests:**
  - e2e: `?search=%00`, `?search=a%00b` and `/api/events/evt-001%00` → 400, on SQLite and Postgres.
  - The Postgres suite would have caught this, so the test belongs in `events.e2e-spec.ts` and runs in both modes.
- **Status: fixed** in `eb3bfa0` with option (c), chosen by the user and recorded as D-90.
  - `StrictValidationPipe` now refuses a NUL in any string of a body, query or route parameter.
  - Regression tests in `events.e2e-spec.ts` (the three requests above) and `validation.e2e-spec.ts` (a body field). Switching the check off makes all four fail.
  - Suites: 238/238 e2e on SQLite and 238/238 on Postgres.
  - Black-box re-test against the rebuilt app: all three requests now get `400 {"error":"search must not contain a NUL character"}` (or `id …`).

### F-2 (low): parameter and field names like `constructor` or `toString` bypass the closed list
- **Cases:** QA-101 (planned), plus follow-up checks.
- **Steps:**
  - `GET /api/events?constructor=x`. The same happens with `toString`, `hasOwnProperty`, `valueOf`, `isPrototypeOf`, `propertyIsEnumerable`, `toLocaleString`, `__defineGetter__` and `__lookupSetter__`.
  - `POST /api/auth/login` with an extra `"constructor": 1`, `"toString": "x"` or `"valueOf": 1` in the body.
- **Expected:** 400, since unknown names are refused everywhere (D-1, D-86, AC-24). `?foo=1` and `{"foo":1}` do get 400.
- **Actual:** 200. The parameter is ignored, and the scope still applies (17 events). Login issues a token.
- **Cause:** the validation library's whitelist looks up each key in a plain object, so a key that exists on `Object.prototype` counts as known. `StrictValidationPipe` (spec 3) already refuses `__proto__` for the same family of reasons. It does not cover these other names.
- **Why it matters:** today the key is dropped and has no effect. But the "unknown fields are rejected" guarantee has a hole on every DTO, including the `PATCH /api/users/:id` body that spec 4 is adding.
- **Suggested fix:** generalise `StrictValidationPipe` to refuse any own key `k` for which `k in Object.prototype` (this includes `__proto__`), in queries, bodies and route parameters.
- **Regression tests:**
  - e2e: `?constructor=x` and `?toString=x` on `/api/events` → 400.
  - e2e: a login body with `constructor` → 400.
  - Optionally, a unit test on the pipe.
- **Status: fixed** in `92c1e60`.
  - The pipe refuses every own key `k` with `k in Object.prototype`.
  - Regression tests: `constructor`, `toString` and `valueOf` in the AC-24 list of `events.e2e-spec.ts`, and four body field names in `validation.e2e-spec.ts`. Restoring the old `__proto__`-only check makes all seven fail.
  - Black-box re-test: `?constructor=x`, `?toString=x`, `?valueOf=1` and a login body with `constructor` all get `400 {"error":"property … should not exist"}`.

### Notes (no change required)
- **N-1. Permission refusals are not rate limited (QA-128).** A signed-in user with no events permission can send any number of requests. 130 requests gave 130 × 403 and 130 `access.denied` lines, with no 429, because the permission guard runs before the per-user throttler. Unauthenticated requests are not limited either (QA-129; already listed in the spec 3 report). Each refused request is cheap, but it can flood the security log. Worth a sentence in the threat model, or a per-user limit on refusals later.
- **N-2. ETag and 304 (QA-159).** Express sends a weak `ETag`, and answers `If-None-Match` with 304 even with `Cache-Control: no-store`. This is harmless, because browsers do not store the response, so they never send the header. `app.set('etag', false)` would remove the noise.
- **N-3. The `Authorization` header (QA-70 to QA-73):**
  - A lowercase `bearer` is refused (401).
  - Two spaces after `Bearer` are refused (401).
  - A trailing space is accepted, because Node trims header values.
  - With two `Authorization` headers, Node keeps the first.
- **N-4. Case-insensitive paths (QA-65).** `/API/EVENTS` reaches the same route under the same checks: the analyst gets 17 events, and `/Api/Events/evt-002` gets 404. Express routing is case-insensitive; nothing is bypassed.
- **N-5. Length limits count code points, not UTF-16 units (QA-149).** 101 emoji (202 UTF-16 units) passed the 200-character `search` limit. A 200-character search can therefore be up to 800 bytes. That is acceptable, but the API spec should say so.
- **N-6. HEAD (QA-60 to QA-62).** `HEAD` is served like `GET`: it counts toward the same limits, and gives the same 404 headers for foreign and missing ids.
- **N-7. Limits per address (QA-176).** A login counts toward the 20-a-minute auth limit per address, so the first 429 came on the 20th refresh after one login. This is expected under D-63, but the spec 2 AC text reads "21st refresh".

## Unclear in the documents (answered by this run)
The plan's author listed these questions. Each answer below is what the app did, so the documents can state it.

| # | Question | Observed |
|---|---|---|
| U-1 | POST, PUT, PATCH or DELETE on the events routes | `404 Not found` (no route); nothing changed |
| U-2 | `OPTIONS` and `HEAD` | `OPTIONS` → 404 with no CORS headers; `HEAD` behaves as `GET` without a body |
| U-3 | `Authorization` scheme case and spacing | See N-3 |
| U-4 | How length limits count | Code points (N-5) |
| U-5 | NUL and control characters | NUL is accepted today; see F-1 |
| U-6 | Id case sensitivity | Case-sensitive: `EVT-001` → 404 |
| U-7 | Path variants | A trailing slash works; `//events`, `.json`, `/../` and `/./` → 404 `Not found`; case-insensitive paths (N-4) |
| U-8 | ETag and 304 | See N-2 |
| U-9 | Whether 400 and 404 count toward the 120 a minute | They do (QA-117 mixed them); 401 and 403 do not |
| U-10 | `result` of `api.rate_limited` | `denied` |
| U-11 | Loopback `ip` in the log | `::ffff:127.0.0.1` |
| U-12 | `GET /api/events/` | The list (200, 50 for the admin) |
| U-13 | Empty names and pairs in the query | `?=x` → 400; `?&&&` and a trailing `&` → 200 |
| U-14 | A JSON body on `GET` | Ignored (200, scope unchanged); a body over 10 kB → 413 |
| U-15 | AC-30 needs inserted events | Not run here (QA-175), covered by e2e AC-30 |
| U-16 | Tokens across a restart | Still valid when `JWT_SECRET` is unchanged (QA-127) |
| U-17 | `/me` and permissions | `/me` still has no `permissions`; known, for spec 5b |
| U-18 | A role outside the list | The database accepts it; the user gets 403 on events, and `/me` shows the role (QA-96) |

## Not covered
- **QA-175 (the 100-event cap with 120 events).** It needs inserted events, which QA's data rules do not allow. It is covered by e2e AC-30 on both databases.
- **The full plan on Postgres.** Only the findings and the search fixtures (`_`, `\Windows`, `5.1%`, `svchost_update`, prototype names) were re-checked there. They match SQLite, except F-1.
- **The frontend.** There is no UI for events yet (spec 5b).
- **Timing.** No timing measurements of foreign versus missing ids.
- **Several app instances.** Rate limits are per process (known limitation).

## Cases

| ID | Category | Actor | Request or steps | Expected result | Source | Result | Actual |
|---|---|---|---|---|---|---|---|
| QA-01 | happy | admin | `GET /events` | 200, STD headers. A JSON array of 50 events, ids in exactly the ALL50 order. Each event has the 9 keys. No security log line. | AC-8, AC-30, AC-35, D-87 | pass | 200, 50 ids [evt-023,evt-045,evt-011…], order ALL50 |
| QA-02 | happy | analyst | `GET /events` | 200. An array of exactly the N17 ids, in that order. | AC-9 | pass | 200, 17 ids [evt-045,evt-001,evt-027…] |
| QA-03 | happy | viewer | `GET /events` | 200. An array of exactly the V12 ids, in that order. | AC-9 | pass | 200, 12 ids [evt-039,evt-047,evt-029…] |
| QA-04 | happy | admin | `GET /events/evt-001` (usr-002), `/events/evt-002` (usr-001) and `/events/evt-005` (usr-003) | 200 for each, one event object with id equal to the requested id. No log line. | AC-8, AC-35 | pass | 200,200,200 |
| QA-05 | happy | viewer | `GET /events/evt-005` | 200. Body exactly: `{"id":"evt-005","timestamp":"2025-02-17T16:05:22.000Z","severity":"HIGH","title":"S3 bucket policy changed to public access","description":"AWS CloudTrail detected that the bucket policy for s3://penguwave-client-data was modified to allow public read access. The change was made by IAM user 'deploy-bot' from IP 54.231.10.44. This bucket contains customer PII including names, emails, and billing addresses.","assetHostname":"s3://penguwave-client-data","assetIp":"54.231.10.44","sourceIp":"54.231.10.44","tags":["cloud","data-exposure","misconfiguration","s3"]}`. The tags are sorted; the file order is cloud, s3, misconfiguration, data-exposure. | AC-9, AC-33, D-13, D-28, D-87 | pass | 200, body exact |
| QA-06 | happy | analyst | `GET /events/evt-045` | 200. `timestamp` = `2025-02-18T15:25:18.000Z`. `tags` = `["iam","onboarding","routine"]` (the file order is onboarding, iam, routine). No `userId` key. | AC-33, D-87 | pass | 200, 2025-02-18T15:25:18.000Z, ["iam","onboarding","routine"] |
| QA-07 | happy | admin | For 5 ids (evt-023, 004, 042, 005, 001), compare `GET /events/:id` with the matching item from `GET /events` | Deep-equal objects. | AC-34 | pass | all 5 deep-equal |
| QA-08 | happy | each of 3 | `GET /auth/me` | 200 `{id,email,role,status}` with exactly those 4 keys; no `permissions` key. | AC-7, spec 2 AC-43 | pass | 200 id/email/role/status; 200 id/email/role/status; 200 id/email/role/status |
| QA-09 | happy | analyst | `GET /events?severity=HIGH`, `=MEDIUM`, `=LOW` | Arrays: HIGH = [evt-001, 003, 010, 007, 012]; MEDIUM = [027, 021, 017, 030, 014, 024]; LOW = [045, 041, 037, 048, 034, 050]. | AC-16 | pass | [evt-001,evt-003,evt-010,evt-007,evt-012] \| [evt-027,evt-021,evt-017,evt-030,evt-014,evt-024] \| [evt-045,evt-041,evt-037,evt-048,evt-034,evt-050] |
| QA-10 | happy | viewer | `GET /events?severity=HIGH`, `=MEDIUM`, `=LOW` | HIGH = [evt-005, 008]; MEDIUM = [029, 015, 019, 026, 032, 022]; LOW = [039, 047, 035, 043]. | AC-16 | pass | [evt-005,evt-008] \| [evt-029,evt-015,evt-019,evt-026,evt-032,evt-022] \| [evt-039,evt-047,evt-035,evt-043] |
| QA-11 | happy | admin | `GET /events?severity=HIGH&page=1&pageSize=100` | `{items: 12 events, total: 12, page: 1, pageSize: 100}`. Items: evt-011, 001, 006, 002, 009, 004, 003, 005, 010, 007, 012, 008. | AC-16, AC-31 | pass | total 12, 12 ids [evt-011,evt-001,evt-006…] |
| QA-12 | happy | analyst | `GET /events?tag=routine`, then `?tag=routine&page=1` | Plain: [evt-045, 041, 037, 050]. Paged: total 4. Each event's `tags` equal its own tags (e.g. evt-037 → ["backup","database","routine"]). Admin's evt-033 and evt-038 and viewer's evt-035 are absent. | AC-19 | pass | [evt-045,evt-041,evt-037,evt-050], paged total 4, evt-037 tags ["backup","database","routine"] |
| QA-13 | happy | viewer | `GET /events?tag=routine` | [evt-035] only. | AC-19 | pass | [evt-035] |
| QA-14 | happy | admin | `GET /events?tag=routine` | [evt-045, 041, 035, 037, 033, 050, 038] (7). | AC-19 | pass | [evt-045,evt-041,evt-035,evt-037,evt-033,evt-050,evt-038] |
| QA-15 | happy | analyst | `GET /events?search=penguwave.cloud&page=1` | items [evt-045, 041, 010], total 3. The admin gets 12 for the same search; the viewer gets [047, 029]. | AC-16 | pass | analyst [evt-045,evt-041,evt-010] total 3; admin 12; viewer [evt-047,evt-029] |
| QA-16 | happy | admin | `GET /events?search=ransomware`, then `?search=RANSOMWARE`, then `?search=RaNsOmWaRe` | Each returns [evt-004], and the three results are identical. | AC-20 | pass | [evt-004] [evt-004] [evt-004] |
| QA-17 | happy | admin | `?search=Unsigned%20binary` (title), `?search=mimikatz` (description), `?search=aws-iam` (hostname) | [evt-011]; [evt-001]; [evt-006]. | AC-20 | pass | [evt-011] [evt-001] [evt-006] |
| QA-18 | happy | analyst | `GET /events?severity=HIGH&tag=endpoint` | [evt-001, evt-007] (AND). The admin gets [evt-011, 001, 004, 007]. | spec 3 "Filters combine with AND" | pass | [evt-001,evt-007] \| [evt-011,evt-001,evt-004,evt-007] |
| QA-19 | happy | analyst | `GET /events?search=prod-db-01&severity=LOW` | [evt-037]. `?search=prod-db-01` alone gives [evt-017, evt-037]; the admin gets [evt-017, 002, 009, 037]. | AC-16, exploratory | pass | [evt-037] \| [evt-017,evt-037] \| [evt-017,evt-002,evt-009,evt-037] |
| QA-20 | happy | admin | `GET /events?page=2` | Exactly 4 keys: `{items, total: 50, page: 2, pageSize: 20}`. Items are positions 21-40 of ALL50: evt-037 … evt-007. | AC-31 | pass | keys items,total,page,pageSize, total 50, 20 ids [evt-037,evt-049,evt-025…] |
| QA-21 | happy | admin | `GET /events?pageSize=5` | `{items:[evt-023,045,011,001,027], total:50, page:1, pageSize:5}`. | AC-31 | pass | [evt-023,evt-045,evt-011,evt-001,evt-027] p1/5 |
| QA-22 | happy | admin | `GET /events?page=3` | 10 items: evt-032, 022, 012, 028, 008, 018, 024, 038, 046, 042. total 50. | AC-31, D-87 | pass | 10 ids [evt-032,evt-022,evt-012…] |
| QA-23 | flow | analyst | `?pageSize=5` with `page=1`, 2, 3, 4 | Page 1: [045, 001, 027, 021, 017]. Page 2: [041, 037, 003, 030, 014]. Page 3: [048, 010, 034, 050, 007]. Page 4: [012, 024]. total = 17 on every page; no id is repeated or missing. | AC-18 | pass | 17 ids, totals 17,17,17,17 |
| QA-24 | edge | analyst | `?page=5&pageSize=5` | 200 `{items:[], total:17, page:5, pageSize:5}`. | AC-32 | pass | 200 {"items":[],"total":17,"page":5,"pageSize":5} |
| QA-25 | edge | admin | `?page=99&pageSize=10` | 200 `{items:[], total:50, page:99, pageSize:10}`. | AC-32 | pass | 200 {"items":[],"total":50,"page":99,"pageSize":10} |
| QA-26 | edge | admin | `?page=10000&pageSize=100` | 200 `{items:[], total:50, page:10000, pageSize:100}`. | AC-28 | pass | 200 {"items":[],"total":50,"page":10000,"pageSize":100} |
| QA-27 | edge | viewer | `?pageSize=100` | 200, 12 items in the V12 order, total 12, page 1. | AC-28, AC-31 | pass | 12 ids [evt-039,evt-047,evt-029…] total 12 |
| QA-28 | edge | admin | `?page=1&pageSize=1` | 1 item, evt-023; total 50. | D-86 | pass | [evt-023] total 50 |
| QA-29 | edge | admin | `GET /events?` (empty query string) | Same as QA-01: a plain array of 50. | exploratory | pass | 200, array true 50 |
| QA-30 | edge | admin | `GET /events?page=1` vs `GET /events` | Paged object vs plain array: the shape switches on the presence of a parameter. | D-86 | pass | paged object vs array |
| QA-31 | unhappy | none | `GET /events` without an Authorization header | AR, STD headers. No log line (a missing token is not logged, D-70). | AC-11, D-70 | pass | 401 {"error":"Authentication required"}, 0 log lines |
| QA-32 | unhappy | none | `GET /events/evt-001` without a token | AR. No `events.not_found` line. | AC-11 | pass | 401 {"error":"Authentication required"} |
| QA-33 | unhappy | analyst | `GET /events/evt-002` (admin's) and `/events/evt-005` (viewer's) | NF for each. | AC-10 | pass | 404 {"error":"Event not found"}; 404 |
| QA-34 | abuse | analyst | Compare the full responses (status, body, `Content-Type`, `Content-Length`, header names) of `/events/evt-002` (foreign) and `/events/evt-999` (missing) | Identical except for `Date`. | AC-10, D-5 | pass | status, body and all headers except Date identical |
| QA-35 | abuse | viewer | `/events/evt-001` (analyst's), `/events/evt-023` (admin's), `/events/evt-000` | NF ×3, identical. | AC-10 | pass | 404,404,404 |
| QA-36 | unhappy | analyst | Log check for QA-34 | Two `events.not_found` lines: `actorId:"usr-002"`, `targetId` `"evt-002"` and `"evt-999"`, `result:"denied"`, the same `ip`. They differ only in `targetId` and `time`. Neither contains a title or description. | AC-35, AC-36, D-79 | pass | 2 lines: evt-002/denied/::ffff:127.0.0.1, evt-999/denied/::ffff:127.0.0.1 |
| QA-37 | abuse | analyst | Enumerate `/events/evt-001` … `/events/evt-050` (50 requests, fresh budget) | 200 for exactly the 17 N17 ids. NF for the other 33, with identical bodies. 33 `events.not_found` lines with actorId usr-002. | AC-10, D-79, threat model "Access beyond your role" | pass | 17 × 200 (= N17: true), 33 NF, 33 log lines  |
| QA-38 | abuse | analyst | `GET /events/EVT-001` (an own event, upper case) | NF. Ids are opaque and case-sensitive. See Unclear U-6. | exploratory | pass | 404 {"error":"Event not found"} — ids are case-sensitive (U-6) |
| QA-39 | abuse | analyst | `GET /events/EVT-002` and `/events/Evt-002` (foreign, case variants) | NF. Must never be 200. | exploratory, AC-10 | pass | 404,404 |
| QA-40 | abuse | analyst | `GET /events/evt-002%20`, `/events/%20evt-002`, `/events/evt-002%09` | NF (no trimming). | exploratory | pass | 404,404,404 |
| QA-41 | edge | analyst | `GET /events/evt-001/` (trailing slash, own) | 200 with evt-001. Express non-strict routing; acceptable alternative GNF. Must not change visibility. | exploratory | pass | 200 {"id":"evt-001","timestamp":"2025-02-18T14:32:01.000Z","severity":"HIGH","title":"Suspicio… |
| QA-42 | abuse | analyst | `GET /events/evt-002/` (trailing slash, foreign) | NF (or GNF). Never 200. | exploratory | pass | 404 {"error":"Event not found"} |
| QA-43 | abuse | analyst | `GET /events/evt%2D002` (encoded `-`) | NF. It decodes to the foreign id evt-002 and must not bypass the check. | exploratory | pass | 404 {"error":"Event not found"} |
| QA-44 | abuse | analyst | `GET /events/evt%2D001` (encoded, own) | 200 evt-001 (decoded id). | exploratory | pass | 200 evt-001 |
| QA-45 | abuse | analyst | `GET /events/..%2Fauth%2Fme` and `/events/..%2F..%2Fevents` | NF (an id of ≤64 chars). Must not return `/me` data or a list. Log `targetId` = the decoded string. | exploratory | pass | 404,404; logged targetIds ["../auth/me","../../events"] |
| QA-46 | abuse | analyst | `curl --path-as-is /api/events/../auth/me` and `/api/events/./evt-001` | Either GNF, or the normalized route's normal result under that route's own authorization. Never another user's data. | exploratory | pass | ../auth/me → 404 {"error":"Not found"}; ./evt-001 → 404 {"error":"Not found"} — raw path sent, no client normalisation |
| QA-47 | abuse | analyst | `GET /events/evt-002%00` and `/events/%00` | NF (or E400). Never 200 or 500. The log line is valid one-line JSON. | exploratory | pass | 404 {"error":"Event not found"}; 404 {"error":"Event not found"}; 2 new log lines, all JSON: true |
| QA-48 | abuse | analyst | `GET /events/evt-002'%20OR%20'1'%3D'1` | NF. The events table still has 50 rows (check the DB). | AC-22, threat model "Injection" | pass | 404 {"error":"Event not found"}; events rows 50 |
| QA-49 | abuse | analyst | `GET /events/%25` and `/events/evt-00_` and `/events/evt-00%25` | NF for each. The by-id lookup is an exact match, so wildcards have no effect. | exploratory, D-85 | pass | 404,404,404 |
| QA-50 | abuse | analyst | `GET /events/evt-1%0A%7B%22event%22%3A%22auth.login%22%7D` (newline plus fake JSON) | NF. Exactly one log line, with `\n` escaped inside `targetId`. No forged second line. | D-21, spec 1 AC-23 | pass | 404; 1 new raw log line(s); forged auth.login line: false |
| QA-51 | edge | admin | `GET /events/<64 × 'a'>` | NF, with an `events.not_found` line whose targetId is the 64-char id. | AC-29 | pass | 404 {"error":"Event not found"} |
| QA-52 | unhappy | admin | `GET /events/<65 × 'a'>` | E400. No security log line. | AC-29, D-79 | pass | 400 {"error":"id must be shorter than or equal to 64 characters"}; 0 log lines |
| QA-53 | edge | admin | `GET /events/%20` (a single space) | NF (1 character is valid). | D-86 | pass | 404 {"error":"Event not found"} |
| QA-54 | edge | admin | `GET /events/` (empty id) | Matches the list route: 200 with a 50-array, or GNF. Never 500. | exploratory | pass | 200 array 50 |
| QA-55 | edge | admin | `GET /events/<64 × 'é' percent-encoded>` | NF or E400. Record which one: characters vs bytes is unclear (U-4). | exploratory | pass | 404 {"error":"Event not found"} (64 × é = 64 characters, 128 bytes) |
| QA-56 | edge | admin | `GET /events/evt-001/extra` | GNF. | spec 1 AC-14 | pass | 404 {"error":"Not found"} |
| QA-57 | unhappy | analyst | `POST /events` with body `{}`, and `Content-Type: application/json` | GNF, or 401/405. No event is created, and `GET /events` still returns 17. See U-1. | spec 2 AC-45 analog, exploratory | pass | 404 {"error":"Not found"}; list still 17 — U-1: actual answer recorded |
| QA-58 | unhappy | analyst | `PUT`, `PATCH` and `DELETE /events/evt-001` with a token | GNF (no such route). Afterwards evt-001 still exists and is unchanged (DB check). | exploratory | pass | 404 {"error":"Not found"}; 404 {"error":"Not found"}; 404 {"error":"Not found"} |
| QA-59 | unhappy | admin | `DELETE /events/evt-002` | GNF. evt-002 still exists. | exploratory | pass | 404 {"error":"Not found"} |
| QA-60 | edge | analyst | `HEAD /events` with a token | 200 with an empty body and the STD headers. It counts as an events request (see QA-117). | exploratory | pass | 200, body 0 bytes, content-length 9097 |
| QA-61 | unhappy | none | `HEAD /events` without a token | 401 with no body. | exploratory | pass | 401 |
| QA-62 | abuse | analyst | `HEAD /events/evt-002` (foreign) vs `HEAD /events/evt-999` | Both 404 with the same headers, including Content-Length. | AC-10 | pass | 404/404, headers identical |
| QA-63 | edge | none | `OPTIONS /events` with `Origin: https://evil.example` and `Access-Control-Request-Method: GET` | No `Access-Control-Allow-Origin` and no event data. Status 200 (with `Allow`) or 404. See U-2. | spec 1 AC-22, D-10 | pass | 404, allow=-, ACAO=none, body {"error":"Not found"} — U-2 |
| QA-64 | abuse | analyst | `POST /events` with header `X-HTTP-Method-Override: GET` | GNF. No list is returned. | exploratory | pass | 404 {"error":"Not found"} |
| QA-65 | abuse | analyst | `GET /API/EVENTS` and `GET /Api/Events/evt-002` | Either GNF, or the same auth and scope as lowercase (17 events; NF for the foreign id). Never unauthenticated access. | exploratory | pass | /API/EVENTS → 200 17 events; /Api/Events/evt-002 → 404 {"error":"Event not found"} |
| QA-66 | abuse | none | `GET /API/EVENTS` without a token | AR or GNF. Never 200. | exploratory | pass | 401 {"error":"Authentication required"} |
| QA-67 | edge | analyst | `GET /api//events`, `GET /api/events.json` | GNF. | exploratory | pass | //events → 404 {"error":"Not found"}; events.json → 404 {"error":"Not found"} |
| QA-68 | unhappy | analyst | `Authorization: Basic <base64>` | AR. | spec 2 AC-31 | pass | 401 {"error":"Authentication required"} |
| QA-69 | unhappy | analyst | `Authorization: Bearer` (no token), `Authorization: Bearer abc` | AR. | spec 2 AC-31 | pass | 401,401 |
| QA-70 | edge | analyst | `Authorization: bearer <T_N>` (lowercase scheme) | Record the result: AR (strict) or 200. See U-3. | spec 2 guard step 2, exploratory | pass | lowercase scheme → 401 — U-3 recorded |
| QA-71 | edge | analyst | `Authorization: Bearer  <T_N>` (two spaces) and `Bearer <T_N> ` (trailing space) | Record the result: AR or 200. Not documented. | exploratory | pass | two spaces → 401; trailing space → 200 — recorded |
| QA-72 | abuse | analyst | `Authorization: <T_N>` (raw token, no scheme) | AR. | spec 2 guard step 2 | pass | 401 {"error":"Authentication required"} |
| QA-73 | abuse | analyst | Two Authorization headers: the first `Bearer <T_N>`, the second `Bearer <T_A>` (and then the reverse order) | Never 50 events through the analyst's first header. Either AR or the result of the first header (Node drops duplicate `authorization`). Record which. | exploratory | pass | analyst first → 17 events; admin first → 50 events |
| QA-74 | abuse | none | `GET /events?access_token=<T_N>` (no header) | AR (the guard runs before validation). With a valid header plus that parameter → E400 (unknown parameter). | D-86, spec 2 | pass | no header → 401; with header → 400 {"error":"property access_token should not exist"} |
| QA-75 | abuse | none | `GET /events` with only `Cookie: __Secure-refresh_token=<C_N>` | AR (a cookie does not authenticate the API). | D-3, D-66 | pass | 401 {"error":"Authentication required"} |
| QA-76 | abuse | none | `Authorization: Bearer <C_N>` (refresh token used as the access token) | AR. `auth.token_rejected` logged (failure). | spec 2 AC-31/32 | pass | 401, token_rejected logged true |
| QA-77 | abuse | none | Token with `alg:none`, sub `usr-001` and a live `sid` copied from T_N, no signature, on `GET /events` | AR. `auth.token_rejected` logged. | spec 2 AC-33 | pass | 401, logged true |
| QA-78 | abuse | analyst | T_N with the payload changed to `sub:"usr-001"` and the original signature, on `GET /events` | AR, logged. Must never return 50 or A21. | spec 2 AC-35 | pass | 401, logged true |
| QA-79 | abuse | analyst | T_N with an added `"permissions":["events:read:all"]` or `"role":"admin"` claim, re-encoded with the original signature | AR, logged. | spec 2 AC-35, D-82 | pass | 401/401, logged true/true |
| QA-80 | abuse | none | An HS256 token signed with a random secret | AR, `auth.token_rejected`. | spec 2 AC-32 | pass | 401, logged true |
| QA-81 | unhappy | analyst | Wait 16 minutes after login, then `GET /events` with T_N (optional, slow) | AR. No log line (expiry is not logged). | spec 2 AC-37, D-70 | pass | 16 min after login: 401 {"error":"Authentication required"}; log lines 0 |
| QA-82 | unhappy | analyst | Login. In the DB set usr-002 `status='disabled'`. `GET /events` and `/events/evt-001` with T_N | AR on both. Restore the status afterwards. | AC-11 | pass | 401,401 |
| QA-83 | unhappy | viewer | Login. Delete usr-003 in the DB. `GET /events` and `/events/evt-005` with T_V | AR on both. | AC-11 | pass | 401,401 |
| QA-84 | flow | admin, viewer | After QA-83 (viewer deleted), the admin calls `GET /events` and `GET /events/evt-005` | 50 events, and evt-005 → 200. Events survive user deletion. Re-seed or restore afterwards (restart re-inserts usr-003 with a new password; insert-only seed, D-26). | D-20, AC-4 | pass | admin list 50, evt-005 200 |
| QA-85 | unhappy | disabled | `POST /auth/login` as disabled@penguwave.io | 401 `{"error":"Invalid email or password"}`, no cookie. | spec 2 AC-8 | pass | 401 {"error":"Invalid email or password"} |
| QA-86 | edge | disabled→active | In the DB set usr-004 `status='active'` (role analyst). Log in. Call `GET /events`, `?page=1` and `/events/evt-001` | `[]`; `{items:[],total:0,page:1,pageSize:20}`; NF. The user has `events:read:own` and owns 0 events. Restore the status afterwards. | D-19, D-84 | pass | 200 []; 200 {"items":[],"total":0,"page":1,"pageSize":20}; 404 {"error":"Event not found"} |
| QA-87 | unhappy | viewer | Delete the viewer's rows from `role_permissions`. `GET /events`, `GET /events/evt-005`, `GET /auth/me` | FB, FB, 200. Two `access.denied` lines: `actorId:"usr-003"`, `targetId` `"GET /api/events"` and `"GET /api/events/:id"` (the template, not the id), `result:"denied"`. Restore the rows afterwards. | AC-12, D-79 | pass | 403,403,/me 200; log ["GET /api/events","GET /api/events/:id"] |
| QA-88 | unhappy | analyst | With the viewer's rows removed (as in QA-87), the analyst calls `GET /events` | 200 with N17. The analyst is unaffected; only the `viewer` role changed. | AC-12, D-8 | pass | 17 ids [evt-045,evt-001,evt-027…] |
| QA-89 | flow | analyst, admin | Same tokens. Set usr-002 role → `admin`; analyst `GET /events`. Set usr-001 role → `analyst`; admin `GET /events`. | Analyst: 50 (ALL50). Admin: the A21 list. No new login. `/me` reflects the new roles. Restore afterwards. | AC-13, D-82 | pass | analyst-as-admin 50, admin-as-analyst 21 ids [evt-023,evt-011,evt-006…] (A21 true), /me admin/analyst |
| QA-90 | flow | viewer | Insert (`viewer`, `events:read:all`) into `role_permissions`. `GET /events` with the same T_V | 50. Delete the row afterwards → the next request gives V12. | AC-13 | pass | 50 then 12 |
| QA-91 | unhappy | viewer | Replace the viewer's rows with only (`viewer`, `events:read:any`) | FB on both routes; access.denied logged. | AC-14, D-82 | pass | 403,403 |
| QA-92 | abuse | viewer | Viewer's only permission row is `EVENTS:READ:ALL`, then ` events:read:all` (leading space), then `events:read:all ` | FB each time. Unknown strings are ignored and never grant access. | AC-14, D-82 | pass | 403,403,403 |
| QA-93 | unhappy | admin | Delete (`admin`, `events:read:all`); admin keeps `users:manage` | FB on both events routes; `/me` 200. | D-6, D-77 | pass | 403,403,200 |
| QA-94 | edge | admin | Delete admin's `events:read:all` and add (`admin`, `events:read:own`) | 200 with exactly A21 (own scope). evt-001 → NF. | AC-15 (both/own), D-84 | pass | 21 ids [evt-023,evt-011,evt-006…] (A21 true), evt-001 404 |
| QA-95 | edge | viewer | Viewer holds both `events:read:own` and `events:read:all` | 50 (all wins). | AC-15 | pass | 50 |
| QA-96 | edge | analyst | In the DB set usr-002 `role='superuser'` (a role with no rows) | FB on events; `/me` 200 (role `superuser` reflected). Restore afterwards. | D-82, exploratory | pass | events 403; /me 200 {"id":"usr-002","email":"analyst@penguwave.io","role":"superuser","status":"active"} — U-18 recorded |
| QA-97 | edge | viewer | Viewer rows removed. Send `GET /events?foo=1` and `GET /events/<65 chars>` | FB on both (the permission guard runs before validation). access.denied logged. | exploratory, spec 3 guard order | pass | 403,403 |
| QA-98 | edge | none | No token: `GET /events?foo=1` and `GET /events/<65 chars>` | AR, not 400 (authentication first). | exploratory | pass | 401, 401 |
| QA-99 | edge | analyst | `GET /events/evt-001` → delete the (`analyst`, `events:read:own`) row → `GET /events/evt-001` again with the same token | First 200, second FB: the change applies on the next request. Restore the row afterwards. | AC-13, D-82 | pass | 200 then 403 |
| QA-100 | unhappy | analyst | `GET /events?foo=1`, `?a[b]=1`, `?a[]=1`, `?__proto__=x` | E400 for each. No security log line. | AC-24, D-79 | pass | 400,400,400,400 |
| QA-101 | abuse | analyst | `?constructor=x`, `?toString=x`, `?hasOwnProperty=x`, `?__proto__[userId]=usr-001`, `?constructor[prototype][x]=1` | E400 for each. Never 200, never 500. A following normal `GET /events` still gives 17. | exploratory, AC-24 | fail (F-2) | 200,200,200,400,400; then list 17 |
| QA-102 | unhappy | analyst | `?severity=HIGH&foo=1` (unknown mixed with valid) | E400. | AC-24 | pass | 400 |
| QA-103 | unhappy | analyst | `?userId=usr-001`, `?owner=usr-001`, `?scope=all` | E400. Scope cannot be widened by a parameter. | AC-24, threat model "Access beyond your role" | pass | 400,400,400 |
| QA-104 | unhappy | analyst | Each of `severity`, `search`, `tag`, `page`, `pageSize` repeated, e.g. `?severity=HIGH&severity=LOW`, `?page=1&page=2` | E400 ×5. | AC-25 | pass | 400,400,400,400,400 |
| QA-105 | abuse | analyst | `?search[]=x`, `?search[0]=x`, `?search%5B%5D=x`, `?page[]=1` | E400 for each. | AC-24/25, D-86 | pass | 400,400,400,400 |
| QA-106 | unhappy | analyst | Each parameter empty: `?severity=`, `?search=`, `?tag=`, `?page=`, `?pageSize=`; and a bare `?severity` | E400 ×6. | AC-26 | pass | 400,400,400,400,400,400 |
| QA-107 | unhappy | analyst | `?severity=high`, `=CRITICAL`, `=High`, `=HIGH%20`, `=HIGH%00`, `=%20HIGH` | E400 for each. | AC-27 | pass | 400,400,400,400,400,400 |
| QA-108 | edge | analyst | `?severity=%48IGH` (encoded H) | 200, equal to `?severity=HIGH` (5 events). | exploratory | pass | 200 5 |
| QA-109 | unhappy | analyst | `?tag=Malware`, `?tag=a%20b`, `?tag=a_b`, `?tag=a.b`, `?tag=<51 × 'a'>`, `?tag=%C3%A9` (é), `?tag=a%00` | E400 for each. | AC-27, D-86 | pass | 400,400,400,400,400,400,400 |
| QA-110 | edge | analyst | `?tag=<50 × 'a'>`, `?tag=a`, `?tag=-`, `?tag=0` | 200 `[]` each (valid format, no match). | D-86 | pass | 200,200,200,200 |
| QA-111 | unhappy | analyst | `page` and `pageSize` each set to: `0`, `-1`, `1.5`, `1e2`, `01`, `%20`, `abc`, `+1`, `0x1`, `１` (full-width), `1%00` | E400 for every value (22 requests). | AC-28 | pass | 22/22 E400; others  |
| QA-112 | unhappy | analyst | `?page=10001`, `?pageSize=101`, `?page=99999999999999999999`, `?pageSize=9007199254740993` | E400 for each. | AC-28 | pass | 400,400,400,400 |
| QA-113 | edge | analyst | `?page=%31` (encoded 1) | 200 `{…, page:1, pageSize:20, total:17}`. | exploratory | pass | 200 {"items":[{"id":"evt-045","timestamp":"2025-02-18T15:25:18.000Z","severity":"LOW","title":… |
| QA-114 | edge | analyst | `?page=10000` alone; `?pageSize=100` alone | 200 `{items:[], total:17, page:10000, pageSize:20}`; 200 `{items: N17, total:17, page:1, pageSize:100}`. | AC-28, D-86 | pass | 200 {"items":[],"total":17,"page":10000,"pageSize":20}; 200 17 |
| QA-115 | abuse | analyst | `?=x`, `?&&&`, `?severity=HIGH&` | `?=x` → E400 (an empty name is not in the list); `?&&&` and the trailing `&` → 200 (no parameter). Record the actual result. | exploratory | pass | ?=x → 400; ?&&& → 200; trailing & → 200 — recorded |
| QA-116 | edge | analyst | Unicode parameter name `?sévérité=HIGH`, and `?Severity=HIGH` | E400 (unknown name; names are case-sensitive). | D-86 | pass | 400,400 |
| QA-117 | abuse | analyst | Fresh budget. 120 requests mixing `GET /events`, `GET /events/evt-001`, a 404 id and an invalid-parameter request, then the 121st `GET /events` | Requests 1-120 return their normal statuses. The 121st → TMR with STD headers. One `api.rate_limited` line: `actorId:"usr-002"`, `result` failure/denied. | AC-37, D-80 | pass | requests 1-120 blocked: []; 121st 429 {"error":"Too many requests"} Retry-After 60; 1 api.rate_limited (usr-002/denied/::ffff:127.0.0.1) |
| QA-118 | abuse | analyst | While blocked: `GET /events/evt-001` | TMR (the budget is shared by both routes). | AC-37 | pass | 429 {"error":"Too many requests"} |
| QA-119 | abuse | analyst | While blocked: `GET /auth/me` | 200 (`/me` is not limited). | AC-37, D-80 | pass | 200 |
| QA-120 | abuse | viewer | While the analyst is blocked: viewer `GET /events` | 200 V12 (another user is unaffected). | AC-37 | pass | 200 12 |
| QA-121 | abuse | analyst | While blocked: `POST /auth/refresh` with C_N (same-origin), then `GET /events` with the new token | Refresh 200; events still TMR (the key is the user, not the token). | D-80, exploratory | pass | refresh 200; events 429 |
| QA-122 | abuse | analyst | While blocked: log in again from the same IP (a new session) and `GET /events` | Login 200 (separate limits); events TMR. | D-80, D-63 | pass | login 200; events 429 |
| QA-123 | abuse | analyst | Restart with `TRUST_PROXY=loopback`. Fresh. 120 requests, each with a different `X-Forwarded-For`; then the 121st with a new XFF | TMR "from any IP". The `api.rate_limited` line `ip` = the 121st request's XFF value. | AC-37, D-69, spec 2 AC-49 | pass | 120 from different IPs ok; 121st 429; log ip 10.99.99.99 |
| QA-124 | abuse | analyst | Without `TRUST_PROXY`: `GET /events/evt-999` with `X-Forwarded-For: 1.2.3.4` | NF. The `events.not_found` line has `ip` = loopback, not 1.2.3.4. | spec 2 AC-49, D-69 | pass | 429; logged ip ::ffff:127.0.0.1 — sent while blocked: the api.rate_limited line carries the ip |
| QA-125 | abuse | analyst | With `TRUST_PROXY=loopback`: `GET /events/evt-999` with `X-Forwarded-For: 1.2.3.4` | The log `ip` is "1.2.3.4". | D-69 | pass | logged ip 1.2.3.4 |
| QA-126 | edge | analyst | After the 429, wait `Retry-After` seconds, then `GET /events` | 200 with N17. | D-80 | pass | after 61s: 200 17 |
| QA-127 | edge | analyst | Restart the app during a block (same JWT secret), then `GET /events` with T_N | 200 (in-memory counters reset; the token is still valid while its session is live). Record it if the token is rejected after restart. | spec 3 report "Known limitations" | pass | blocked 429; after restart 200 17 (same token) |
| QA-128 | abuse | viewer | Viewer rows removed. 130 × `GET /events` | All FB. No 429 (the permission guard runs before the throttler). 130 `access.denied` lines. | spec 3 Rate limit ("after the global guards"), exploratory | pass | {"403":130}; 130 access.denied lines |
| QA-129 | abuse | none | 200 × `GET /events` with no token | All AR, no 429 (unauthenticated requests are not limited, a known limitation). No log lines. | spec 3 report "Still open" | pass | {"401":200}; 0 log lines — unauthenticated requests are not limited (known limitation) |
| QA-130 | abuse | analyst | `?search=%27%20OR%20%271%27%3D%271` (`' OR '1'='1`) and `?search=%22%3B%20DROP%20TABLE%20events%3B%20--` | 200 `[]` for each. The DB still has 50 events and the `events` table exists. | AC-22 | pass | 200 []; 200 []; rows 50 |
| QA-131 | abuse | analyst | `?search=%25'%20OR%20userId%20LIKE%20'%25` and `?search=')%20OR%201%3D1%20--` | 200 `[]` for each. Never any non-N17 id. | AC-22, threat model "Injection" | pass | 200 []; 200 [] |
| QA-132 | abuse | admin | `?search=5.1%25` (`5.1%`) and `?search=1%25` | [evt-040]; [evt-040]. | AC-21 | pass | [evt-040] [evt-040] |
| QA-133 | abuse | admin | `?search=svchost_update`, `?search=svchost%25update`, `?search=svchost%20update`, `?search=svchost+update` | [evt-011, evt-004]; []; []; [] (`+` decodes to a space). | AC-21, exploratory (`+`) | pass | [evt-011,evt-004] [] [] [] |
| QA-134 | edge | admin | `?search=svchost%2Bupdate` (a literal `+`) | []. | exploratory | pass | [] |
| QA-135 | abuse | admin | `?search=%5CWindows` (`\Windows`) and `?search=%5C` (`\`) and `?search=%5C%5Cprod-file-01` | [evt-011]; [evt-011, evt-025]; [evt-025]. | AC-21 | pass | [evt-011] [evt-011,evt-025] [evt-025] |
| QA-136 | abuse | admin | `?search=_` and `?search=%25` (`%` alone) | `_` → [evt-023, 011, 009, 004]; `%` → [evt-047, evt-040]. Never all 50. | AC-21 | pass | [evt-023,evt-011,evt-009,evt-004] [evt-047,evt-040] |
| QA-137 | abuse | viewer | `?search=%25` | [evt-047] only (91.6% in the viewer's own event). Not evt-040. | AC-16, AC-21 | pass | [evt-047] |
| QA-138 | abuse | analyst | `?search=%25`, `?search=_`, `?search=%5C` | `[]` for each (the analyst's events contain none of them). | AC-16, AC-21 | pass | [] [] [] |
| QA-139 | abuse | analyst | `?search=ransomware&page=1` and `?tag=ransomware&page=1` (admin-only matches) | `{items:[],total:0,page:1,pageSize:20}` for both; plain mode gives `[]`. Admin: [evt-004]. | AC-17 | pass | {"items":[],"total":0,"page":1,"pageSize":20} \| {"items":[],"total":0,"page":1,"pageSize":20} \| [] \| [{"id":"evt-004","timestamp":"2025-02-18T03:22:10. |
| QA-140 | abuse | analyst | For every admin-only tag (e.g. `ssh`, `malware`, `phishing`, `privilege-escalation`, `insider-threat`): `?tag=<t>&page=1` | total 0 each. Rate-limit aware: at most 30 requests. | AC-17, D-84 | pass | 35 admin-only tags, 30 checked, totals all 0: true |
| QA-141 | abuse | analyst | `?tag=network&pageSize=1` vs the viewer's view | Analyst total 5 ([evt-027, 003, 014, 048, 012]); viewer total 2 ([015, 019]); admin total 7. Totals never include other owners. | AC-16, AC-19 | pass | totals 5,2,7; analyst [evt-027,evt-003,evt-014,evt-048,evt-012]; viewer [evt-015,evt-019] |
| QA-142 | abuse | viewer | `?search=c02zr3xxmd6t` (lower case of hostname `C02ZR3XXMD6T`) | [evt-035]. The analyst gets []. | AC-20, AC-16 | pass | [evt-035] [] |
| QA-143 | edge | analyst | `?search=%20mimikatz` (leading space) and `?search=mimikatz%20` | `[]` and `[]` (not trimmed; `?search=mimikatz` → [evt-001]). | D-85 | pass | [] [] [evt-001] |
| QA-144 | edge | analyst | `?search=%20` (one space) | 200, all 17 (every event has a space). | D-85, AC-23 | pass | 17 ids [evt-045,evt-001,evt-027…] |
| QA-145 | edge | viewer | `?search=%E2%80%94` (em dash —) | [evt-039, 047, 029, 043, 019]. | exploratory, D-85 | pass | [evt-039,evt-047,evt-029,evt-043,evt-019] |
| QA-146 | edge | analyst | `?search=%E2%86%92` (→) | [evt-030]; viewer → []. | exploratory | pass | [evt-030] [] |
| QA-147 | edge | admin | `?search=<200 × 'a'>` | 200 `[]`. | AC-23 | pass | 200 [] |
| QA-148 | unhappy | admin | `?search=<201 × 'a'>` | E400. | AC-23 | pass | 400 {"error":"search must be shorter than or equal to 200 characters"} |
| QA-149 | edge | admin | `?search=<200 × 'é'>` (400 UTF-8 bytes) and `?search=<100 × '😀'>` (200 UTF-16 units) and `<101 × '😀'>` | Record the results: é×200 should be 200; the emoji cases show whether length counts code units or code points (U-4). | exploratory | pass | é×200 → 200; 😀×100 (200 UTF-16 units) → 200; 😀×101 → 200 — U-4: length counts UTF-16 units if 😀×101 is 400 |
| QA-150 | edge | admin | `?search=RANSOMWARE` vs `?search=ＲＡＮＳＯＭＷＡＲＥ` (full width) | [evt-004] vs [] (no Unicode folding). | D-85 | pass | [evt-004] [] |
| QA-151 | abuse | analyst | `?search=%00` and `?search=evt%00` | 200 `[]` (or E400; record which). Never 500. | exploratory, U-5 | fail (F-1) | 200 [{"id":"evt-045","timestamp":"2025-02-18T15:25:18.000Z","severity":"LOW","title":"New user…; 200 [] — U-5 recorded |
| QA-152 | abuse | analyst | `?search=<10,000 chars>` | E400 (over 200). No 500. | AC-23, exploratory | pass | 400 {"error":"search must be shorter than or equal to 200 characters"} |
| QA-153 | abuse | analyst | A query string of about 20 kB (a long `search`), then about 100 kB | 400, 414 or 431. No 500, no stack, the process stays up, and a following request → 200. | exploratory | pass | 431 ; ECONNRESET ; next request 200 |
| QA-154 | abuse | analyst | `?search=%3Cscript%3Ealert(1)%3C%2Fscript%3E` | 200 `[]`, `Content-Type: application/json`, no reflection in HTML. | D-18, exploratory | pass | 200 [] application/json; charset=utf-8 |
| QA-155 | abuse | analyst | `GET /events` with JSON body `{"userId":"usr-001","scope":"all"}` (Content-Type json) | 200 with N17. The body is ignored and cannot widen the scope; or E400. Record which. | exploratory | pass | 200 17 ids [evt-045,evt-001,evt-027…] — body on GET recorded |
| QA-156 | abuse | analyst | `GET /events` with a JSON body over 10 kB | 413 `{"error":"Payload too large"}` or the body is ignored. Never 500. | D-27 | pass | 413 {"error":"Payload too large"} |
| QA-157 | edge | analyst | `Accept: text/html` and `Accept: application/xml` on `GET /events` | 200 JSON with `Content-Type: application/json`. | exploratory | pass | 200 application/json; charset=utf-8; 200 application/json; charset=utf-8 |
| QA-158 | edge | admin | Check STD headers on 200 list, 200 by id, 400, 401, 403, 404 (NF) and 429 events responses | Every one: `Cache-Control: no-store`, `nosniff`, CSP, no `X-Powered-By`, JSON content type. | spec 1 AC-21, AC-38 | pass | 1280 responses (statuses 0,200,304,400,401,403,404,413,429,431); 0 missing a standard header |
| QA-159 | edge | analyst | `GET /events` twice; second time with `If-None-Match: <ETag from first>` if an ETag was sent | Record whether an ETag or 304 appears. The response must carry `Cache-Control: no-store` either way. | exploratory, U-8 | pass | ETag sent; If-None-Match → 304; cache-control no-store/no-store — U-8 recorded |
| QA-160 | edge | admin | Every error response collected in this run | Body keys exactly `["error"]`, string value. No `userId`, `passwordHash`, `tokenHash`, `stack` anywhere. | AC-38 | pass | 603 error bodies; 2 bad: 400 {"error":"property __proto__[userId] should not exist"}; 400 {"error":"property userId should not exist"} — both are validation messages echoing the parameter name the client sent (`?userId=`), not data; no stack, hash or owner id in any body |
| QA-161 | edge | admin | Scan every list and by-id response collected | No key `userId` at any depth; each event has exactly 9 keys; every `tags` array is sorted; timestamps match `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$`. | AC-33, D-13 | pass | 8082 event objects; 0 with wrong keys, unsorted tags or timestamp; userId anywhere: false |
| QA-162 | edge | admin | Scan the full stdout log after the run | No password, token, cookie value or hash. No title or description of a refused event (e.g. "Ransomware indicator" from analyst probes). | AC-36 | pass | searched 89 tokens/cookies, 4 passwords, 4 hashes, 34 refused titles: none found |
| QA-163 | edge | analyst | Successful list and by-id reads, and every 400 | No security log lines for them. | AC-35, D-79 | pass | 0 events/access/api lines during 107 successful reads; 0 events/access/api lines during the validation group (all 400 or 200) — happy group |
| QA-164 | flow | analyst | Login → `GET /events` (17) → `POST /auth/refresh` (C_N) → `GET /events` with the new token (17) → `POST /auth/logout` → `GET /events` with both old access tokens → `POST /auth/refresh` with the old cookie | 200, 200, 200, 200 `{"message":"Logged out"}`, AR on both tokens, AR on refresh (cookie cleared). One `auth.logout` line. | spec 2 AC-17/28, D-64 | pass | 200,200,200,200,401,401,401; 1 auth.logout line |
| QA-165 | flow | analyst | Two logins (sessions S1, S2). Log out S1. `GET /events` with the S2 token, then with the S1 token | S2 → 200 17; S1 → AR. | D-61, D-64 | pass | S2 200, S1 401 |
| QA-166 | flow | analyst | Login. Refresh (cookie c1 → c2). Present c1 again (reuse). `GET /events` with the current access token | Reuse → AR plus an `auth.refresh_reuse` line; events → AR (the session is revoked). | spec 2 AC-23/24, D-64 | pass | reuse 401, refresh_reuse logged true, events 401 |
| QA-167 | flow | analyst | Login. Disable usr-002 in the DB. `GET /events` → `POST /auth/refresh` → `POST /auth/login` | AR; AR (family revoked); 401 Invalid email or password. Restore afterwards. | AC-11, spec 2 AC-26 | pass | 401, 401, login 401 |
| QA-168 | flow | viewer, admin | Viewer lists (12). Admin changes the viewer role in the DB to `analyst`. Viewer lists again | 12 both times (same permission set, D-8). `/me` role `analyst`. | D-8, D-82 | pass | 12, 12, /me analyst |
| QA-169 | flow | analyst | Paged walk `pageSize=5`, page 1 → between page 1 and page 2, set usr-002 role → `admin` → page 2 | Page 1 total 17. Page 2 total 50, items = ALL50 positions 6-10 (evt-021, 039, 047, 017, 006). The scope changes at once. Restore afterwards. | AC-13, D-82 | pass | page 1 total 17; page 2 total 50 [evt-021,evt-039,evt-047,evt-017,evt-006] |
| QA-170 | flow | viewer | Remove the viewer's rows → FB → re-insert (`viewer`,`events:read:own`) → `GET /events` | FB then 200 V12, with no new login. | AC-12, D-82 | pass | 403 then 200 12 |
| QA-171 | flow | analyst | CSRF: `POST /auth/logout` with C_N and `Sec-Fetch-Site: cross-site` → `GET /events` with T_N | 403 `{"error":<string>}` on logout; the session is untouched; events 200 17. | spec 2 AC-44, D-67 | pass | logout cross-site 403 {"error":"Cross-origin request detected from Sec-Fetch-Site header"}; events 200; refresh after 200 |
| QA-172 | flow | analyst | `GET /auth/refresh` and `GET /auth/logout` (wrong method) | GNF (404). | spec 2 AC-45 | pass | 404 {"error":"Not found"}; 404 {"error":"Not found"} |
| QA-173 | flow | admin | Login → `/me` (role admin) → `GET /events?page=1&pageSize=100` → for each of the 50 items, `GET /events/:id` (51 requests in total) | All 200; every by-id object equals its list item. Stay under 120/min. | AC-8, AC-34 | pass | 50/50 by-id 200, all equal true |
| QA-174 | flow | analyst | Run the AC-16 DB cross-check: for `severity=MEDIUM&page=1`, `tag=network&page=1`, `search=tunnel&page=1`, read the DB with `SELECT id FROM events WHERE userId='usr-002' AND …` | The returned ids are all `usr-002` in the DB, and `total` equals the DB count: 6, 5 and 2 ([evt-027, 014] for tunnel). | AC-16 | pass | severity=MEDIUM&page=1: api 6 / db 6; tag=network&page=1: api 5 / db 5; search=tunnel&page=1: api 2 / db 2 |
| QA-175 | flow | admin | Requires inserting events (skip if DB inserts are not allowed): insert 70 extra events owned by usr-001 with timestamps newer than 2025-02-18T16:40:25Z, two of them sharing one timestamp (ids `qa-a`, `qa-b`). `GET /events` | The plain array has exactly 100 items: the 100 newest; `qa-a` before `qa-b`. `?page=1&pageSize=100` gives total 120. The analyst still gets 17. Delete the inserted rows afterwards. | AC-30, D-78, D-87 | blocked | not run: needs 70 inserted events, outside the QA data rules; covered by e2e AC-30 |
| QA-176 | flow | analyst | Restart without `TRUST_PROXY`. 25 × `POST /auth/refresh` with varied `X-Forwarded-For` | The 21st → TMR (the forged XFF is ignored; one IP); the `auth.rate_limited` line ip = loopback. Events are unaffected by the auth limits: `GET /events` → 200. | spec 2 AC-15/49, D-80 | pass | first 429 at refresh #20 (login used 1 of the 20 per-IP auth requests); log ip ::ffff:127.0.0.1; events 200 |
| QA-177 | edge | analyst | `GET /health` with no token, then `GET /events` with no token | `{"status":"ok"}` 200; AR. Public routes are unchanged. | AC-5, spec 2 AC-42 | pass | 200 {"status":"ok"}; 401 {"error":"Authentication required"} |
| QA-178 | unhappy | analyst | `GET /users` (spec 4 not built) with T_N and with T_A | GNF for both (no route yet). Record it if a 403 appears instead. | exploratory, spec 3 out of scope | pass | analyst 404 {"error":"Not found"}; admin 404 {"error":"Not found"} |
| QA-179 | edge | admin | `/events?severity=LOW&search=routine&tag=compliance&page=1&pageSize=2` (all 5 parameters) | 200; items [evt-033], total 1 (LOW, "Routine vulnerability scan", tag compliance). | D-86, exploratory | pass | [evt-033] total 1 |
| QA-180 | abuse | analyst | Fresh budget. 10 parallel `GET /events` requests at once, repeated 13 times (130 total, within a few seconds) | Exactly 120 non-429 responses, then TMR. No 500. | AC-37, exploratory | pass | {"200":120,"429":10} |
