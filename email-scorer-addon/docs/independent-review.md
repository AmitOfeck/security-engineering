# Independent review

## How the review was done

Before the code was written, a separate AI agent was asked to design the same assignment from scratch, the way a strong email-security developer would. It got only the assignment text: no access to our code, our decisions or our documents. It returned a full design: a requirement coverage matrix, a signals table, a scoring model, a threat model, interview questions, and a 25-item "best-practice checklist" for what a strong submission does. We then compared our design against it, item by item. Where the two disagreed, our decision stood unless the review exposed a real defect. The design document itself is a working note and is not in the repository. This page keeps its checklist and our answer to each item.

## The 25-item checklist

**Pass** = our code does it and there is evidence. **Partial** = mostly, with a stated gap. **Out of scope** = deliberately not done, with the reason.

| # | A strong submission… | Result | Evidence |
|---|---|---|---|
| 1 | requests only the narrow Gmail add-on scopes, no restricted Gmail scope | Pass | [`appsscript.json`](../appsscript.json): four scopes, explained in the [README](../README.md#permissions); `test/manifest.test.ts`; D-16 |
| 2 | sets `urlFetchWhitelist` to the exact enrichment endpoints | Pass | [`appsscript.json`](../appsscript.json); a test checks it matches the RDAP map in code (D-42) |
| 3 | trusts only Gmail's topmost `mx.google.com` `Authentication-Results`, with a test that a forged lower header is ignored | Pass | `src/core/parse/authResults.ts`; `test/auth.test.ts` ("ignores a forged header below Gmail's", "never searches below a topmost header from another server"); D-2, D-20 |
| 4 | HTML-escapes every attacker-derived string in the card, with a test | Pass | `src/core/view/text.ts` (`displayText`); `test/view.test.ts`; D-28 |
| 5 | never renders links from the email as clickable, and defangs them | Pass | `test/view.test.ts` ("defangs domains and URLs"); a lint rule bans `setOpenLink` (`test/lint-guards.test.ts`); D-28 |
| 6 | separates detection logic from Gmail and CardService code, so it is tested without Gmail | Pass | `src/core/` is pure; only `src/gmail/adapter.ts` and `src/card/` touch Google; lint guards enforce it; D-19 |
| 7 | splits strong from weak signals, and weak signals alone cannot reach the top verdict | Pass | `src/core/scoring.ts`; `test/scoring.test.ts` ("weak findings only stop at Suspicious"); D-4, D-27, and D-60 (one strong finding is at least Suspicious) |
| 8 | shows the top reasons with their points, in plain language | Pass | `src/core/view/viewModel.ts`; each reason shows "+N", the source and the evidence; D-6 |
| 9 | never says "safe" for a low score, and adds a caveat | Pass | The verdicts are "No strong indicators", "Suspicious", "Likely malicious" (D-7); the card has a "Not checked" line; `test/view.test.ts` ("never promises safety") |
| 10 | shows which checks ran or failed, and treats a failed source as unknown, not clean | Pass | "Domain age unavailable", "URLhaus not configured", "AI analysis unavailable" info lines (D-48, D-56); `test/lookup-run.test.ts` ("a failed batch… unavailable") |
| 11 | documents exactly what goes to each third party, and minimizes it | Pass | [README, "Data sent to third parties"](../README.md#data-sent-to-third-parties); domain names only to RDAP and URLhaus (D-43); masked text to the AI only when switched on (D-52) |
| 12 | checks the license, key and rate limits of each external source | Pass | README "External services"; D-13 and D-47 (URLhaus not-for-profit terms), D-42 (RDAP), D-58 (Gemini free-tier terms) |
| 13 | keeps API keys out of source control | Pass | Keys live in Script Properties (`URLHAUS_AUTH_KEY`, `GEMINI_API_KEY`), read only in `src/storage/userStore.ts`; `.env.*` is gitignored; D-14, D-47, D-56 |
| 14 | handles click-tracking and email-service links, so newsletters do not trip link-mismatch | Pass | The tracker list in `src/core/data/` (seeded from Rspamd, D-23); `test/links.test.ts` ("spares trackers and the sender"); calibration: 0 of 2,501 easy-ham mails flagged |
| 15 | detects disguised attachments: double extensions, bidi override characters, HTML and SVG files | Pass | `src/core/signals/attachments.ts`; `test/attachments.test.ts`; D-24 |
| 16 | handles IDN and punycode lookalikes against a defined protected set | Pass | 12 brands plus the user's own domain (D-21), a skeleton and edit-distance check (D-22), combining marks removed (D-61); `test/impersonation.test.ts` |
| 17 | makes the allowlist conditional on authentication, and never lets it override malicious-URL or attachment findings | Pass | Applies only with Gmail `dmarc=pass` for the From domain (D-36); attachment, hidden-text, URLhaus and domain-age findings always count (D-49, D-50, **changed because of this review**); `test/userApply.test.ts` |
| 18 | stores minimal history, per user, with a way to clear it | Pass | Four fields only: time, sender domain, score, verdict; last 20; "Clear history" (D-15, D-39); `test/history.test.ts` |
| 19 | caps the work per message and stays within the 30-second limit | Pass | 1,000,000 characters of HTML (D-30), 8 looked-up domains (D-43), 5 s per lookup batch (D-44), 10 s for the AI (D-56), 8 reasons on the card (D-28). The slow-server timeout was not seen to fire in Gmail (see the [spec 2 report](../agent-os/specs/2026-12-09-external-enrichment/report.md)). |
| 20 | caches enrichment results, and handles cache misses and API errors gracefully | Pass | Per-user cache, failures not cached (D-45); `test/lookup-run.test.ts` ("keeps going when the cache itself fails") |
| 21 | takes a reasoned position on using an LLM, with prompt-injection containment if one is used | Pass | Opt-in AI that may only quote evidence from closed lists, every quote checked in code, capped and always weak (D-10, D-51 to D-54); the eval's 7 injection mails in `eval/emails/` |
| 22 | lists omitted capabilities with reasons | Pass | [README, "What we deliberately left out"](../README.md#what-we-deliberately-left-out); D-3 |
| 23 | has a README with architecture, APIs and scopes, features and known limitations | Pass | [README](../README.md) |
| 24 | shows calibration or testing against both phishing and legitimate samples, including false-positive cases | Pass | [README, "Calibration results"](../README.md#calibration-results); `eval/calibrate.ts`; D-59 to D-62. Corpora were used locally only (licenses). |
| 25 | does not log message content or personal data | Pass | Errors log the stage and the error class only (`test/guard.test.ts`); nothing about lists, lookups or the AI is logged (D-40, D-46, D-56) |

**Out-of-scope items in the review's own design** (not in the checklist, but in its plan): Google Safe Browsing, a switch to turn external lookups off, and a "sensitivity" setting. They are covered under "What we decided against" below.

## What we changed because of the review

- **The allowlist no longer silences payloads (D-50).** Checklist item 17 says a trusted sender must never override malicious-URL or attachment findings. Our first design (D-36) skipped every content check for a verified trusted sender. The realistic attack on a trusted sender is a hijacked real account, which passes DMARC. Now only the noisy checks (links and wording) are skipped. Attachments, hidden text, URLhaus and domain age always count.
- **DMARC is cited against its current standard (D-12).** The review pointed to DMARCbis. DMARC is now RFC 9989 to 9991 (May 2026), which obsolete RFC 7489. We checked our weights against them. Nothing changed in the scoring, but D-12 now cites the new RFCs and explains why: `p=none` still means "no preference", and the new policy lookup happens inside Gmail.
- **Calibration became a deliverable (D-59 to D-62).** Item 24 and the review's calibration plan made us publish a results table with false-positive cases, not just state that the weights are estimates.

## What we decided against, and why

- **An AI layer, kept as an opt-in.** The review chose "no LLM in v1": the attacker writes the input, and a judge the attacker can address can be persuaded. We agree that the model must not judge. So our model never outputs a score or a verdict: it may only point at sentences, from closed lists, and code checks every quote. Its findings are capped and always weak, and it is off by default (D-10, D-51 to D-54). The eval shows why it earns its place: four reworded phishing mails score 0 without it; with it, three score 15 and one scores 10, and no injected mail got a made-up quote onto the card. The cost is privacy, and the free tier is for test mail only (D-58).
- **Google Safe Browsing.** It is the review's main URL source. We left it out for this submission: its free API is non-commercial only, the commercial Web Risk Lookup API sends full URLs, and the private hash-prefix mode is too much work for the time box (D-13). It is the first addition we would make.
- **A switch to turn external lookups off.** Useful, but it is one more setting and one more code path for a demo. The card already lists every domain name that was sent, and production would put lookups behind a backend.
- **A sensitivity setting.** Users cannot judge the effect of moving a threshold, and it makes the score mean different things for different users.
- **50 scans of history.** We keep 20 (D-39): enough for context, and a smaller footprint.
- **A user-domain lookalike based on the allowlist.** The review protects the allowlist's domains too. We protect 12 brands and the user's own domain (D-21). Extending it to trusted domains is a reasonable next step.
- **Mobile.** The review expects a check in the Gmail mobile apps. We could not run one from this setup. It is listed as a known limitation.
