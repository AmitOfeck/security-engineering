$ARGUMENTS

# QA a feature end to end

Goal: check a finished feature from the outside, the way a user or an attacker meets it: the built app, started with its real configuration, called over real HTTP (and through the browser once the feature has a UI). The test plan comes from the documents, not from the code, so it does not just confirm what was implemented (D-89).

This complements the e2e suite in `backend/test/`, which runs the app inside the test process with test settings. Spend the effort on what that suite cannot see: the real startup path (`main.ts`, environment validation, migrations on a file database, the seed), headers and status codes as a client receives them, flows that cross features, and cases nobody thought of while writing the code.

The argument is a spec folder (e.g. `2026-12-04-authorization-and-events`) or a feature name; with none, use the most recent folder in `agent-os/specs/`. Several folders may be named for a cross-feature run.

Do not read or modify anything outside this project folder. Never change application code during QA.

## 1. Understand the feature
Read, for the named spec: `spec.md`, `shape.md`, `report.md` if it exists; then `agent-os/product/api-spec.md`, `agent-os/product/decisions.md` (the decisions the spec cites), `docs/threat-model.md`, and the `report.md` of every earlier spec this feature depends on (for example, events depend on authentication). Write down in a few lines what the feature promises, to whom, and what it must refuse.

## 2. Write the test plan without looking at the code
Start one subagent with a brief that names only these documents and the running app's base URL. Tell it not to open anything under `backend/src/` or `backend/test/`. It returns a plan as a table, one row per case:

| ID | Category | Actor | Request or steps | Expected result | Source |
|---|---|---|---|---|---|

- **Category** is one of:
  - `happy`
  - `unhappy`: invalid input, missing or wrong credentials, wrong permission, another user's data, a missing object
  - `abuse`: rate limits, injection text, parameter pollution, oversized input, enumeration, replayed or forged tokens
  - `edge`: bounds, empty, the largest allowed, Unicode, case, ordering, a page past the end
  - `flow`: several steps across features, e.g. login → read → token expires → refresh → read → logout → read
- **Actor** is a seed user (admin, analyst, viewer, disabled), anonymous, or another client address.
- **Expected result** gives the status and the whole body or its exact keys, the headers that matter, and the security log line when one is expected.
- **Source** is the AC, decision or contract line the expectation comes from. A case with no source is still welcome; mark it `exploratory`.

Aim wide: every AC, every refusal in the threat model, and at least as many unhappy and abuse cases as happy ones. Review the plan yourself, add what is missing, and show the counts per category before running anything.

## 3. Start the real app
From `backend/`:
- `npm run build`.
- Start `node dist/main.js` in the background with the variables below, given on the command line so a local `.env` cannot interfere:
  - `PORT`: a free port, e.g. 3901.
  - `DB_TYPE=sqlite`, with `DB_PATH` pointing to a new file in the scratchpad directory.
  - `SEED_EVENTS_FILE=../frontend/data/mock_events.json`.
  - Four `SEED_*_PASSWORD` values, generated for this run (15+ characters).
  - `JWT_SECRET=$(openssl rand -base64 32)`.
  - `TRUST_PROXY=loopback` only for cases that simulate several clients with `X-Forwarded-For`. Also run at least one case without it, to see the direct-client behaviour.
- Wait until `GET /api/health` answers, and keep the server's standard output in a file. It is the security log.
- For a Postgres run, use the Docker setup from `npm run test:e2e:postgres` and the matching `DB_*` variables.
- Rate limits are in memory. Restart the app before each group of rate-limit cases, or run those cases last, so they do not block the others.

## 4. Run the plan
- Use `curl -sS -i` or a small Node script in the scratchpad (built-in `fetch`). Get real tokens through `POST /api/auth/login`; keep the refresh cookie from `Set-Cookie` and send it back.
- For every case, record the request, the status, the relevant headers, the body, and the new log lines. Compare with the expectation, and mark the case `pass`, `fail` or `blocked` (could not be run, with the reason).
- Where a direct database check is needed, read the SQLite file with a read-only query (`sqlite3 -readonly`). Never change data that way, except for cases that explicitly simulate an administrator's change (a role, a disabled user). Say so in the case.
- Once the feature has a UI, run its flows in the browser against the frontend dev server pointed at this backend: what each role sees, what each role is refused, how errors and 429 responses are shown.
- After the planned cases, explore for a while: follow anything surprising, and add each new case to the table as `exploratory`.

## 5. Never leak secrets
Generated passwords, tokens and cookie values stay in shell variables or the script. Never print them, and never write them to the report: write `<access token>`, `<refresh cookie>`, `<admin password>`. Before writing the report, search the server log for the generated passwords and every token issued in the run; any hit is a finding.

## 6. Report
Write `qa-report.md` in the spec folder:
- **Header.** Date, commit (`git rev-parse --short HEAD`), Node version, database, and the exact start command with secrets replaced by placeholders.
- **Summary.** Counts per category and result.
- **Findings, most severe first.** Each with:
  - severity: `critical`, `high`, `medium`, `low` or `note`
  - the case ID
  - exact steps to reproduce
  - expected and actual result
  - the AC or decision it breaks
  - a suggested fix and a regression test for `backend/test/`
- **The full case table** with results.
- **Not covered:** what could not be tested, and why.

## 7. Clean up and hand over
Stop the server, and delete the scratch database and the log, by their full literal paths (never `rm` on a shell variable that could be empty). Check that `git status` shows only `qa-report.md`. Present the findings to the user. Fixing them is separate work: each fix follows the normal workflow and comes with its regression test. Never fix anything during the QA run.
