# Tasks: Add-on spec 2, external enrichment

The add-on stays deployable after every group. `npm run check` means lint, `tsc --noEmit`, tests and build.

## Group 1: Pure lookup core (no network yet)
- [ ] T1: `lookup/rdapServers.ts` (D-42) and `lookup/plan.ts` (D-43), with tests for the cap, order, deduplication and skip list (AC-13).
- [ ] T2: `lookup/requests.ts` and `lookup/responses.ts` (D-44, D-46, D-47), with recorded fixture responses for every status (AC-7 to AC-9, AC-11, AC-12).
- [ ] T3: `lookup/run.ts`: cache, one batch, parse, cache successes only (D-45), with a fake fetch and cache (AC-6, AC-10, AC-14).
- **Verify:** `npm run check`.

## Group 2: Signals, scoring and card
- [ ] T4: Types, categories `domainAge` and `reputation`, the two signals, `REASONS`, `INFO`, `SOURCES` and the "Not checked" line (AC-1 to AC-5, AC-17).
- **Verify:** `npm run check`.

## Group 3: Network adapter, manifest and lint (deployable)
- [ ] T5: `src/net/adapter.ts`, wired into `main.ts`; manifest scopes and allowlist; lint rules and the source test scoped to `src/net/` (AC-15, AC-16, AC-18).
- **Verify:** `npm run check`; `dist/appsscript.json` has the allowlist.

## Group 4: Documents
- [ ] T6: README (APIs, scopes, what leaves Google and to whom, setup of the key, limitations), `docs/how-detection-works.md`, roadmap row, tech-stack standard.
- **Verify:** read through; links resolve.

## Group 5: Verification
- [ ] T7: Deploy, user approves consent and adds the key; check three mails in Gmail; measure the slow-endpoint time (AC-11, AC-15, AC-19).
- [ ] T8: `npm audit`, bundle size, `/code-review` and fixes (each security fix its own commit), then `report.md` (AC-20).
- **Verify:** `report.md` lists pass, fail or not verified for AC-1 to AC-20.
