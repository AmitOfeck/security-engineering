# Spec: Add-on spec 2, external enrichment (domain age and URLhaus)

## Goal
Before scoring, the add-on looks up at most 8 registrable domains from the open email (the sender's and the links'). It asks each domain's registry for its registration date through RDAP, and asks URLhaus whether it is a known malware site. A domain registered less than 30 days ago adds 20 weak points. A URLhaus-listed domain adds 35 strong points. Only domain names are sent, only to allowlisted HTTPS endpoints, in one parallel batch with a 5-second timeout, and results are cached per user. A failure, a timeout, a missing date or a missing key is an info line and 0 points from that source; it never lowers the score or hides a local finding.

## Requirements traced
| ID | Satisfied by | Criteria |
|----|-------------|----------|
| R-4 | Fixed reasons with source labels `RDAP` and `URLhaus`; info lines for failures | AC-1, AC-4, AC-6 to AC-10 |
| R-6, X-2 | Domain age and URLhaus signals | AC-1 to AC-5 |
| T-1 | `UrlFetchApp`, `CacheService`, `PropertiesService`; no backend | AC-11, AC-14 |
| T-3 | Security table; manifest allowlist; only domain names sent | AC-12, AC-13, AC-15 to AC-18 |
| DL-2 | README: APIs, scopes, data that leaves Google, limitations | AC-20 |

## Design

### Files
```
src/core/lookup/
  rdapServers.ts   TLD -> RDAP base URL (D-42), from IANA dns.json 2026-12-02
  plan.ts          MessageInput -> the domains to look up (D-43)
  requests.ts      domains + key -> request descriptions (URL, method, headers, payload); pure
  responses.ts     (status, body) -> parsed RDAP date or URLhaus status (D-46); pure
  run.ts           runLookups(plan, deps): cache -> requests -> responses -> cache -> Lookups; pure,
                   with the fetch, cache and clock passed in
src/core/signals/domainAge.ts    Lookups -> domainAge finding + info lines
src/core/signals/reputation.ts   Lookups -> reputation finding + info lines
src/net/adapter.ts               the only code that calls UrlFetchApp and CacheService
src/storage/userStore.ts         readUrlhausKey(): spec 3's storage adapter is the only PropertiesService user (D-40)
src/actions.ts                   resultCard(): plan -> lookups -> analyze -> render, for the trigger and the list buttons
```

### Data flow
```
readMessage(event) -> input
planLookups(input)                    -> { domains: [{ domain, rdapBase | null }], skipped }
lookUp(plan)  (src/net/adapter.ts)    -> runLookups(plan, { fetchAll, cache, key, now })
                                         1. cache.getAll(keys); keep the hits
                                         2. build requests for the misses; one fetchAll
                                         3. parse each response; cache.putAll(successes)
                                      -> Lookups
analyze({ ...input, lookups })        -> domainAge and reputation signals read input.lookups
```
`planLookups` builds its own parse of the message. That parses the HTML twice; measured in Node, a 1 MB body takes about 33 ms, so it is simpler than threading one context through `main.ts`.

### Data model
```ts
type AgeResult = { status: 'ok'; registered: string } | { status: 'unavailable' };
type UrlhausResult = { status: 'listed'; firstSeen: string | null } | { status: 'notListed' } | { status: 'unavailable' };
type DomainLookup = { domain: string; age: AgeResult | null /* null: not asked (private suffix) */;
                      urlhaus: UrlhausResult | null /* null: key missing */ };
type Lookups = { checkedAt: string; domains: DomainLookup[]; skipped: number; urlhausConfigured: boolean };
MessageInput.lookups?: Lookups;     // absent in spec 1 tests and when no domain qualifies
```
New categories, sources and rules:

| Category | Cap | Mode | Strong? |
|---|---|---|---|
| `domainAge` (D-12, 7) | 20 | highest | never (`NEVER_STRONG`) |
| `reputation` (D-13, new 9) | 35 | highest | yes, 35 ≥ 25 |

| Rule | Points | Source |
|---|---|---|
| `domainAge.new`: a looked-up domain registered less than 30 days before `checkedAt` | 20 | `rdap` |
| `reputation.urlhaus`: URLhaus answered `ok` for a looked-up domain | 35 | `urlhaus` |

### Requests (D-42, D-44, D-47)
- RDAP: `GET <base>domain/<domain>`, header `Accept: application/rdap+json`.
- URLhaus: `POST https://urlhaus-api.abuse.ch/v1/host/`, header `Auth-Key: <key>`, form body `host=<domain>`.
- Every request: `timeoutSeconds: 5`, `followRedirects: false`, `muteHttpExceptions: true`, `validateHttpsCertificates: true`.

