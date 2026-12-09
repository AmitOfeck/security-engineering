# Report: spec 2, external enrichment (domain age and URLhaus)

Branch `spec/addon-2-enrichment`, rebased on main after spec 3 (PR 26). Date: 2026-12-09.

## Summary
- **Domain age (RDAP):** a domain registered less than 30 days ago adds 20 weak points (category `domainAge`, cap 20, never strong on its own).
- **URLhaus:** a listed domain adds 35 strong points (category `reputation`, cap 35).
- **Network adapter:** both lookups run in one `fetchAll` batch before `analyze()`. It has a 5 s timeout per request, follows no redirects, and keeps a per-user cache.
- **Failures:** a failed lookup never adds or removes points. It shows an "unavailable" or "not configured" line instead.
- **What is sent:** only registrable domain names, at most 8 per mail, to the registry's RDAP server and to URLhaus.

## QA output
| Check | Result |
|---|---|
| `npm run check` (lint, tsc, tests) | pass, 20 files, 184 tests |
| `npm audit` | 0 vulnerabilities |
| Bundle `dist/Code.js` | 384,107 bytes (about 375 KB) |
| `/code-review` (high) | 4 findings: 3 fixed (2a52b0d, 2b34d28, 445f308), 1 skipped (timeout not measured, see below) |
| CI on the PR | see the PR checks |

## Acceptance criteria
| AC | How checked | Result |
|---|---|---|
| 1 | `test/enrichment.test.ts` (5, 45, exactly 30 days). Gmail: 0-72.com, registered 2026-12-06, shows "+20 · weak · RDAP (domain registry)" with `0-72[.]com (registered 2026-12-06)` | pass |
| 2 | `test/enrichment.test.ts`: domain age plus other weak findings stay below "Likely malicious". Gmail: the new-domain mail shows 20/100, "No strong indicators" | pass |
| 3 | `test/enrichment.test.ts` with fixture `urlhaus-listed.json` | pass (test). Gmail: see "URLhaus in Gmail" below |
| 4 | `test/enrichment.test.ts`: listed domain plus deceptive link gives `twoStrong` | pass |
| 5 | `test/enrichment.test.ts`: no_results adds nothing; card text has no "clean", "safe" or "not listed" | pass |
| 6 | `test/lookup-run.test.ts`: `fetchAll` throws, so both "unavailable" lines appear, 0 points, and local findings stay | pass |
| 7 | `test/lookup-run.test.ts` network table: 404, 500, 302 | pass |
| 8 | Same table: bad JSON, body over 256 KB, wrong shape | pass |
| 9 | Same table: no registration event, bad date, before 1985, future | pass |
| 10 | `test/lookup-run.test.ts`: no key means no URLhaus request, RDAP still runs. Gmail: "URLhaus not configured: domains were not checked against it" on both mails | pass |
| 11 | (T) `test/lookup-plan.test.ts` checks the options on every request: pass. (M) Slow-endpoint timing in Gmail: **not measured**, see "Not verified" | partial |
| 12 | `test/lookup-plan.test.ts`: links with paths, query, `user@` and an address produce request URLs and bodies with only the domain | pass |
| 13 | `test/lookup-plan.test.ts`: cap 8, deduplication, sender first, skip list, TLD outside the map. Gmail: the test sender's company domain shows "Domain age unavailable" (its ending has no RDAP server) | pass |
| 14 | `test/lookup-run.test.ts`: the second run is served from the cache; failures are not cached; an over-long key no longer turns the cache off | pass |
| 15 | `test/manifest.test.ts` (4 scopes; allowlist = RDAP map + URLhaus). Gmail: the add-on asked for permission again after the deploy, and the user approved it | pass |
| 16 | `eslint.config.js` scoped lists and `test/lint-guards.test.ts` (`UrlFetchApp`/`CacheService` only in `src/net/`, `PropertiesService` only in `src/storage/`) | pass |
| 17 | `test/enrichment.test.ts`: registry values and domains are escaped and defanged on the card | pass |
| 18 | `test/enrichment.test.ts`: the key never appears in the view model, card or errors; `actions.ts` logs stage and error class only | pass |
| 19 | Gmail, test account: new-domain mail and normal mail without a key (pass). With the key: see "URLhaus in Gmail" | partial |
| 20 | `npm run check`, `npm audit`, bundle size above | pass |
| 21 | `test/enrichment.test.ts`: trusted DMARC-pass sender still gets the URLhaus and domain-age points (D-49) | pass |

