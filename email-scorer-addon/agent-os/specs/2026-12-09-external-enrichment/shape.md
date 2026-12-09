# Shape: Add-on spec 2, external enrichment (domain age and URLhaus)

## Summary
Spec 1 judges an email only by what is inside it. Its main blind spot is an attacker who registers a fresh domain, sets up SPF, DKIM and DMARC correctly, and uses a name that looks like nothing in particular. This spec adds two outside facts about the domains in the email:

- **Domain age (D-9):** when was the sender's domain, and each link's domain, registered? We ask the domain's registry through RDAP (the official, free successor to WHOIS). Registered less than 30 days ago is 20 points, always weak.
- **URLhaus (D-13):** is the domain on abuse.ch's list of confirmed malware-distribution sites? A listed domain is 35 points and strong. This is the one declared exception to "external findings are never strong".

Only domain names leave Google, never URLs, addresses or text. Lookups run in parallel under a time budget, results are cached per user, and any failure is an info line ("Domain age unavailable for x"), never points and never a silent 0.

## What this spec must not cover
Settings, lists and history (spec 3), the AI layer (spec 4), weight calibration and the final README (spec 5), a backend (D-14), and any other reputation source.

## Requirements covered
| ID | How |
|----|-----|
| R-4 | Each external finding has a fixed reason, evidence and a source label (`RDAP`, `URLhaus`). |
| R-6, X-2 | "What can be learned from external sources": registration age and a reputation list. |
| T-1 | `UrlFetchApp`, `CacheService` and `PropertiesService` inside Apps Script, no backend (D-14). |
| T-3 | Threat table below; only domain names sent; allowlisted endpoints; key never shown or logged. |
| DL-2 | README: APIs used, scopes, what data leaves Google and to whom, limitations. |

Decisions served: D-9 (domain age), D-12 category 7 (20 points, cap 20, always weak), D-13 (URLhaus, 35, strong), D-14 (no backend; key in Script Properties), D-16 (scopes and the outbound allowlist).