### Manifest (D-16)
- `oauthScopes` adds `script.external_request`. `script.storage` came with spec 3 and is not added twice.
- `urlFetchWhitelist` lists exactly the RDAP base URLs from `rdapServers.ts` and `https://urlhaus-api.abuse.ch/v1/host/`.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| TH-12 hostile response | Status 200 only, body ≤ 256 KB, strict JSON shape, date checks; parsed values only reach the card, through `displayText` (D-46) | `lookup/responses.ts`, `view/viewModel.ts` |
| TH-13 more than a domain leaves | Requests are built only from validated registrable domains; a test inspects every built request | `lookup/plan.ts`, `lookup/requests.ts` |
| TH-14 many domains | At most 8 domains, deduplicated, skip list (D-43) | `lookup/plan.ts` |
| TH-15 slow endpoints | One `fetchAll`, 5 s timeout per request; a throw makes the batch "unavailable" (D-44) | `net/adapter.ts`, `lookup/run.ts` |
| TH-16 key exposure | Read from Script Properties; only in the `Auth-Key` header; never in logs, card or errors; `.clasp*` and no key in git | `net/adapter.ts`, `lookup/requests.ts` |
| TH-17 redirect to another host | `followRedirects: false`; allowlist in the manifest | `lookup/requests.ts`, `appsscript.json` |
| TH-18 failure read as "nothing" | Every failure is an info line, never 0 silently; failures are not cached | signals, `lookup/run.ts` |
| TH-19 cross-user cache | User cache only (D-45) | `net/adapter.ts` |
| TH-20 shared platforms listed | Skip list (D-43) | `lookup/plan.ts` |
| TH-21 domains in logs | The adapter logs nothing about domains or responses; `guard` logs the stage and error class only | `net/adapter.ts`, `main.ts` |
| External finding triggers an override by manipulation | Domain age is in `NEVER_STRONG`; URLhaus is the one declared exception (D-13) | `scoring.ts` |
| Network code spreads | Lint allows `UrlFetchApp` and `CacheService` only in `src/net/`, and `PropertiesService` only in `src/storage/` | `eslint.config.js`, `lint-guards.test.ts` |

## Acceptance criteria
Each criterion is covered by a test (`T`), a manual check in Gmail (`M`), or both.

**Domain age**
1. (T) A sender domain registered 5 days before the check adds 20 weak points from `RDAP`, with the domain and the date as evidence. 45 days adds nothing. Exactly 30 days adds nothing.
2. (T) Domain age alone never makes the verdict "Likely malicious", even together with other weak findings.

**URLhaus**

3. (T) A URLhaus-listed link domain adds 35 strong points from `URLhaus`.
4. (T) A listed domain plus another strong finding from a different category (for example a deceptive link) gives "Likely malicious" through the `twoStrong` rule.
5. (T) A not-listed domain adds nothing, and no card text says "clean", "safe" or "not listed".

**Failures (each its own test)**

6. (T) A timeout (`fetchAll` throws) shows "Domain age unavailable for x" and "URLhaus check unavailable for x", 0 points, and the local findings stay.
7. (T) An HTTP error (404, 500, a redirect status) shows the "unavailable" line, 0 points.
8. (T) Malformed JSON, a body over 256 KB, and a wrong JSON shape each show "unavailable", 0 points.
9. (T) A missing registration event, an unparsable date, a date before 1985 and a date in the future each show "Domain age unavailable", 0 points.
10. (T) A missing key shows "URLhaus not configured", sends no URLhaus request, and RDAP still runs.

**Requests and limits**

11. (T) The batch is built with `timeoutSeconds: 5`, `followRedirects: false` and `muteHttpExceptions: true` on every request. (M) With every endpoint slow, the card still renders well inside 30 s; the measured time is reported.
12. (T) Only domain names are sent: for a mail with paths, query strings, a `user@` part and an email address in its links, every built request's URL and body contain only the registrable domain, and nothing else from the mail.
13. (T) At most 8 domains are looked up, duplicates once, sender first; the rest are counted. The user's own domain, free mail, brand domains, trackers, shared platforms and IP addresses are not looked up. A TLD outside the map gets no RDAP request and shows "unavailable".
14. (T) Opening the same message twice makes no second request: the second run is answered from the cache. Failures are not cached.

**Manifest, lint and card**

15. (T, M) The manifest lists exactly the D-16 scopes for this stage and an allowlist equal to the RDAP map's base URLs plus URLhaus. The consent screen shows the new permission.
16. (T) `UrlFetchApp` and `CacheService` appear only in `src/net/`, and `PropertiesService` only in `src/storage/` (lint rule and source test).
21. (T) For a trusted sender with DMARC pass (spec 3), a URLhaus listing and domain age still count (D-49).
17. (T) Response values and domains on the card are escaped and defanged; a registry answer cannot add markup or a link.
18. (T) The key never appears in a log line, the view-model or an error; the log line for a failed lookup holds the stage and error class only.
19. (M) In Gmail: one mail with a very new domain, one normal mail, and one with the key removed, each shows the expected lines. Screenshots stay out of git if they show inbox content.
20. (T) Everything from spec 1 still passes. `npm run check` and `npm audit` pass; the bundle size is reported.

## Out of scope
- Settings, lists, history, the AI layer, calibration, a backend, other reputation sources.
- IP lookups, full-host lookups, TLDs outside the map, refreshing the map automatically.