### URLhaus in Gmail
- **First run with the key:** both mails showed "URLhaus check unavailable" for the test sender's company domain and `0-72[.]com`. The score and the RDAP finding stayed the same, as designed (AC-6).
- **Cause:** a temporary diagnostic function, removed afterwards, called URLhaus for `example.com` with the stored key. URLhaus answered `403 unknown_auth_key`. The stored value was the Apps Script project's own script ID (57 characters), pasted by mistake instead of the abuse.ch Auth-Key. The add-on code is not at fault. At the user's request the property was then deleted, so the card shows "URLhaus not configured" again.
- The live URLhaus check was not done: no valid key was available.

## Decisions (in `agent-os/product/decisions.md`)
- **D-42:** an embedded map of 34 TLDs from IANA's RDAP bootstrap file (publication 2026-12-02); calls go straight to the registry, with no redirector.
- **D-43:** which domains are looked up: sender first, then links; at most 8; the skip list.
- **D-44:** one `fetchAll` batch, 5 s timeout, redirects not followed.
- **D-45:** per-user cache, 6 h for RDAP and 1 h for URLhaus; only successes are cached.
- **D-46:** responses are untrusted: status 200 only, a 256 KB parse cap, checks on the dates.
- **D-47:** "listed" means `query_status: ok`. The key is in Script Properties under `URLHAUS_AUTH_KEY` and is read by `src/storage/userStore.ts`. Only registrable domains are sent.
- **D-48:** the card lines: sent, skipped, unavailable, not configured.
- **D-49:** domain age and URLhaus still count for a trusted, DMARC-verified sender (spec 3 interaction).

## Documentation gaps
1. The README status line placed URLhaus in spec 3. Fixed.
2. D-13 gave URLhaus no category or cap. Added category `reputation`, cap 35.
3. D-16's "RDAP bootstrap servers redirect" is imprecise: IANA's bootstrap is a file; redirector services such as rdap.org are what redirect.
4. D-13 calls the URLhaus key "free". The abuse.ch terms make it free for not-for-profit use only.
5. URLhaus matches hosts exactly, so asking about the registrable domain can miss a listing on a subdomain. The privacy rule was kept (D-47).
6. D-9 did not say from when "30 days" is measured. It is measured from the lookup.
7. D-16 maps `script.storage` to lists and history. Spec 3 already added it, so this spec could not measure whether reading Script Properties needs it on its own.
8. `CLAUDE.md` says never commit without approval. This spec was authorized end to end, so commits followed `git-and-commits.md`.
9. `clasp push` skips the push in a non-interactive shell when the manifest changes. `push --force` is needed. Documented in the README.
10. `clasp push` does not delete files that exist only in the Apps Script project. A stray file has to be deleted in the editor.
11. The spec 1/3 project and this spec's test project both show as "Email Scorer" in Gmail's side bar, so it is easy to open the wrong one.
12. Spec 3 made `PropertiesService` belong to `src/storage/`. The URLhaus key read therefore moved there (`readUrlhausKey`) instead of `src/net/`.

## Not verified
- **Timeout in Gmail (AC-11 M):** the plan was a temporary build that pointed `.il` at a slow test endpoint. It was blocked because it would send a real sender domain to a third-party host. The 5 s `timeoutSeconds` is set and tested on every request, but Apps Script's real behavior under a slow server was not measured. The code-review finding on this stays open.
- **URLhaus live result in Gmail:** waits on a valid key (see above). The listed case (+35) was checked only by tests, because no mail with a URLhaus-listed domain was sent.
- **Whether `fetchAll` runs requests in parallel:** the docs do not say, and it was not measured.
- **The 20,000 fetches a day quota:** not reached in testing.

## Notes for specs 4 and 5
- **Fetch plumbing:** the code that builds requests and reads responses is in `src/core/lookup/` (plain data, testable). Only `src/net/adapter.ts` calls `UrlFetchApp` and `CacheService`. A new outbound call follows the same pattern.
- **Every new endpoint** must be added to the `urlFetchWhitelist` in `appsscript.json`, and `test/manifest.test.ts` must be updated, or the test fails.
- **Time budget:** an add-on run has 30 s. The lookups take at most about 5 s, plus card building, which leaves 20 s or more for the AI call in spec 4.
- **Secrets:** read them in `src/storage/` only, as `readUrlhausKey` does. Never log them.
- **Cache keys** must stay under 250 characters (`cacheable` in `run.ts`).

## Left in the Google account
- Apps Script project "Email Scorer (spec 2 test)" (script id `10UXS4puanLuShT7YKJ40oqVweJOXqA9cJ5rwMeH0Mtb5ryYKEgKPiV5V`) and its test deployment, installed in Gmail.
- Script property `URLHAUS_AUTH_KEY`: deleted at the user's request (it held the script ID, not a key).
- The OAuth grant the user approved for that project, and Google's security alert mail about it.
- Two test mails in the test account: "[Email Scorer spec 2 test] New-domain link" and "[Email Scorer spec 2 test] Normal mail".
- Screenshots were not committed.