## Research summary (primary sources, checked 2026-12-09)
- **RDAP query and response:** a domain query is `<base URL>domain/<name>` ([RFC 9082 §3.1.3](https://www.rfc-editor.org/rfc/rfc9082.html)). The answer lists `events`; the one with `eventAction: "registration"` holds the creation date as an RFC 3339 `eventDate` ([RFC 9083 §4.5](https://www.rfc-editor.org/rfc/rfc9083.html)). Both are current Standards Track RFCs (June 2021).
- **Bootstrap:** IANA publishes `dns.json`, a list of which RDAP server serves which TLD. Clients download it, match the TLD, and "SHOULD NOT fetch the registry on every RDAP request" ([RFC 9224](https://www.rfc-editor.org/rfc/rfc9224.html)). Base URLs end with `/`. The file is not a redirect service. Version used: publication `2026-12-02T20:00:03Z`, 594 service entries ([data.iana.org/rdap/dns.json](https://data.iana.org/rdap/dns.json)).
- **Measured (2026-12-09, from this machine):**
  - `rdap.org/domain/google.com` answers `302` to `rdap.verisign.com/com/v1/domain/google.com`. So the redirect D-16 warned about comes from redirector services such as rdap.org, not from IANA.
  - Calling registries directly works: `com`, `net`, `org`, `info`, `ai`, `biz`, `xyz`, `icu`, `top`, `online`, `shop`, `app`, `dev`, `club`, `vip`, `tv`, `cc`, `uk`, `fr`, `nl`, `ca`, `br`, `in` all returned 200 with a `registration` event, in 0.3 to 1.3 s, 2.8 to 17.5 KB.
  - An unregistered `.com` name returns 404 with an empty body.
  - `.au` returned 200 with **no** registration event: a real "missing date" case.
  - `io`, `co`, `me`, `de`, `il`, `ru`, `eu`, `us`, `it`, `es`, `jp`, `tk` have **no** RDAP server in the IANA file. They can only be "unavailable".
- **URLhaus:** `POST https://urlhaus-api.abuse.ch/v1/host/` with form field `host`, and an `Auth-Key` header that is required on every call. `query_status` is `ok` (host known, with `firstseen`, `url_count`, `urls`), `no_results`, `invalid_host` or `http_post_expected`. Measured: no key gives HTTP 401, a wrong key gives HTTP 403 with `unknown_auth_key` ([URLhaus API](https://urlhaus-api.abuse.ch/)).
- **URLhaus terms:** free "subject to the fair use principles", for not-for-profit use; commercial use "may require a paid subscription" managed by Spamhaus ([abuse.ch terms](https://abuse.ch/terms-of-use/), last updated 2026-10-21). **Disagreement with D-13:** D-13 calls the key "free". It is free for this assignment, but a commercial deployment would need a subscription. Recorded in the README.
- **UrlFetchApp:** `fetchAll(requests)` takes the same options as `fetch`: `method`, `headers`, `payload`, `contentType`, `muteHttpExceptions` (default false), `followRedirects` (default true), `validateHttpsCertificates` (default true) and `timeoutSeconds` (default 360). Scope: `script.external_request`. **The reference does not say that `fetchAll` runs requests in parallel**; this is measured in Gmail ([UrlFetchApp](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)).
- **`urlFetchWhitelist`:** HTTPS only, prefix match, each prefix needs a non-empty path (`https://host/`), one leading `*.` wildcard at most. "Any URL endpoint fetched must match a prefix". It is optional for test deployments and required for versioned ones. The page does not say whether redirect targets are checked ([allowlist](https://developers.google.com/apps-script/manifest/allowlist-url)). So we do not rely on it for redirects: `followRedirects: false`.
- **CacheService:** user cache or script cache; keys up to 250 characters, values up to 100 KB, expiry up to 21,600 s (6 h), at most 1,000 items, and expiry "is only a suggestion" ([Cache](https://developers.google.com/apps-script/reference/cache/cache)). No scope is listed.
- **PropertiesService:** Script Properties are shared by all users of the script ([PropertiesService](https://developers.google.com/apps-script/reference/properties/properties-service)). The reference lists no scope; measured in Gmail (see the report).
- **Quotas:** URL Fetch 20,000 calls per day for a consumer account, 100,000 for Workspace; 30 s per add-on execution ([quotas](https://developers.google.com/apps-script/guides/services/quotas)). At 20 calls per opened email, a consumer account can open 1,000 emails a day before the cache helps.
- **Libraries:** none added. `tldts` (D-18) already gives the registrable domain and whether its suffix is private; Apps Script gives HTTP, cache and properties.

## Threats specific to this spec
| # | Threat | Effect |
|---|---|---|
| TH-12 | A crafted or compromised API response (huge body, HTML instead of JSON, a fake date, a date in the future, markup in a field) | Crash, timeout, a wrong age, or attacker text on the card. |
| TH-13 | The request leaks more than a domain: a URL, path, address or query string with a token | Private data sent to a third party. |
| TH-14 | Many distinct link domains in one email | Too many requests: the 30 s limit, or the daily quota. |
| TH-15 | Slow or unreachable endpoints | The card never renders. |
| TH-16 | The URLhaus key appears in logs, the card, git or an error message | Key stolen and abused under the user's name. |
| TH-17 | A redirect from an allowlisted host to another host | The request goes somewhere the manifest did not promise. |
| TH-18 | A lookup failure treated as "nothing found" | A new attacker domain looks like an old one; a silent 0. |
| TH-19 | A cache shared across users | One user learns which domains another user received (by timing or by a stale result). |
| TH-20 | A legitimate shared platform listed in URLhaus because one file on it was malicious (`github.com`) | A strong 35-point false positive on every mail from that platform. |
| TH-21 | Domain or response values in the logs | Which domains a user receives is private. |

Mitigations are in `spec.md`, section Security.

## Decisions made
The user authorized taking my own recommendation and stopping only if a choice contradicts or weakens D-1 onward. None does. Each choice is recorded with its alternatives in `decisions.md`. They are numbered D-42 onward because spec 3 (merged first) uses D-36 to D-41.

| D | Choice |
|---|---|
| D-42 | RDAP: an embedded map of 34 TLDs to their registry's RDAP server, taken from IANA's file; direct calls, no redirects; any other TLD is "unavailable" |
| D-43 | Which domains are looked up: the sender's and the links' registrable domains, at most 8, skipping domains that cannot carry signal |
| D-44 | One `fetchAll` with a 5-second timeout per request; no redirects; whole lookup step inside the add-on's 30 s |
| D-45 | Per-user cache: 6 h for RDAP dates, 1 h for URLhaus answers; failures not cached |
| D-46 | API responses are untrusted: size cap, strict JSON shape, validated dates |
| D-47 | URLhaus: what "listed" means, and the key in Script Properties under `URLHAUS_AUTH_KEY` |
| D-48 | How lookups appear on the card: one finding per source, and a line naming the domains that were sent |
| D-49 | Domain age and URLhaus still count when spec 3's allowlist applies (added at the rebase onto spec 3) |

## Documentation gaps found (for the user to fix or confirm)
1. The README's status line says URLhaus is spec 3. The roadmap and this spec's brief put it in spec 2. Fixed in the README.
2. D-13 gives URLhaus 35 points but no category number or cap. This spec adds category 9, `reputation`, cap 35, "highest".
3. D-16's warning that "RDAP bootstrap servers redirect" is imprecise: IANA's bootstrap is a file, and redirector services (rdap.org) are what redirect. Measured above.
4. D-13 calls the URLhaus key "free". The terms make it free only for not-for-profit use.
5. D-13 and this brief say "send registrable domain names". URLhaus matches hosts exactly, so a malware URL on `files.evil.example` is not found by asking about `evil.example`. We keep the brief's privacy rule and record the trade-off (D-47).
6. D-9 says "under 30 days" but not from when. We measure from the moment of the lookup.
7. D-16 maps `script.storage` to "lists and history", not to reading the URLhaus key. Whether reading Script Properties needs it is measured in Gmail.
8. `CLAUDE.md` says never to commit without approval. The user authorized this spec end to end, so commits follow `git-and-commits.md` without asking.

## Out of scope
- Settings, lists, history, the AI layer, weight calibration, a backend, other reputation sources.
- Looking up IP addresses, full hosts or URLs (only registrable domain names are sent).
- RDAP for TLDs outside the embedded map, and refreshing the map automatically.
