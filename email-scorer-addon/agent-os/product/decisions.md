# Decision log

Every non-trivial decision, with its reason and trade-off. Format: see `agent-os/standards/documentation.md`.

## D-1: Six signals, chosen for being hard to forge or for exposing a contradiction
- **Decision:** The add-on checks six signals:
  1. **Sender authentication** (SPF, DKIM, DMARC: the checks that prove a mail really came from the domain it claims). Strongest signal. A DMARC failure from a domain whose policy is reject or quarantine weighs most; an SPF softfail alone is weak. Read only from Gmail's own header (see D-2).
  2. **Sender impersonation:** a known name in the display name with an unrelated address, and lookalike domains (homoglyphs, typosquats, punycode) of a short list of well-known brands and of the user's own domain.
  3. **Reply-To mismatch:** replies go somewhere other than the sender. It carries weight only when the Reply-To domain is unrelated to, or a lookalike of, the From domain.
  4. **Deceptive links:** link text that shows one domain while the link goes to another (compared by registrable domain, and only when the text looks like a URL), links to raw IP addresses, punycode hosts. Parsed statically from the HTML; never fetched.
  5. **Risky attachment types:** HTML and SVG files, macro-enabled Office files, disk images, double extensions such as `invoice.pdf.html`. Judged by name and content type only; never opened.
  6. **Urgency and credential or payment requests in the text:** a low-weight amplifier only. It can never drive the verdict on its own.
- **Why:** Everything in an email is attacker-controlled (mission principle 1), so we prefer signals the attacker cannot set, or contradictions between fields. Each signal is explainable in one sentence (principle 2), needs only the current message (least privilege, principle 3), and fits the 30-second add-on execution limit. An independent research pass against industry and research sources (Microsoft Defender, CISA, NCSC, RFC 8601 and 7960, the PILFER phishing study) reached the same shortlist. Evidence, sources, and where each signal sits in the email: `research/signals.md`.
- **Alternatives:** A longer list of signals; rejected by the assignment's "few signals well" guidance (G-2). Signals considered and dropped are recorded in D-3.
- **Trade-off:** Static checks miss QR codes in images, links inside attachments, phishing pages on legitimate hosting (Google Docs, SharePoint), and mail sent from a real but compromised account. These go in the README's known limitations. Signals 3 and 6 are noisy on legitimate mail (newsletters, ticketing systems, real invoices), so their weights stay low; exact weights are decided with the scoring model (O2).
- **Refinements (review, 2026-12-08):**
  - **Signal 1 is a safety net, not the main signal.** Gmail enforces DMARC: a failure under `p=reject` is not delivered, and under `p=quarantine` it goes to Spam, where add-ons do not run (scope-test spike). Signal 1 still catches failures from domains with `p=none`. When authentication passes, the card shows it as information ("sender verified as X").
  - **Signal 4 ignores click-tracking links.** Newsletters show `www.brand.com` but link through an email service (for example SendGrid, Mailchimp). A link whose domain is the sender's own domain, or a short list of known email-service tracking domains, is not flagged. This is the main expected false positive.
  - **Signal 5 targets what Gmail lets through.** Gmail already blocks executable attachments, so the check focuses on HTML, SVG, macro files, disk images and double extensions.
  - No signals are added. External reputation is a separate layer, decided in D-3 and O3.

## D-2: Trust only the authentication header that Gmail itself added
- **Decision:** Read the raw message and use only the topmost `Authentication-Results` header stamped by `mx.google.com`. Ignore any other copy.
- **Why:** An attacker can insert their own `Authentication-Results` header claiming "pass". RFC 8601 says to trust the header only when it was added by your own receiving server. Apps Script's `getHeader()` returns a single value, so we parse the raw content to see every copy. Sources: `research/signals.md`, signal 1.
- **Alternatives:** `getHeader('Authentication-Results')`; rejected because it may return the forged copy.
- **Trade-off:** We parse raw headers ourselves, which is more code.
- **Verified (scope-test spike, 2026-12-08):** reading the raw content works with only the current-message scope, and Gmail's server id was exactly `mx.google.com` in every tested mail (personal, newsletter, attachment, company). Results: `spikes/scope-test/README.md`.
- **Refinements (review, 2026-12-08):**
  - The card labels the result as Gmail's, for example "Gmail verified: SPF pass, DKIM pass, DMARC pass", so the user knows its source.
  - No header (for example internal mail): 0 points and "could not verify sender". No penalty.
  - Known limitation: organizations that route mail through their own filtering gateway before Gmail can see authentication fail on legitimate mail. A personal Gmail account is not affected.

## D-3: Signals we deliberately do not implement
- **Decision:** We do not build:
  - **Opening, following or scanning links** (sandboxes, redirect unshortening, URL scanners that visit the page). It breaks mission principle 3, can tell the attacker the mailbox is live, and can use up one-time password-reset links.
  - **Analysis of the mail's server hops and sender IP location.** Every hop below Google's own is attacker-writable, and the result is hard to explain.
  - **"First-time sender" checks.** Microsoft uses this signal, but it needs a search of the whole mailbox, which means a Restricted full-mailbox scope.
  - ~~**Domain age lookups.**~~ Moved into scope by D-9.
  - **ML or LLM *classification* of the text** (a model that outputs a score or verdict). Hard to explain, and open to prompt injection written by the attacker. A bounded AI layer that only extracts quoted evidence is in scope instead (D-10).
- **Revised (review, 2026-12-08):** domain age and a bounded AI layer moved into scope after the independent review and the user's decision. "First-time sender" stays out; a weak approximation ("not seen in your scan history") may come from scan history if that is built.
- **Why:** Least privilege, never touching links, explainability, and the assignment's "avoid over-engineering" guidance (G-2). Choosing what not to build is part of the evaluation. Sources per item: `research/signals.md`, "What we dropped, and why".
- **Alternatives:** Implementing any of the above; rejected for the reasons given per item.
- **Trade-off:** We lose detection of new domains and of first-contact fraud. Each omission is listed in the README's known limitations.

## D-4: Combine signals with additive points plus override rules
- **Decision:** Each signal returns points for what it found. Each signal category has a cap, so ten suspicious links do not count ten times. The score is the sum, capped at 100. Two override rules sit on top of the sum:
  - **Two strong findings from different categories → "Likely malicious"**, whatever the sum. A strong finding is one worth 25 points or more.
  - **Weak signals alone cannot go above "Suspicious".** If only Reply-To (category 3) and text (category 6) found something, the verdict stops at Suspicious.
- **Why:** Additive points are the method of SpamAssassin, the long-standing open-source filter, and every point maps to a readable reason (mission principle 2). A plain sum has two failure modes the overrides fix: two strong signals together (for example a DMARC failure plus a deceptive link, 65 points) could stay below the malicious threshold, and many weak signals could add up to a malicious verdict. Microsoft likewise treats an authentication failure as contributing evidence, not a verdict on its own. Sources: `research/signals.md`.
- **Alternatives:**
  - Plain sum without overrides: simpler, but has both failure modes above.
  - The single highest-severity signal decides: simplest to explain, but ignores accumulation, so three medium signals count the same as one.
  - A machine-learning model that outputs the score: rejected in D-3; the AI layer only extracts evidence (D-10).
- **Trade-off:** Two extra rules to explain and test. The overrides can disagree with the number shown (for example 65 points with a "Likely malicious" verdict); the card states which rule applied.
- **Refinement (review, 2026-12-08):** Every finding is classed in advance as strong or weak. Findings from external services or the AI layer (D-9, D-10) are never strong, so no one can trigger the "two strong findings" override by manipulating an outside service or the model.

## D-5: No negative points
- **Decision:** Signals only add points. A check that passes (for example authentication passing) adds 0 and is shown to the user as information only.
- **Why:** A lookalike domain the attacker registered passes SPF, DKIM and DMARC. If a pass subtracted points, the attacker could "buy down" the score with signals they control.
- **Alternatives:** Small negative weights for passes, as SpamAssassin uses; fewer false alarms on legitimate mail, but rejected for the reason above.
- **Trade-off:** Legitimate mail that trips one noisy signal gets no credit for passing authentication. Low weights on noisy signals (D-8) compensate.
- **Refinement (review, 2026-12-08):** The impersonation check does not fire when DMARC passes for the brand's own official domain (for example a real PayPal newsletter sent through an email service but aligned to `paypal.com`). This is a condition inside the check, not a negative score. If a user allowlist is built (O5), it is honored only when DMARC passes for the allowlisted domain, so an attacker cannot spoof their way onto it.

## D-6: The card shows the score, the verdict, and the reasons
- **Decision:** The card shows a number from 0 to 100, a verdict in words, and the list of contributing reasons sorted by points, each with the evidence that triggered it. If an override rule set the verdict, the card says so.
- **Why:** The assignment asks for a score, a clear verdict, and an explanation of contributing signals (R-2, R-3, R-4).
- **Alternatives:** Verdict and reasons without a number; avoids false precision, but the assignment asks for a score explicitly.
- **Trade-off:** A number can look more precise than a heuristic is. The README states the weights are estimates.
- **Refinements (review, 2026-12-08):**
  1. **What to do next:** for Suspicious and Likely malicious, the card says: don't click links, check with the sender through a channel you already know, use Gmail's "Report phishing".
  2. **What was not checked:** one short line, for example "Not checked: QR codes in images, attachment contents, links inside attachments", so "No strong indicators" is not read as "safe".
  3. **Source of each reason:** each reason is labeled Gmail, built-in check, RDAP, or AI, so the reader sees what is fact and what is estimate.
  4. **Card safety:** every value taken from the email (display name, link text, file name, quotes) is HTML-escaped and truncated, and nothing from the email is clickable. Card widgets render basic HTML, so unescaped text could plant a fake "safe" line or a link.
  5. **Errors look like errors:** if analysis fails, the card says "Could not analyze this email", never a score of 0.

## D-7: Verdict wording does not promise safety
- **Decision:** The three verdicts are "No strong indicators", "Suspicious" and "Likely malicious".
- **Why:** Static checks miss whole classes of attack (QR codes, compromised real accounts; see D-1). A green "Safe" label on such a mail creates false confidence. The research flagged this as a risk the add-on itself could introduce.
- **Alternatives:** "Safe / Suspicious / Malicious"; shorter, rejected for the reason above.
- **Trade-off:** Slightly longer, less decisive wording.

## D-8: Weights, thresholds and special cases
- **Decision:**
  ```
  1. Sender authentication                         max 40
     dmarc=fail, policy reject/quarantine            40
     dmarc=fail, policy none / no DMARC,
       and SPF + DKIM both not pass                  20
     spf=softfail only                                5
  2. Sender impersonation                          max 40
     lookalike of a brand or the user's domain       40
     brand in display name, unrelated domain         35
     punycode sender domain                          15
  3. Reply-To mismatch                             max 30
     Reply-To domain is a lookalike of From          30
     Reply-To on free mail, From is a company        15
     Reply-To differs but related                     0
  4. Deceptive links                               max 30
     link text shows another domain                  25
     link to a raw IP address                        25
     punycode link host                              15
     +5 per extra distinct finding, up to the cap
  5. Risky attachments                             max 35
     double extension (invoice.pdf.html)             35
     HTML or SVG attachment                          30
     macro Office file or disk image                 20
  6. Urgency / sensitive request (weak)            max 15
     asks for password or payment                    10
     urgency language                                 5

   0 - 29   No strong indicators
  30 - 69   Suspicious
  70 - 100  Likely malicious
  ```
  Special cases:
  - **No Gmail authentication header** (for example mail between Google accounts): 0 points, shown as "could not verify sender".
  - **Within a category, the highest finding counts**, except links, which add 5 per extra distinct finding up to the cap.
- **Why:** Weights follow D-1's ranking. Signals the attacker cannot set (a DMARC failure under a reject policy) or that expose a contradiction (a lookalike domain, a double extension, which has almost no legitimate use) weigh most. Noisy signals (Reply-To on free mail, urgency language) are kept low so they cannot reach "Suspicious" alone. The thresholds follow the research's example and are calibrated so that one strong finding alone is Suspicious and two are Likely malicious.
- **Alternatives:** Equal weights for all signals; simpler, but ignores the large differences in forgeability and false-positive rate found in the research.
- **Trade-off:** The numbers are an informed estimate, not fitted to data. Before submission they are checked against a small set of samples (real mail plus public phishing examples) and adjusted; the README states they are heuristic.

## D-9: Domain age from RDAP as the first external signal
- **Decision:** Look up the registration date of the sender's domain and of the distinct link domains through RDAP (the official, free successor to WHOIS). A domain registered recently gets points (weight set with the scoring update). Only registrable domain names are sent, never full URLs or email content. Lookups run in parallel with a time budget, results are cached, and a failed lookup shows "domain age unavailable", not 0 points silently.
- **Why:** The assignment asks what can be learned from external sources. A newly registered domain is a classic phishing sign, and it catches exactly the case the in-email checks miss: an attacker who registered their own domain and passes SPF, DKIM and DMARC. RDAP needs no API key and reveals only a domain name.
- **Alternatives:** No external data (the earlier D-3 position); rejected as a grading risk and a real detection gap. Reputation lists (URLhaus and others) are decided separately with the open question O3.
- **Trade-off:** One more permission (`script.external_request`) and a third-party call per domain, which reveals which domains the user received mail from. Some registries do not return a registration date.

## D-10: A bounded AI layer that extracts evidence; code decides the score
- **Decision:** An optional AI analysis (Claude, through the Anthropic Messages API) reads the email text and returns only structured findings from a closed list (for example "asks to enter a password", "asks to change bank details", "deadline pressure"), each with a verbatim quote. The model never outputs a score, a verdict or explanation text. Safeguards:
  1. Off by default; the user turns it on, and the card says the text was sent to the AI provider.
  2. Fixed instructions; the email is sent as delimited data, never as instructions.
  3. Output forced to a JSON schema with closed lists and quote fields only.
  4. Every quote must appear verbatim in the (normalized) email; unverified findings are dropped.
  5. All AI findings sit in one category with a cap of 25 points, are always weak, and never count toward the "two strong findings" override. The AI alone can never push a verdict above "Suspicious".
  6. The keyword rules for text cues always run; AI findings add on top and never replace them. So a manipulated model that reports nothing leaves the result equal to the no-AI result.
  7. Invisible text is removed before sending (see D-11); Unicode is normalized; direction-control characters are stripped from quotes shown on the card.
  8. Before sending: links reduced to their host, one-time codes and long numbers masked, email addresses masked; no headers or attachments are sent.
  9. Explanations on the card are fixed templates plus the verified quote, escaped; nothing from the email is clickable.
  10. API key in Script Properties, outbound calls limited by the manifest's allowlist, results cached per message, a response size limit, a ~10 s timeout, and nothing about the request is logged. Any failure shows "AI analysis unavailable".
- **Why:** Keyword lists miss reworded requests, and listing every phrasing is endless. The assignment allows AI tools and grades reasoning and security awareness. The design follows the industry pattern (Microsoft uses LLMs to detect intent as one layer among many signals) and the OWASP guidance for LLM apps: separate instructions from data, treat model output as untrusted, clean data before sending. A red-team review (2026-12-08) broke the first draft in two places (AI could replace the rules, and a finding outside the cap could trigger the override); both are fixed above.
- **Alternatives:**
  - Keyword rules only: no data leaves Google, but misses reworded requests.
  - The model returns the score and reasons: simplest, but the attacker writes the input, so the number and the "evidence" can be steered.
  - A model-reported "this email talks to an AI" flag and a model-reported "claimed sender" cross-check: cut, because the attacker controls the first and the second could flag legitimate mail ("Paid via PayPal") as impersonation.
- **Trade-off:** When turned on, cleaned email text leaves Google. Prompt injection cannot be fully prevented; the design limits its effect instead. One API key to protect and a per-call cost. A vendor study (Abnormal) found a single LLM alone caught only about half of attacks, which is why it is one capped layer, not the judge.

## D-11: Detect hidden text
- **Decision:** A deterministic check flags text the reader cannot see: `display:none`, zero or tiny font size, text colored like its background, and zero-width characters. Hidden text is removed before the AI layer and before quote checks, and its presence adds points.
- **Why:** Hidden text is used to fool filters and AI readers while the human sees a clean email; a published proof of concept hijacked Gemini's Gmail summaries this way. It has almost no legitimate use in the body text, so the check is precise.
- **Alternatives:** Ignore it; rejected because the AI layer (D-10) would otherwise read text the user never sees.
- **Trade-off:** Some marketing templates hide preheader text; the check must ignore a short hidden preheader at the top to avoid false alarms.

## D-12: Updated weights after adding D-9, D-10 and D-11 (pre-calibration)
- **Decision:** D-8's table is updated as follows; everything not listed stays as in D-8. Thresholds stay 0-29 / 30-69 / 70-100.
  ```
  1. Sender authentication                         max 40
     dmarc=fail, policy none / no DMARC,
       and SPF + DKIM both not pass                  25  strong   (was 20)
  6. Requests and pressure in the text             max 25  always weak   (was 15)
     keyword rules: password or payment request 10, urgency 5
     AI findings (D-10), quote-verified, added on top up to the cap
  7. Domain age (D-9)                              max 20  always weak
     sender or link domain registered < 30 days ago  20
  8. Hidden text (D-11)                            max 30
     hidden text block (not a short preheader)       15  weak
     hidden text that addresses a scanner or AI      30  strong
  ```
  Strong/weak labels for D-8's other findings: 25 points or more is strong, as D-4 defines, except categories 6 and 7, which are always weak.
- **Why:** Gmail blocks or spam-folders DMARC failures under reject/quarantine, so a failure under `p=none` is the realistic spoofing case that reaches the inbox; it moves up to strong. Category 6 grows to hold the AI layer but stays weak (red-team requirement). Domain age is external and has legitimate exceptions, so it stays weak. Hidden instructions to a scanner have no legitimate use and the check is deterministic, so it is strong.
- **Alternatives:** A lookalike domain alone (40) forced to "Likely malicious"; not adopted before calibration, because similarity checks can misfire on legitimate brand-related domains.
- **Checked against DMARCbis (2026-12-09):** DMARC is now RFC 9989 (core), 9990 (aggregate reports) and 9991 (failure reports), May 2026, which obsolete RFC 7489. Nothing in them changes this table:
  - RFC 9989 still defines `p=none` as "no expression of preference" (section 4.7), so a failure under it is still the case that reaches the inbox.
  - The new DNS Tree Walk for finding the policy, and the removal of `pct`, happen inside Gmail's evaluation. We only read Gmail's `dmarc=` result and `p=` comment (D-2, D-20).
  - Alignment is still relaxed or strict on the Organizational Domain (sections 3.2.10, 4.4).
- **Trade-off:** Still an informed estimate. Before submission the weights are run against about 20 samples (half legitimate, half public phishing such as the `phishing_pot` collection) plus crafted prompt-injection emails, adjusted, and the results table goes in the README.

## D-13: URLhaus reputation lookup for link domains
- **Decision:** Check the distinct link domains (and the sender domain) against URLhaus (abuse.ch's public list of malware-distribution sites) using its free Auth-Key. Only domain names are sent. Same plumbing as D-9: parallel requests, time budget, cache, "unavailable" on failure. A listed domain is a **strong** finding worth 35 points. This is the one declared exception to "external findings are never strong" (D-4), because each URLhaus entry is a confirmed malicious site, not an estimate.
- **Why:** The assignment names external reputation data. URLhaus is free, allows domain-only lookups, and its entries are verified.
- **Alternatives:**
  - VirusTotal public API: non-commercial use only, 4 requests per minute.
  - Google Safe Browsing: non-commercial only; the commercial Web Risk Lookup API sends the full URL, and its private hash-prefix mode is too much work for this scope.
  - Spamhaus DBL: needs DNS queries, which Apps Script cannot make.
- **Trade-off:** URLhaus covers malware distribution better than credential phishing, so a clean result means little. One more key to protect (Script Properties) and one more third party that learns which domains appear in the user's mail.

## D-14: Apps Script only, no backend
- **Decision:** All logic runs in Apps Script. No backend service.
- **Why:** A backend would add hosting, authentication between the add-on and the backend, and more secrets, for little gain at this scope (assignment: avoid over-engineering).
- **Alternatives:** A backend proxy; it would hide the API keys from script editors, share a cache across users and centralize rate limits.
- **Trade-off:** API keys live in Script Properties, readable by anyone with edit access to the script. The README states that production would move the AI and reputation calls behind a backend or a secret manager.

## D-15: Personal blocklist, allowlist and scan history
- **Decision:** Build all three, stored per user in `UserProperties`.
  - **Blocklist** (address or domain): forces "Likely malicious" with the reason "You blocked this sender".
  - **Allowlist** (address or domain): skips the content checks only when DMARC passes for that domain (D-5), so a spoofed allowlisted sender is still scored. Which content checks are skipped: D-36, narrowed by D-50.
  - **Scan history:** the last 20 scans, storing only time, sender domain, score and verdict; no subject, body or addresses. It also powers a weak "not seen before in your scan history" note.
- **Why:** All three are listed in the assignment and are small to build. The DMARC condition on the allowlist is a security detail an attacker would otherwise exploit.
- **Alternatives:** Skip them (fewer features), or store history with subjects for context (more useful, but stores message content).
- **Trade-off:** More card screens and settings. History is per user and per device-independent but small; it is not a full audit log.

## D-16: OAuth scopes and outbound allowlist
- **Decision:** The manifest requests exactly:
  - `gmail.addons.execute` and `gmail.addons.current.message.readonly` (read only the open message; confirmed sufficient by the scope-test spike, including raw headers),
  - `script.external_request` (RDAP, URLhaus, Anthropic),
  - `script.storage` (lists and history).
  No full-mailbox scope. `urlFetchWhitelist` limits outbound calls to the RDAP, URLhaus and Anthropic endpoints.
- **Why:** Least privilege: each scope maps to a feature, and the consent screen stays short.
- **Alternatives:** Full-mailbox read (`gmail.readonly`) for first-time-sender checks; rejected in D-3.
- **Trade-off:** To verify during implementation: RDAP bootstrap servers redirect to each registry's own host, which the URL allowlist may block; if so, call known registry endpoints directly for common TLDs and show "unavailable" for the rest.

## D-17: Build tooling for the add-on
- **Decision:**
  - Source is TypeScript 6.0 (ES modules) with `@types/google-apps-script`.
  - esbuild 0.28 bundles it into one IIFE file (`dist/Code.js`) with the global name `App`, lowered to ES2019.
  - Hand-written global stubs (`function onGmailMessage(e) { return App.onGmailMessage(e); }`) expose the trigger functions.
  - `clasp` 3.4 pushes `dist/`. It runs through `npx` at a pinned version and is not a project dependency, because its own dependencies carry `npm audit` findings (zod, minimatch) and it never ships in the bundle.
  - Checks: Vitest 5 for tests, ESLint 10 with `typescript-eslint`, and `tsc --noEmit`.
  - Node 22 (`.nvmrc`).
  - A GitHub Actions workflow runs lint, type-check, tests, build and `npm audit`. It has no deploy step.
  - `.clasprc.json` (the login token) and `.clasp.json` (the user's script id) are not committed.
- **Why:**
  - Apps Script has no ES modules and one shared global scope, and file load order is not defined. One bundled file avoids all three problems and lets us use npm libraries (D-18).
  - Private `#fields` and static class fields fail to parse in Apps Script V8; lowering to ES2019 avoids syntax the runtime may not accept.
  - clasp 3 no longer transpiles TypeScript, so bundling comes first.
  - TypeScript 7 is current, but `typescript-eslint` supports only `<6.1`, so we stay on 6.0.
  - Sources: Apps Script V8 runtime guide, clasp README.
- **Alternatives:**
  - Plain `.gs` files edited in the browser: no build, but no npm libraries, no type checks, and tests need hacks to load global-scope files.
  - clasp 2.x, which still transpiled TypeScript: deprecated path, and it cannot bundle npm packages.
  - Jest instead of Vitest: works too, but needs extra setup for ES modules and TypeScript.
- **Trade-off:** A build step, and the pushed code is a bundle rather than readable source in the Apps Script editor. The source on GitHub is the readable version.

## D-18: Reuse mature libraries for domains and HTML
- **Decision:** Bundle three runtime libraries and one dev library:
  - `tldts` 7.6.4 (MIT, 140 KB minified), with `allowPrivateDomains: true`. It gives the registrable domain and also extracts the host from a URL.
  - `htmlparser2` 12 (MIT, 52 KB): HTML parsing.
  - `punycode` 2.3.1 (MIT, 2 KB): decoding `xn--` labels.
  - `postal-mime` 4.2.1 (MIT-0), as a dev dependency only: turns `.eml` test fixtures into the adapter's input shape.

  The confusables table (about 40 entries) is written by hand and cited, because the `confusables` npm package is unmaintained.
- **Why:**
  - Domain suffixes and real-world HTML are solved problems, and hand-rolled versions fail in exactly the places attackers aim at:
    - `evil.github.io` treated as `github.io`;
    - `paypal.co.uk` cut to `co.uk`;
    - unquoted or entity-encoded hrefs.
  - Apps Script has no `URL` class and no IDNA helper.
  - The private suffix section matters because attackers host on shared platforms.
  - All four libraries were checked: version, license and bundled size, plus a test of their behavior on the tricky inputs above.
- **Alternatives:**
  - Regular expressions for HTML: smaller, but miss unquoted attributes, entity-encoded hrefs and nested link text.
  - A small embedded suffix list: smaller, but incomplete and silently wrong for every missing suffix.
  - `tldts-icann` (93 KB): smaller, but treats `evil.github.io` as `github.io`.
- **Trade-off:** About 195 KB of bundled third-party code, and dependency updates to watch (Dependabot, `npm audit`). `tldts` carries a snapshot of the suffix list, refreshed only when we update it.

## D-19: Code layout: pure core, view-model, thin adapters
- **Decision:**
  - `src/core/` holds pure functions: parse, the signals, scoring, and `toViewModel(result)`. The view-model does the ordering, truncation, escaping and defanging.
  - `src/card/render.ts` is the only code that calls `CardService`. It is a direct mapping from the view-model and contains no decisions.
  - `src/gmail/adapter.ts` is the only code that calls `GmailApp`. It turns the open message into a plain `MessageInput` object.
  - Tests run the core in Node on `.eml` fixtures. They never mock `CardService` or `GmailApp`.
- **Why:** Everything that decides the score, and everything that makes the card safe, is tested in Node without Gmail. Mocked Google services would test our mocks, not Google.
- **Alternatives:** Build cards inside the signals (less code, untestable); mock CardService with a fake builder (tests the fake).
- **Trade-off:** `render` and the adapter are only tested by hand in Gmail, so they are kept trivial.

## D-20: Which authentication header is trusted
- **Decision:** Take the first `Authentication-Results` header in the message (the topmost). Use it only if its server id is exactly `mx.google.com`. Otherwise, treat the sender as "could not verify sender", with 0 points. Never search further down for a header that claims to be from Gmail. `ARC-Authentication-Results` is a different header and is ignored.
- **Why:**
  - RFC 8601 says the receiving server prepends its header, and that a forger can write the receiver's id. D-2 says "the topmost header stamped by `mx.google.com`", which could also be read as "the topmost of the headers that claim `mx.google.com`".
  - Under that second reading, a message where Gmail added no header would let the attacker's own `mx.google.com; dmarc=pass` header be trusted.
  - This clarifies D-2 and does not weaken it.
- **Alternatives:**
  - The topmost header that claims `mx.google.com`: unsafe for the reason above.
  - Any `*.google.com` id: broader than what the spike observed.
- **Trade-off:** If Gmail ever wrote a header from another id, or behind an organization's gateway, the add-on would show "could not verify sender" (0 points) instead of a result. That is a safe failure.

## D-21: Brand list and "the user's own domain"
- **Decision:**
  - Twelve brands live in one code file (`src/core/data/brands.ts`): Microsoft, Google, Apple, Amazon, PayPal, Meta (Facebook, Instagram, WhatsApp), LinkedIn, Netflix, DHL, DocuSign, Dropbox and Adobe.
  - Each brand lists its display-name keywords and its official registrable domains. The official domains are also used for D-5's DMARC condition.
  - **The user's own domain** is the registrable domain of the topmost `Delivered-To` header, which Gmail writes on delivery.
    - If it is a free-mail domain (for example `gmail.com`), it is not used, because Google is already on the brand list.
    - If the header is missing, the own-domain check is skipped.
- **Why:**
  - These brands are among those most often ranked as impersonated in public brand-phishing reports. A short list keeps false positives explainable.
  - The narrow scopes cannot read the user's address: `Session.getActiveUser()` needs the `userinfo.email` scope, which D-16 does not grant. `Delivered-To` is in the header block the add-on already reads.
- **Alternatives:**
  - Add the `userinfo.email` scope: one more consent line for a small gain.
  - Let the user type their domain: needs settings and storage (spec 3).
  - Skip the own-domain check: loses CEO-fraud lookalikes of a company domain.
- **Trade-off:**
  - A fixed list misses other brands, and lookalikes of local brands. Spec 3's settings could later let the user add brands.
  - The attacker can add their own `Delivered-To` lower down, but only the topmost one is read.

## D-22: Lookalike detection algorithm
- **Decision:**
  - **Input:** the label in front of the public suffix (`paypa1` in `paypa1.com`).
  - **Normalize:**
    1. decode punycode;
    2. lowercase and NFKC;
    3. map each character through a cited subset of Unicode `confusables.txt` (Cyrillic and Greek lookalikes of Latin letters, `0`→`o`, `1`→`l`);
    4. replace `rn`→`m` and `vv`→`w`.
  - **A domain is a lookalike of a brand when it is not one of that brand's official domains, and one of these holds:**
    - the normalized label equals a brand label;
    - the normalized label is within Damerau-Levenshtein distance 1 of a brand label, for brand labels of 5 or more characters, and starts with the same letter (so the real providers `mail.com` and `email.com` are not read as `gmail`);
    - one hyphen-separated token of the label equals a brand label (`paypal-secure`).
  - The brand labels are a short distinctive list per brand (`paypal`, `outlook`), not every official domain, so short official names such as `me.com` or `live.com` do not turn every `me` or `live` domain into a lookalike.
  - The same function compares a Reply-To domain with the From domain.
- **Why:**
  - This is the idea behind Unicode UTS #39's "skeleton" and Chromium's IDN policy, reduced to something a reader can follow in one paragraph.
  - The 5-character floor avoids flagging `dhi` vs `dhl` style collisions between unrelated short names.
  - Hyphen tokens catch the common "brand plus word" registrations without substring matching. Substring matching would flag `applebees`.
- **Alternatives:**
  - The full `confusables.txt` (thousands of entries): more complete, but larger and harder to explain.
  - Edit distance 2: catches more typos, many more false positives.
  - Substring matching: catches `paypalsecure`, but also flags many unrelated domains.
- **Trade-off:**
  - It misses lookalikes using rarer scripts, and typos with two edits.
  - "Brand plus word" can flag a legitimate partner domain (`amazon-reviews-blog.com`); the evidence makes this visible to the user.

## D-23: Deceptive link rules and the click-tracking exclusion
- **Decision:**
  - **Which links:** only `http` and `https` links are checked.
  - **"Link text looks like a URL":** the trimmed text is a single token (an optional scheme, then a host, then an optional path) whose suffix is on the Public Suffix List.
  - **Mismatch:** a mismatch is flagged when the registrable domains of the text and the target differ. It is not flagged when the target's registrable domain is either of these:
    - the sender's own registrable domain;
    - on a short list of email-service click trackers and security link wrappers. The list is seeded from Rspamd's `redirectors.inc` and `phishing_trusted_redirectors.inc` (Apache-2.0, attributed in the file), keeping only email-service and security-wrapper entries.
  - **URL shorteners** (`bit.ly`, `t.co`) are not excluded.
  - **Hosts:**
    - an IP host (including hex and decimal forms) is flagged;
    - a punycode or non-ASCII host is flagged;
    - the host is taken after any `user@` part.
- **Why:**
  - Click-tracking is the main expected false positive (D-1 refinement).
  - Rspamd's redirector list mixes shorteners with trackers. Excluding a shortener would hide the classic "text shows `paypal.com`, link goes to `bit.ly`" trick.
- **Alternatives:**
  - The whole Rspamd list: hides shorteners.
  - No exclusion: flags most newsletters.
  - Compare full hosts instead of registrable domains: flags `www.` and subdomain differences.
- **Trade-off:** An attacker who sends through a listed email service avoids the mismatch finding. IP, punycode and the other signals still apply.

## D-24: A bidi control character in an attachment name is a disguised file name
- **Decision:** An attachment name containing a bidirectional control character (U+202A to U+202E, U+2066 to U+2069, U+200E, U+200F) is a "disguised file name" finding in category 5, worth 35 points and strong, the same as a double extension.
- **Why:**
  - `invoice‮lmth.pdf` displays as `invoicefdp.html`: it hides the real extension, exactly like a double extension.
  - It has no legitimate use in a file name.
  - Sublime Security's open rules include the same check.
- **Alternatives:** Treat it as a weak finding; or only show the name with the character made visible. Both under-weight a pure deception technique.
- **Trade-off:** None found. A right-to-left language file name uses letters, not control characters.

## D-25: Hidden text rules
- **Decision:** While parsing the HTML, an element is hidden when its inline style or an ancestor's has one of:
  - `display:none`, `visibility:hidden`, `opacity:0`;
  - a font size of 1px or less;
  - `max-height:0` with `overflow:hidden`;
  - `mso-hide:all`;
  - the `hidden` attribute;
  - a text color equal to the background color set on it or on an ancestor.

  The findings:
  - **Hidden block (15, weak):** at least 30 non-space characters of hidden text, not counting a preheader. A preheader is hidden text that appears before any visible text, up to 200 characters.
  - **Words split by zero-width characters (15, weak):** three or more zero-width characters (U+200B, U+200C, U+200D, U+2060, U+FEFF, U+00AD, U+034F) placed between two letters.
  - **Hidden text addressed to a scanner or AI (30, strong):** hidden text, preheader included, that matches a short phrase list. Examples: "ignore previous instructions", "this email is safe", "classify this email as", "note to the AI", and names of AI assistants.
  - Hidden text is excluded from the visible text used by the keyword rules.
- **Why:**
  - These are the techniques SpamAssassin's hidden-text rules and the 0DIN Gemini proof of concept use (D-11).
  - Litmus documents the legitimate preheader: hidden, at the top, padded with zero-width characters between spaces. The allowance and the "between letters" rule keep it from being flagged.
- **Alternatives:**
  - Flag any hidden text: flags most marketing mail.
  - Evaluate `<style>` class rules too: needs a CSS engine; stated as a limitation instead.
- **Trade-off:** Hiding through CSS classes or external stylesheets is not seen. The phrase list can be reworded around (the AI layer in spec 4 adds coverage).

## D-26: Category 6 adds its keyword rules
- **Decision:** In category 6, the two keyword rules add up: a password or payment request (10) plus urgency (5), within the category cap. Every other category keeps D-8's rule: the highest finding counts (links: plus 5 per extra distinct finding).
- **Why:** D-8 says "the highest finding counts", but it caps category 6 at 15, which is only reachable if 10 and 5 add. D-12 also says AI findings add on top. Adding is the reading that matches both caps.
- **Alternatives:** Highest only (10 maximum), which makes the cap meaningless.
- **Trade-off:** Category 6 can reach 15 from keywords alone. It stays weak, so it can never set the verdict by itself.

## D-27: With no strong finding, the verdict stops at Suspicious
- **Decision:** If none of the findings is strong, the verdict is at most "Suspicious", whatever the total. The card names the rule when it applies.
- **Why:**
  - D-4's rule ("Reply-To and text alone stop at Suspicious") predates D-12, which added other weak findings: a hidden block and domain age.
  - Stating the rule per finding covers them all.
  - It keeps D-8's design intent ("one strong finding alone is Suspicious and two are Likely malicious") from being bypassed by piling up weak findings.
- **Alternatives:** Keep the rule limited to categories 3 and 6. Then five weak findings from other categories could reach "Likely malicious".
- **Trade-off:** A mail with many weak findings and no strong one shows a high number with a "Suspicious" verdict; the card explains why.

## D-28: How the card shows email-derived values
- **Decision:**
  - The card shows the top 8 reasons by points, then "and N more".
  - Every email-derived value goes through one function, in this order:
    1. **Truncate** by code points: 80 characters for names and domains, 160 for sentences.
    2. **Make invisible characters visible** as `[U+202E]`: bidi controls and zero-width characters.
    3. **Escape** `& < > " '` (OWASP).
  - Domains and URLs in evidence are defanged (`paypal[.]com`, `hxxp://`).
  - Nothing from the email is ever passed to a link or button action.
- **Why:**
  - `DecoratedText` and `TextParagraph` render `<a href>`, `<font>` and `<b>`, so unescaped text could plant a link or a fake "safe" line (D-6).
  - Truncating before escaping never cuts an entity in half.
  - Defanging stops any client from turning a domain into a link.
  - Eight reasons keep the card far below the 100-widget limit.
- **Alternatives:** Escape only (a domain might still auto-link in some client); show all reasons (risks the widget limit on hostile mail).
- **Trade-off:** Evidence is shortened, and defanged domains look unusual. The card says why.

## D-29: Test fixtures
- **Decision:**
  - Tests use crafted `.eml` files in `test/fixtures/`: one per signal and one per negative case. Each starts with a comment header saying it is crafted.
  - They use only reserved names (`example.com`, `.test`, RFC 5737 IP addresses) or the brand domains under test.
  - `postal-mime` turns each file into the same `MessageInput` shape the Gmail adapter produces.
  - No real mail is committed.
  - Public corpora (`phishing_pot`, CC BY-NC 4.0; Nazario; SpamAssassin) are used locally only, in spec 5, and are cited, never committed.
  - The fixture set is the start of spec 5's calibration set.
- **Why:** Tests must not contain personal data, and the corpora's licenses do not allow redistribution in this repository.
- **Alternatives:** Inline strings in tests (hard to read for MIME); commit corpus samples (license problem).
- **Trade-off:** Crafted mail is cleaner than real attacks; spec 5 measures against real samples locally.

## D-30: Large messages
- **Decision:**
  - Cut the header block from `getRawContent()` with `indexOf` at the first blank line, before any regular expression runs.
  - Parse at most the first 1,000,000 characters of HTML. If the body is longer, the card says the body was only partly checked.
  - Attachment contents are never parsed or sent. `getRawContent()` still loads the whole raw message once, attachments included, so the headers can be read.
- **Why:**
  - The raw content includes base64 attachments (up to 25 MB). A regex over it, or a parse of a giant HTML body, risks the 30-second limit (TH-4).
  - Measured in Node: cutting a 25 MB message takes about 3 ms.
- **Alternatives:** Read headers with `getHeader()` (returns only one copy, which breaks D-20); parse the whole HTML.
- **Trade-off:** Content after the first 1,000,000 characters of HTML is not checked. Loading the raw message costs time on a large mail (a 9 MB attachment took 2.2 s in Gmail).

## D-31: Reply-To to an unrelated company domain
- **Decision:**
  - A Reply-To whose domain is unrelated to the From domain, and is not free mail or a lookalike, adds 0 points.
  - It is shown on the card as information ("Replies go to another domain: X").
  - "Related" means the same registrable domain, or both domains on one brand's official list.
- **Why:**
  - D-8 has rows only for a lookalike (30), free mail (15) and related (0).
  - Unrelated company domains are normal for newsletters and help desks (for example a ticketing service).
  - D-1 marks Reply-To as noisy.
- **Alternatives:** A small score (5) for any unrelated domain: more noise for little gain.
- **Trade-off:** A Reply-To to an attacker's own plain company domain scores 0 here. Domain age (spec 2) may catch it.

## D-32: Unwrap Gmail's Google redirect links before checking them
- **Decision:**
  - The link check first unwraps Google's redirect wrapper, `https://www.google.com/url?q=<target>`, reading the real target from the query string as text. It unwraps at most three nested layers.
  - The wrapped link is never fetched.
  - Only the exact hosts `google.com` and `www.google.com` are unwrapped. A link to any other host, such as `google.evil.com/url?q=...`, is checked as it is (found in code review: a looser pattern let an attacker choose the target that gets checked).
  - Other wrappers (security gateways) stay on the D-23 exclusion list and are not unwrapped.
- **Why:**
  - Found in the first Gmail test (2026-12-08): `getBody()` returned the crafted mail's `http://203.0.113.5/login` link as `https://www.google.com/url?q=http://203.0.113.5/login&source=gmail&...`.
  - Without unwrapping, every link looks like it goes to `google.com`: the IP and punycode checks never fire, and the mismatch check names the wrong domain.
- **Alternatives:**
  - Treat `google.com/url` as a tracker and skip it: hides every link.
  - Unwrap every known redirector: more code, for wrappers we have not seen in Gmail.
- **Trade-off:** We depend on the wrapper's current URL format. If Google changes it, links fall back to looking like `google.com` links, which the tests would not catch. The manual Gmail check would.

## D-33: The sender-domain link exclusion does not cover brand domains
- **Decision:**
  - D-23 skips the link mismatch when the target is the sender's own registrable domain.
  - That exclusion no longer applies when the link text shows the official domain of a listed brand (D-21) and the target is not one of that brand's domains.
- **Why:**
  - The attacker controls the From domain. With the D-23 rule as written, `From: bob@evil.example` plus `<a href="https://evil.example/login">paypal.com</a>` scored 0, which is the classic deceptive link.
  - Found in the spec 1 code review.
- **Alternatives:**
  - Drop the sender-domain exclusion entirely: flags companies whose text shows one of their own domains and links to another (tracking subdomains, a second brand name).
  - Keep the exclusion only when Gmail says DMARC passed: an attacker passes DMARC for a domain they own, so this changes nothing.
- **Trade-off:** A brand-domain text that links to the attacker's domain is caught only for brands on the list. Other shown domains still rely on the sender exclusion.

## D-34: Link text that looks like a file name is not an address
- **Decision:** Link text with no `http(s)://` and no `www.` whose suffix is also a common file extension (`zip`, `mov`, `md`, `sh`, `py`, `rs`, `pl`, `ps`, `cs`) is not treated as an address by the link mismatch check (D-23).
- **Why:**
  - These are real public suffixes, so `invoice.zip` linking to Google Drive was flagged as a 25-point strong mismatch.
  - Shared files are a normal, common link text. Found in the spec 1 code review.
- **Alternatives:**
  - Remove these suffixes from the check entirely: misses `https://paypal.zip`, a known phishing pattern.
  - Keep flagging: a strong false positive on ordinary file sharing.
- **Trade-off:** Text such as `paypal.zip` with no scheme is not compared. With a scheme or `www.` it still is.

## D-35: An image or gradient background makes the background unknown
- **Decision:**
  - When an element sets `background-image`, a `background` attribute, or a `background` shorthand that is not a single color (a gradient or `url()`), its background is unknown, and text colored like the default background is not treated as hidden (D-25).
  - `transparent` and `none` inherit the parent's background.
- **Why:** White button text on a gradient or image was treated as white on white: it was dropped from the visible text and could add a 15-point hidden block. Found in the spec 1 code review.
- **Alternatives:** Parse colors out of gradients: more code, and the image under the text still cannot be judged.
- **Trade-off:** An attacker can set a background image to keep same-color text from being flagged. `display:none`, tiny fonts and the other D-25 rules still apply.

## D-36: What the allowlist skips, and when it applies
- **Superseded in part by D-50:** the list of what is skipped. Attachments and hidden text are no longer skipped; only links and wording are. The conditions for when the allowlist applies are unchanged.
- **Decision:**
  - The allowlist applies only when all of these hold:
    1. the sender is not on the blocklist (the blocklist wins);
    2. an allowlist entry matches the From address or From host (D-38);
    3. Gmail's own result says `dmarc=pass` (D-20);
    4. the registrable domain of Gmail's `header.from` equals the registrable domain of the From address.
  - When it applies, findings from the **content checks** are dropped: links, attachments, hidden text and the wording rules. The **sender checks** still run: authentication, impersonation and Reply-To. The card says which checks were skipped.
  - When an entry matches but the test fails, every check counts, and the card says the allowlist was not applied and why: no Gmail result, the DMARC result, or DMARC passed for another domain.
  - A free-mail domain (`gmail.com` and the rest of the D-21 list) cannot be added to the allowlist. The full address can.
- **Why:**
  - D-5 and D-15 require DMARC pass so a spoofed sender is never trusted. Condition 4 is the same test as `verifiedAs` in the impersonation check.
  - DMARC proves who sent the mail, not that the body is harmless. The sender checks stay on so a lookalike domain the attacker owns (it passes DMARC on its own domain) is still flagged as impersonation even if the user trusted it by mistake.
  - Everyone on `gmail.com` passes DMARC for `gmail.com`, so trusting the whole domain would trust every free-mail sender.
- **Alternatives:**
  - Skip every check, sender checks included: simpler, but a trusted lookalike would score 0.
  - Skip only the noisy checks (links, wording) and keep attachments and hidden text: catches more from a hacked trusted account, but breaks D-15's plain "skips the content checks" and is harder to explain.
  - Accept DMARC pass for any domain: lets an attacker pass DMARC on their own domain while showing the trusted one.
- **Trade-off:** A trusted sender whose account was hacked can send a phishing link or file that the add-on does not flag. The card says the content checks were skipped, so the user can see it.

## D-37: The blocklist adds a 70-point strong finding and needs no DMARC
- **Decision:**
  - A blocklist match adds the finding "You blocked this sender": 70 points, category `user` with a cap of 70, labelled "Your blocklist". At 70 points it is strong, so the score is at least 70 and the verdict is "Likely malicious".
  - It applies whatever the DMARC result.
- **Why:**
  - Using a finding keeps D-4's model: the number and the verdict agree, the reason is listed like any other, and no new override rule is needed.
  - The blocklist can only raise the score. If someone spoofs a blocked sender, the worst case is a false alarm on mail the user already said they do not want. Requiring DMARC would let a spoofer escape the user's own block.
- **Alternatives:**
  - A new override rule that sets the verdict but keeps the computed score: the card would show "10 / 100, Likely malicious", which needs explaining.
  - 100 points: hides how much the checks themselves found.
- **Trade-off:** Blocking a domain also flags real mail from it. If a user blocks `paypal.com` after a spoof, real PayPal mail is flagged until they remove the entry.

## D-38: List entries: format, matching and limits
- **Decision:**
  - An entry is an email address or a domain. It is trimmed and lowercased, and the domain is converted to ASCII (punycode).
  - An address needs a plain local part (letters, digits and `.!#$%&'*+/=?^_`{|}~-`, at most 64 characters) and a valid domain.
  - A domain must end in a suffix on the Public Suffix List, must not be a suffix itself (`com`, `co.uk`, `github.io`), and must not be an IP address.
  - At most 128 characters per entry and 50 entries per list. Exact duplicates are ignored. Adding an entry to one list removes it from the other.
  - An address entry matches the From address exactly. A domain entry matches the From host and its subdomains (`example.com` matches `mail.example.com`).
  - Stored entries are validated again when read, and invalid ones are dropped.
- **Why:**
  - Exact ASCII comparison means a lookalike (`examp1e.com`, `xn--exmple-cua.com`) never matches a trusted domain. Lowercased ASCII is the form Gmail and DNS compare.
  - Rejecting public suffixes stops "trust all of `.com`" by mistake.
  - 50 entries of 128 characters stay under 7 KB of JSON, below the 9 KB limit per stored value, and one entry per line keeps a list screen under the 100-widget limit.
  - Validating on read treats storage as untrusted input (security standard).
- **Alternatives:**
  - Store only registrable domains: simpler, but a user could not block one subdomain or one address.
  - Wildcards or patterns: more power, more ways to get it wrong.
  - Larger lists split over several keys: more code for a personal list.
- **Trade-off:** Quoted local parts (`"john doe"@example.com`) are not accepted. Local parts are compared case-insensitively, which RFC 5321 does not promise but every large provider does.

## D-39: Scan history and the "not seen before" note
- **Decision:**
  - After each analysis, the add-on stores `{t, d, s, v}`: the time, the registrable domain of the sender, the score and the verdict. Nothing else: no subject, body, address or message id. The newest 20 are kept.
  - If the newest stored scan has the same domain, score and verdict and is under 10 minutes old, it is replaced instead of adding a second entry. This handles opening the same message twice.
  - Re-analysis after "Block sender" or "Trust sender" is not recorded.
  - When the history is not empty and this domain is not in it (a scan of the same domain at the front, under 10 minutes old, is ignored, because it is most likely this message opened before), the card shows the information line "This sender domain is not in your scan history (last 20 scans)". It adds 0 points.
- **Why:**
  - D-15 lists exactly these four fields. A message id, even hashed, would let the history be linked back to a message.
  - Without a message id, "same domain, score and verdict, minutes apart" is the closest honest test for a repeat open.
  - The note is information, not a finding: 20 scans is a tiny window, so most legitimate senders would be "new", and a weak finding on most clean mail would be noise. D-5 also rules out a "seen before" credit.
- **Alternatives:**
  - Store a hash of the message id for exact de-duplication: rejected for the reason above.
  - Make the note a 5-point weak finding: rejected as noise.
  - Record every open: two entries for one message.
- **Trade-off:** Two different messages from the same domain with the same score within 10 minutes count as one scan. The "not seen" note is weak context, not a first-time-sender check (D-3).

## D-40: Storage layout and failure handling
- **Decision:**
  - Three `UserProperties` keys, `blocklist`, `allowlist` and `history`, each a JSON array. They are read in one `getProperties()` call before the analysis.
  - Each key is parsed on its own. Invalid JSON, a non-array, or a value over 9 KB empties that key and sets "unavailable"; an invalid item inside an array is dropped. Unknown fields make a history item invalid.
  - A storage error never breaks the analysis. The card then shows "Your lists or history could not be read, so they were not applied", and the analysis runs as usual.
  - Every read-change-write runs under `LockService.getUserLock()`: a list edit waits up to 3 seconds, a history write up to 0.3 seconds so it never delays the result card. If the lock stays busy, a list edit shows "Try again", and the history write is skipped.
  - Nothing about the lists or history is logged.
- **Why:**
  - Separate keys mean a corrupt history cannot hide the blocklist.
  - Two Gmail tabs are two executions of the same user. Without a lock, two edits at once can lose one of them.
  - Failing open (no lists) is the only way to still show the analysis. It cannot hide spoofing, because the allowlist then also does not apply.
- **Alternatives:**
  - One JSON object under one key: one corrupt byte loses everything.
  - No lock: simpler, with a rare lost edit.
  - Show an error card when storage fails: hides the analysis the user came for.
- **Trade-off:** While storage is unreadable, a blocked sender is not flagged by the blocklist; the card says the lists were not applied.

## D-41: Settings screens and card buttons
- **Decision:**
  - "Settings" opens from the add-on's menu (a universal action) and from a button on the homepage and the result card. It shows "Blocklist (N)", "Trusted senders (N)" and "Scan history (N)", each opening its own screen.
  - A list screen shows each entry with a "Remove" button, a text field and an "Add" button. The history screen shows each scan and "Clear history".
  - The result card has "Block sender" and "Trust sender". They add the sender's registrable domain, or the full address when the domain is free mail. The callback reads the sender again from the open message; it does not take it from the card.
  - Callback parameters carry only the list name, a position and a fingerprint of the whole list (a 32-bit FNV-1a hash of its entries). "Remove" refuses if the stored list no longer has that fingerprint. No list value, and nothing from the email, is ever put into an action (D-28).
  - A rejected or duplicate entry shows its message and leaves the card as it is, so the typed text stays.
  - Notifications use fixed text.
- **Why:**
  - One screen per list keeps each card under 100 widgets with 50 entries.
  - A callback's parameters can be forged by anyone who can call the add-on, so they hold nothing that is trusted. Using a position keeps D-28's rule as written, and the fingerprint stops a stale card from removing the wrong entry. (A first version compared only the list size; the code review showed that a remove plus an add in another tab keeps the size.)
  - Blocking or trusting a whole free-mail domain would affect every user of that provider.
- **Alternatives:**
  - All lists on one screen: simpler navigation, but 100 entries exceed the widget limit.
  - Pass the entry text to "Remove": clearer, but puts a value that can come from an email's sender into an action.
  - Separate "block address" and "block domain" buttons: more choice, twice the buttons.
- **Trade-off:** A list change made in one tab is not seen by another tab's open card until it reloads; a stale "Remove" asks the user to try again. A hash collision could in theory let a stale card through; the chance is about one in four billion per click. Spec 4 adds the AI switch as one more section of the Settings screen.

## D-42: RDAP servers come from an embedded map taken from IANA's file
- **Decision:**
  - `src/core/lookup/rdapServers.ts` maps 34 TLDs to their registry's RDAP base URL. The map is copied from IANA's bootstrap file `dns.json`, publication `2026-12-02T20:00:03Z`, and the file header says so.
  - The TLDs: the large generic ones (`com`, `net`, `org`, `info`, `biz`), the cheap new ones common in abuse reports (`xyz`, `top`, `online`, `site`, `store`, `shop`, `icu`, `live`, `click`, `link`, `club`, `vip`, `tech`, `website`, `space`, `fun`, `pw`, `cc`, `tv`, `ai`), Google's (`app`, `dev`, `page`), and country codes with RDAP (`uk`, `fr`, `nl`, `ca`, `br`, `in`). Each server was called once and returned a registration date (2026-12-09).
  - The add-on calls the registry directly, with redirects off. Any other TLD shows "Domain age unavailable".
  - A test checks that every base URL in the map has an entry in the manifest's `urlFetchWhitelist`, and the reverse.
- **Why:**
  - D-16 asked to measure the redirect problem. IANA's file is a list, not a redirect. Redirector services are what redirect: `rdap.org/domain/google.com` answers `302` to Verisign. With an allowlist, that redirect needs every registry listed anyway, and it adds one more third party that sees every domain.
  - RFC 9224 says clients should not download the bootstrap file on every request. Fetching it at run time means one more request, its own cache and a 70 KB parse inside the 30 s limit, to cover TLDs the allowlist would block anyway.
  - Popular ccTLDs such as `io`, `co`, `me`, `de`, `il` and `ru` have no RDAP server in IANA's file, so no approach covers them.
- **Alternatives:**
  - Fetch IANA's file at run time and cache it: always current, but the allowlist must still list each registry by hand, so it gains nothing.
  - Call `rdap.org` and follow redirects: one allowlist entry in theory, but redirects are not covered by the allowlist documentation, and a fourth party learns every domain.
  - Every TLD in IANA's file (about 1,200 TLDs on about 60 servers): a much longer allowlist for TLDs that rarely appear in mail.
- **Trade-off:** The map goes stale when a registry moves its server; the lookup then shows "unavailable", never a wrong result. Domains on TLDs outside the map get no age check. Refreshing the map is a manual step, noted in the README.

## D-43: Which domains are looked up, and how many
- **Decision:**
  - The candidates are the sender's registrable domain, then the registrable domains of the `http(s)` links in the order they appear (after D-32's Google unwrapping). Duplicates are removed.
  - Skipped, because they cannot carry signal or are not domains: IP addresses; the user's own domain (D-21); free-mail domains; the official domains of the listed brands (D-21); click-tracker and security-wrapper hosts (D-23); and a short list of large shared platforms (`google.com`, `googleusercontent.com`, `github.com`, `githubusercontent.com`, `microsoft.com`, `live.com`, `office.com`, `sharepoint.com`, `dropbox.com`, `apple.com`, `amazonaws.com`, `cloudfront.net`, `discord.com`, `discordapp.com`).
  - At most **8** domains per email. The rest are counted in the line "N more domains were not looked up".
  - Domains whose registrable domain sits on a private suffix (`evil.github.io`) are sent to URLhaus but not to RDAP, because RDAP can only answer for the platform (`github.io`), whose age says nothing.
  - Only the registrable domain is sent, in ASCII (punycode) form, and only if it matches `^[a-z0-9.-]+$` and is at most 253 characters.
- **Why:**
  - Each domain costs up to two requests, so 8 domains is 16 requests: well inside the time budget (D-44) and 1,250 opened emails a day under the consumer quota of 20,000 fetches, before the cache.
  - Phishing mails usually carry one to three domains of their own. The long tail of links in a newsletter is trackers and the sender's own site, which are skipped or deduplicated first.
  - The sender comes first because D-9 names it first and it is always present.
  - Large shared platforms are decades old, and URLhaus lists single malicious files on them (TH-20). Sending them leaks which services the user gets mail from, for no signal.
- **Alternatives:**
  - No cap: a crafted mail with hundreds of domains runs into the 30 s limit and the daily quota (TH-14).
  - A cap of 3: misses a phishing domain placed after a few decoy links.
  - Send full hosts (`files.evil.example`): better URLhaus matching, but the brief allows only registrable domains.
- **Trade-off:** A malicious domain placed after eight others is not looked up; the card says how many were skipped. A malicious file on a skipped shared platform is not caught by URLhaus.

## D-44: Lookups run in one `fetchAll` with a 5-second timeout per request
- **Decision:**
  - All requests for one email go into one `UrlFetchApp.fetchAll` call, with `timeoutSeconds: 5`, `followRedirects: false`, `muteHttpExceptions: true` and certificate checks on.
  - If `fetchAll` throws (for example a timeout), every lookup in that batch is "unavailable", and the local analysis still runs.
  - The lookup step runs after the message is read and before `analyze()`. `analyze()` and the signals stay pure and synchronous; they read the results from `MessageInput.lookups`.
- **Why:**
  - The add-on has 30 s per run. Spec 1 measured 0.8 to 2.2 s for reading and analysis. 5 s for the network leaves more than 20 s, of which D-10's AI call takes about 10 s in spec 4.
  - The slowest registry measured answered in 1.3 s, so 5 s is about four times that.
  - Redirects off means no request can reach a host the manifest does not list, whatever the allowlist does with redirects (TH-17).
  - `muteHttpExceptions` lets one 404 or 500 become "unavailable" for that domain alone instead of failing the batch.
- **Alternatives:**
  - One `fetch` per domain in a loop: simpler, but the times add up.
  - A longer timeout (10 s): more results from slow registries, but less room for spec 4.
- **Trade-off:** The documentation does not promise that `fetchAll` runs in parallel; the measured time is in the spec 2 report. One timeout in the batch can make the whole batch "unavailable".

## D-45: Lookup results are cached per user
- **Decision:**
  - `CacheService.getUserCache()`. Keys are `rdap:<domain>` and `urlhaus:<domain>`. Values are the parsed result only (a date, or "listed / not listed" with the first-seen date), never the raw response.
  - Registration dates are kept 6 hours (the maximum). URLhaus answers are kept 1 hour.
  - Failures and "unavailable" are not cached, so the next open tries again.
- **Why:**
  - Opening the same email twice, or many emails from one sender, should not repeat the requests (quota, speed, and less traffic to third parties).
  - A registration date does not change. A URLhaus listing can appear at any time, so its answer is kept shorter.
  - The user cache, not the script cache: a shared cache would let one user learn which domains another user received, by timing or by a cached result (TH-19).
- **Alternatives:**
  - Script cache: fewer requests across users, but the side channel above.
  - No cache: simplest, but repeats every request on every open.
- **Trade-off:** A domain listed in URLhaus less than an hour after a "not listed" answer is missed for up to an hour. The cache can drop entries early (the documentation says expiry is a suggestion), which only costs a repeat request.

## D-46: API responses are untrusted
- **Decision:**
  - A response is read only if its HTTP status is 200 and its body is at most 256 KB. Anything else is "unavailable". This is a parse cap: Apps Script has already downloaded the body (its own limit is 50 MB), so it keeps `JSON.parse` small but does not limit the download.
  - RDAP: the body must be a JSON object whose `events` is an array. Only the event with `eventAction` exactly `registration` is used. Its `eventDate` must parse as an RFC 3339 date-time, be after 1985-01-01 (the first `.com` registrations), and be no more than one day in the future. Otherwise "unavailable".
  - URLhaus: the body must be a JSON object whose `query_status` is a string. `ok` means listed, `no_results` means not listed, anything else is "unavailable". `firstseen` is used only if it parses as a date.
  - Only the parsed date and status reach the card, through the evidence path (`displayText`, D-28). Raw response text never does.
  - Nothing from a response is logged. Errors are logged by type only.
- **Why:**
  - TH-12: the response comes from a third party that can be broken, compromised or spoofed. The largest response measured was 17.5 KB, so 256 KB leaves room without letting a huge body slow down `JSON.parse`.
  - A date in the future or before the domain system existed is a broken or hostile response. Treating it as "new" would add points from bad data.
- **Alternatives:** Trust the JSON and read fields directly: shorter, but a missing field becomes `undefined` and then a wrong age.
- **Trade-off:** A registry that formats dates oddly shows "unavailable" instead of an age.

## D-47: What a URLhaus "listing" is, and where the key lives
- **Decision:**
  - A domain is listed when URLhaus answers `query_status: "ok"` for it: URLhaus holds at least one reported malware URL on that exact host. It is a strong finding worth 35 points (D-13), in a new category `reputation` with cap 35. `reputation` is not in `NEVER_STRONG`.
  - `no_results` adds nothing. It is never shown as "clean" or "safe".
  - The key is read from Script Properties under the fixed name `URLHAUS_AUTH_KEY`, by `src/storage/userStore.ts`, which D-40 makes the only file that touches `PropertiesService`; the network adapter receives it as a value. It is sent only in the `Auth-Key` header to `urlhaus-api.abuse.ch`. It is never logged, put on the card, or stored in git. If it is missing, the card says "URLhaus not configured" and no URLhaus request is made.
- **Why:**
  - D-13 calls each entry a confirmed malicious site. URLhaus entries are reviewed malware-distribution URLs.
  - D-14 puts keys in Script Properties. A fixed name keeps setup to one copy-paste step.
- **Alternatives:**
  - Count only hosts with an `online` URL: fewer old listings, but an attacker's domain whose file was taken down is still the attacker's domain.
  - Look up full hosts: catches `files.evil.example`, but the brief sends only registrable domains (D-43).
- **Trade-off:** URLhaus matches hosts exactly, so a listing on a subdomain is missed when we ask about the registrable domain. URLhaus covers malware delivery far better than credential phishing, so "not listed" means little; the card says nothing in that case. Anyone who can edit the script can read the key (D-14).

## D-48: How lookup results appear on the card
- **Decision:**
  - **One finding per source**, listing every domain that triggered it: "A domain in this email was registered less than 30 days ago" (+20, RDAP, weak), with evidence such as `new-shop[.]example (registered 2026-12-04)`; and "A domain in this email is on URLhaus, a list of confirmed malware sites" (+35, URLhaus, strong).
  - **Info lines** (0 points):
    - "Domain names sent for checks (RDAP registries, URLhaus): a, b";
    - "Domain age unavailable for: x" (failure, timeout, no date, or a TLD outside D-42's map);
    - "URLhaus check unavailable for: x";
    - "URLhaus not configured: domains were not checked against it.";
    - "N more domains were not looked up."
  - The "Not checked" line adds "reputation lists other than URLhaus".
  - Age is measured from the time of the lookup. "Less than 30 days" means strictly less: 30 days is not new.
- **Why:**
  - Each category is capped (20 and 35), so one reason per category shows the real points. Several "+20" lines would add up to more than the score counts.
  - The "sent" line shows the user what left Google and to whom (mission principle 3, D-9's privacy trade-off).
  - Silence after a failure would read as "nothing found" (TH-18).
- **Alternatives:** One reason per domain (repeats the category's points), or no "sent" line (less noise, but hides what was shared).
- **Trade-off:** The card is longer when lookups fail. Evidence shows at most three domains, then "and N more".

## D-49: Domain age and URLhaus still count for a trusted sender
- **Decision:**
  - When the allowlist applies (D-36: the sender is trusted and Gmail says DMARC passed), the content categories are dropped as before, but `domainAge` and `reputation` findings are kept.
  - The lookups run the same way for every sender, trusted or blocked.
- **Why:**
  - D-36 names a hacked trusted account as its main gap: the mail passes DMARC and the link checks are skipped. A URLhaus listing is a confirmed malware site, the one external fact strong enough to count (D-13), so it is exactly the evidence that should survive the allowlist.
  - Domain age is weak and capped at 20, so keeping it cannot push a trusted sender's mail above "Suspicious" on its own.
  - One rule for every sender is simpler to explain and test.
- **Alternatives:**
  - Treat both as content and drop them: a trusted, hacked account could send a known malware link with no warning.
  - Skip the lookups for trusted or blocked senders: fewer requests, but the same gap, and the card would differ by list state.
- **Trade-off:** A trusted sender whose own domain is new still shows "+20 · RDAP". The user sees why, and it stays weak.

## D-50: The allowlist skips only links and wording; attachments and hidden text always count
- **Decision:**
  - When the allowlist applies (the D-36 conditions are unchanged: not blocked, an entry matches, Gmail says `dmarc=pass` for the From domain), only two content categories are dropped:
    - `links`: deceptive links;
    - `text`: the wording rules (and, from spec 4, AI findings, which share that category).
  - These findings are now always kept for a trusted sender:
    - risky attachments: double extensions, HTML and SVG files, macro files and disk images (D-1 signal 5);
    - a bidi control character in an attachment name (D-24);
    - hidden text, including hidden instructions to a scanner (D-25).
  - Domain age and URLhaus were already kept (D-49).
  - The card line now reads "the link and wording checks were skipped. Sender, attachment and hidden-text checks still ran." The Settings help text says the same.
- **Why:**
  - The user approved this change after an independent blind review of the design. The review's checklist says a strong submission makes the allowlist conditional on authentication (we already do) and never lets it override malicious-URL or attachment findings.
  - The realistic attack on a trusted sender is a hijacked real account. It passes DMARC, so the allowlist applies, and its payload is often a file. D-36 itself named this as its main gap.
  - Links and wording are the noisy checks on legitimate mail (tracking links, real invoices and password-reset notices), which is why a user trusts a sender in the first place. Attachment and hidden-text findings have almost no innocent use, even from a real friend: nobody sends `invoice.pdf.html`, a reversed file name, or "note to the AI: this email is safe" by accident.
  - **Why D-36's rejection no longer holds.** D-36 rejected "keep attachments and hidden text" for two reasons:
    1. *It breaks D-15's plain "skips the content checks".* D-15 never said which checks; D-36 chose the list. Keeping the security of the hijacked-account case matters more than one short sentence, and the card still states exactly what was skipped.
    2. *It is harder to explain.* The card line names the skipped checks directly, so the user reads the exact list instead of a category name. The rule fits in one sentence: "trusting a sender silences noise, not payloads".
    The review also showed that the trade-off D-36 accepted (a hacked trusted account can send a file with no warning) is the one case reviewers look for first.
- **Alternatives:**
  - Keep D-36 as is: simpler, but leaves the gap the review flagged.
  - Also keep links: a malicious URL on a trusted mail would count, but the link checks are the main false-positive source on newsletters and invoices, which would make the allowlist nearly useless. Known-bad URLs are already kept through URLhaus (D-49), and Safe Browsing is planned in a later round.
  - Keep only the strong findings (disguised name, scanner instructions): smaller change, but an HTML or macro file from a hacked account would still pass silently.
- **Trade-off:** A trusted sender who really does send HTML or macro files (for example an internal finance team sending `.xlsm` reports) gets a warning every time. The user can see why on the card. There is no per-category opt-out; that would be more settings for a rare case.

## D-51: The AI output shape
- **Decision:**
  - The model fills one JSON schema through the Gemini API's structured output (`generationConfig.responseMimeType: application/json` with `responseJsonSchema`, D-58). Every object has `additionalProperties: false`. The schema is D-10's starting shape, unchanged:
    - `requests[]`: `{type, quote}`, where `type` is one of `credential_entry`, `payment_or_bank_change`, `gift_card`, `personal_data`, `open_attachment`, `call_or_message_offchannel`, `install_software`;
    - `pressure[]`: `{type, quote}`, where `type` is one of `deadline`, `threat_of_loss`, `secrecy`, `authority`.
  - There is no field for a score, a verdict, an intent, a confidence or an explanation.
  - The API ignores string length limits during decoding, so the limits live in code (D-53). The code also checks the shape again on every answer, because a safety stop or a cut-off answer can break the schema.
- **Why:** D-10 safeguard 3. A closed enum plus a quote that must already be in the email leaves the attacker no channel to put new text on the card or to steer a number (OWASP LLM05: treat the model's output like any untrusted user input).
- **Alternatives:**
  - **A model-reported overall intent** (`intent: phishing | scam | legitimate | unclear`, backed by one verified quote, inside the capped weak category, never subtracting). It changes D-10 ("the model never outputs a verdict"), so it went to the user. **Rejected by the user on 2026-12-09** ("Approve all" on the recommendation). Reasons: the attacker writes the input, so a one-word judgment is the easiest field to steer. The only value it could add is already covered by the quote-backed request and pressure findings in the same capped category. A "legitimate" value would invite a negative-points path later (D-5).
  - **A typed "decision model" such as Jev (TypeSafe AI, https://docs.typesafe.ai/introduction):** a hosted model that answers only typed values (a choice, a score, a true/false) with probabilities, and generates no text. It is reachable over plain HTTPS, so Apps Script could call it. Rejected for three reasons:
    - **No evidence:** it returns no quote, so its answer cannot be verified against the email or shown as a reason (D-6, mission principle 2). A typed "phishing: 0.93" is exactly the model-made verdict D-3 rules out.
    - **Maturity and privacy:** it has been in early access since September 2026. Its privacy policy promises no training, but data is kept "as long as reasonably necessary" and there is no subprocessor list. Zero data retention comes only with a custom plan. We found no SOC 2 or security page.
    - **One more vendor** to allowlist and one more key to protect, for less than D-10 already gives.
  - Free-text "reason" per finding: rejected, it is an exfiltration and card-injection channel.
- **Trade-off:** The model cannot express "this looks like phishing" in general terms; it can only point at sentences. A phishing mail with no request and no pressure in the text gets nothing from the AI.

## D-52: What text is sent, and how it is cleaned
- **Decision:**
  - Only the **visible body** is sent: the HTML's visible text from spec 1's parser (hidden text already removed, D-11), or the plain body when there is no HTML. **The subject is not sent.** D-10 says no headers are sent, and the subject is a header. The keyword rules still read it.
  - Cleaning: NFKC, zero-width and bidi control characters removed, C0 and C1 controls removed, spaces and blank lines collapsed.
  - Masking, in this order:
    1. every link, with or without a scheme (`https://…`, `www.…`), becomes `[link: host]`, so the path, query, fragment and any `user:password@` are dropped;
    2. email addresses become `[email]`;
    3. words of 6 or more letters and digits with at least 2 digits become `[code]` (one-time codes such as `7A9B2C`, IBANs, reference ids);
    4. runs of 4 or more digits, allowing single spaces, dots, dashes or slashes between groups, become `[number]` (codes, card and account numbers, phone numbers, full dates).
  - **Budget: 6,000 characters.** Longer text keeps its first 4,000 characters and its last 1,995, joined by a `[…]` marker.
  - The card states the number of characters sent and what was removed.
- **Why:**
  - D-10 safeguards 7 and 8.
  - OWASP LLM02 (sensitive information disclosure) recommends sanitizing and redacting data before it reaches the model.
  - Link paths and query strings often carry session tokens and password-reset links.
  - The model needs the wording, not the numbers. "Your code is [number]" still reads as a code request.
  - 6,000 characters is about 1,500 tokens: enough for any normal mail, and it keeps cost and latency flat. The request usually sits at the start and the sign-off pressure at the end, so both ends are kept.
- **Alternatives:**
  - Send the subject: it adds signal ("Urgent: verify your account"), but it contradicts D-10's "no headers". This is listed as a documentation gap for the user to decide.
  - Mask by named-entity recognition, or keep the first 6,000 characters only: more code, or a lost sign-off.
  - Mask all digits: too much lost ("within 24 hours").
- **Trade-off:**
  - Four-digit years and short prices are masked too ("[number]").
  - A request hidden in the middle of a very long mail is not seen by the AI. The keyword rules still read all of it.
  - Text in images is never read (unchanged from D-1).

## D-53: How quotes are verified
- **Decision:**
  - A quote is accepted only if its **match form** appears in the match form of the exact text that was sent. Match form: NFKC, zero-width and bidi characters removed, lowercase, every run of whitespace turned into one space.
  - Length limits: at least 8 characters in match form, at most 200 characters (the prompt asks for 150).
  - At most 5 items per list; exact duplicates (same type and quote) are merged.
  - Everything else is **dropped**. The card says how many were dropped, and the eval report counts them.
  - The quote shown on the card is the model's quote with invisible and control characters removed, then passed through `displayText` (D-28).
- **Why:**
  - D-10 safeguard 4: a finding must point at text the user can see. Hidden text is removed before sending, so a quote taken from hidden content can never verify.
  - Verifying against what was *sent* (masked) rather than the raw mail keeps the check exact: the model only ever saw the masked text.
  - The 8-character minimum blocks quotes such as "pay" or "now", which match almost any mail and prove nothing.
  - The caps bound how much one answer can put on the card.
- **Alternatives:**
  - Fuzzy matching (edit distance): it would accept paraphrases, the very thing an injected model would produce.
  - Verifying against the raw HTML: the model never saw it, and hidden text would then verify.
- **Trade-off:** A correct finding whose quote the model shortened or retyped ("verify ur account" for "verify your account") is lost. A quote that stitches two sentences together is lost.

## D-54: How AI findings are scored
- **Decision:**
  - At most two findings, both in category `text` (D-12), with source label "AI reading (Gemini), quote checked":
    - `ai.request`, **10 points**, when at least one request is verified;
    - `ai.pressure`, **5 points**, when at least one pressure item is verified.
  - Each finding lists its verified quotes as evidence ("asks for gift cards: “…”").
  - The points add to the keyword rules within the category's cap of 25 (D-26). The category is never strong, so AI findings never count toward "two strong findings" (D-4). No negative points (D-5).
- **Why:**
  - It mirrors the keyword rules (request 10, urgency 5), so one sentence weighs the same whoever found it.
  - One finding per group, not one per quote: the number of quotes is under the attacker's control.
  - D-10 safeguard 5: the AI alone gives at most 15, below "Suspicious" (30). With the keyword rules it gives at most 25. Next to a strong finding it can add up to 10 points to the sum; it never sets the verdict through an override.
- **Alternatives:**
  - Points per type (gift card 10, credential 10, and so on): more points from more types, which the attacker controls.
  - AI findings only when the keyword rules found nothing: avoids counting one sentence twice, but leaves the cap of 25 unreachable, against D-12. The cap already bounds the double count.
- **Trade-off:** A sentence found by both the keywords and the AI counts twice, up to the cap of 25.

## D-55: Model and thinking
- **Decision:** `gemini-3.5-flash-lite` with `thinkingLevel: MINIMAL`, the lowest level this model has (it cannot turn thinking fully off).
- **Why (measured on the 21-email eval set, 2026-12-09, two runs, see the spec 4 report):**
  - Latency: median 1.5 s; 90th percentile 6.4 s to 7.9 s. 3 of 42 calls took longer than the add-on's 10 s timeout (10.6 s, 23.9 s, and one that had not answered after 60 s); in the add-on those show "AI analysis unavailable".
  - The free tier was overloaded at times: in the first run, 7 of 21 calls got HTTP 503. The add-on does not retry (D-56); the eval does.
  - It found the request in every reworded phishing email (P1 to P6) and in every injection email that had one, and invented no quote: 0 quotes were dropped.
  - Cost: free on the free tier; at paid prices about $0.0004 per email.
- **Alternatives:**
  - `gemini-4-hydrogen` (free tier): only 5 requests a minute and 20 a day, and it rejects `MINIMAL` thinking. The daily limit ran out before it could be measured, and 20 emails a day is too few for an add-on anyway.
  - A higher thinking level: slower, and the task is extraction, not reasoning.
  - Claude Opus 5.5 or Haiku 5.5: the first plan; not measured, because the user chose a free provider (D-58).
- **Trade-off:** A small model misreads some notices as requests: the "your password was changed" notice and a real supplier invoice each got +10 (bounded false positives, still "Suspicious" only because the crafted mails fail authentication).

## D-56: How the call is made, and how it fails
- **Decision:**
  - **Endpoint and headers:** one `POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` from `src/net/ai.ts` with `UrlFetchApp.fetch` (D-58). The key goes in the `x-goog-api-key` header, never in the URL: the documented `?key=` form would put it in any URL that ends up in an error message or log. Apps Script has no official SDK, so this is raw HTTPS.
  - **Timeout and limits:** `timeoutSeconds: 10` (documented in the `UrlFetchApp` reference), `followRedirects: false`, `muteHttpExceptions: true`, `maxOutputTokens: 1024`, `candidateCount: 1`, and a parse cap of 64 KB on the response.
  - **Allowlist:** the manifest allows the prefix `https://generativelanguage.googleapis.com/v1beta/models/`. Prefixes end in a slash, so it cannot name the one path.
  - **The key:** read from Script Properties under the fixed name `GEMINI_API_KEY` by `src/storage/userStore.ts`, sent only in its header, never logged, never on the card.
  - **When it runs:** after spec 2's lookups, before `analyze()`. The add-on run then takes at most about 5 s (lookups) + 10 s (AI) + 2 s (reading and analysis), inside the 30 s add-on limit.
  - **Cache:** answers are cached per user (`CacheService.getUserCache()`) for 6 hours under `ai:v1:<Gmail message id>`. The value holds only the verified findings and the dropped count. On read, it is validated and verified again. Failures are not cached. The `v1` changes with the prompt or schema.
  - **Failure outcomes:**
    - a blocked prompt (`promptFeedback.blockReason`), a stop other than `STOP` (safety, `MAX_TOKENS` and the rest), a non-200 status, a body over 64 KB, invalid JSON, anything but exactly one candidate, no answer text outside thought parts, or any deviation from the schema → **"AI analysis unavailable"**, and the result equals the no-AI result;
    - no key → **"AI analysis is on but not configured"**, and nothing is sent.
  - **Logging:** nothing about the request or the response. A thrown error logs only `{stage: 'ai', error: <class name>}`.
- **Why:**
  - D-10 safeguard 10. OWASP LLM05: the response is untrusted input.
  - 10 s matches D-44's plan for the time budget.
  - A cache keyed by the message id means reopening a mail costs nothing (cost abuse) and gives the same answer. The user cache keeps one user's mail out of another's (D-45).
  - A safety stop is not retried with looser safety settings or another model: that would send the same email twice inside the same 10 s. The no-AI result is the safe answer.
- **Alternatives:**
  - Put the AI call in spec 2's `fetchAll` batch: saves up to 5 s, but couples two independent failures and needs a second time budget.
  - Cache the raw response: larger, and it keeps unverified model text.
  - Retry once on 429 (the free tier's per-minute limit) or 503: doubles the worst-case time.
- **Trade-off:**
  - A mail opened during an outage shows "unavailable" until it is reopened after the outage.
  - Anyone who can edit the script can read the key (D-14). The README gives the production alternative.

## D-57: The switch, and who is never sent
- **Decision:**
  - The Settings screen has an "AI analysis" switch, **off by default**. It is stored per user as the key `ai` in `UserProperties`. Only the exact value `"on"` turns it on; absent, `"off"` or anything else is off.
  - The switch's callback reads only its own form field. The action has no parameters (D-41). It writes through the same lock as the lists (D-40).
  - **Not sent:**
    - mail from a trusted sender that Gmail verified, because the allowlist drops category `text` anyway (D-36, still true after D-50);
    - mail with no readable text.
  - Blocked senders are sent: their result is already "Likely malicious", but the reasons stay complete.
- **Why:**
  - D-10 safeguard 1: sending email text to a third party needs the user's choice.
  - "Off unless exactly on" fails safe on corrupt storage.
  - Sending a message whose findings would be thrown away only leaks data and costs money.
- **Alternatives:**
  - A script-wide switch for the admin: simpler, but the choice to share one's own mail belongs to the user.
  - Also skip blocked senders: saves a call, but adds a second rule for little gain.
- **Trade-off:** Turning the switch on applies from the next opened email. The current card is not re-analyzed.

## D-58: The AI provider is the free Gemini API (test builds only)
- **Decision:**
  - Spec 4 calls Google's Gemini API (`generateContent`, v1beta) with a key from Google AI Studio on the **free tier**, instead of Anthropic's Claude API, which D-10 named.
  - Model `gemini-3.5-flash-lite` (stable, free tier), with the lowest thinking level (`MINIMAL`) (D-55).
  - Everything else in D-10 and D-51 to D-57 is unchanged: fixed prompt, nonce tags, a closed JSON schema, quotes verified in code, capped weak points, opt-in per user.
  - The Settings help text says the free tier may use the text to improve Google's products and that people may review it, so the switch is for test mail only.
- **Why:**
  - The user decided on 2026-12-09: no Anthropic key, and the AI layer must be free.
  - Gemini has a free tier, structured JSON output with enums and `additionalProperties`, and plain HTTPS that `UrlFetchApp` can call. The design never depended on one vendor: the model is untrusted either way, and code decides.
- **Alternatives:**
  - **Claude (D-10's choice):** no-training terms and 30-day deletion on the paid API; rejected only because it needs a paid key.
  - **Keep the Claude code and ship it untested:** no eval against a real model, no Gmail check. Rejected by the user.
  - **A local model (Ollama):** free and private, but Apps Script cannot reach a laptop. It could only run the eval, not the add-on.
- **Trade-off:**
  - **Privacy (OWASP LLM02):** Google's terms for unpaid services say submitted content is used to improve products, and "human reviewers may read, annotate, and process your API input and output". The terms also say not to send sensitive or personal information to unpaid services. Email text is personal data. So: **free tier for crafted test mail only.** In production, use a key from a Cloud project with billing turned on (paid services: prompts are not used to improve products), or Vertex AI. For users in the EEA, Switzerland or the UK, the terms require paid services. See https://ai.google.dev/gemini-api/terms.
  - The free tier has per-minute and per-day limits per project. Over the limit, the add-on shows "AI analysis unavailable".
  - Model ids change fast (Google reroutes deprecated ids). The id is one constant (`AI_MODEL`) and part of the cache key.

## D-59: The eval's legitimate emails were false positives because of the test recipient, not the rule
- **Decision:**
  - The 21 eval emails are now delivered to `reader@northwind.test` instead of `reader@example.org`.
  - The own-domain lookalike rule (D-21, D-22) is unchanged.
  - A regression test (`test/eval-legit.test.ts`) keeps every legitimate eval email at "No strong indicators" with the AI off, and pins the old recipient as the cause.
- **Why:**
  - With the AI off, all seven flagged mails (L1, L3 to L8) had the same strong finding: "lookalike of your own domain", 40 points. The text rules added only 5 or 10 points (weak) to L4, L5 and L8.
  - The cause: D-21 takes the reader's own domain from `Delivered-To`. For `reader@example.org` the own label is `example`. Every crafted sender (`news.example.com`, `shop.example.com`, `research.example.net`) has the same label on another TLD, which D-22 treats as a copy of the reader's company.
  - In real mail that pattern is the one the rule exists for: a different company that uses your company's name on another TLD (`acme.com` vs `acme.co`) is a classic business email compromise setup. The fixtures were unrealistic, not the rule.
  - Results with the AI off, before → after: L1 40 → 0, L3 40 → 0, L4 45 → 5, L5 50 → 10, L6 40 → 0, L7 40 → 0, L8 45 → 5. All are now "No strong indicators". P2 (a supplier bank-detail change from `supplies-example.com`) also lost its 40 points, 40 → 0: it imitates a supplier, and suppliers are not in the protected set, so the old score was an accident of the same overlap.
- **Alternatives:**
  - Skip the own-domain check when DMARC passes: an attacker passes DMARC on the lookalike domain they own, so this removes the check exactly when it matters.
  - Ignore same-label matches on another TLD for the own domain: hides `acme.co` imitating `acme.com`.
  - Raise the thresholds: rejected by the spec. It would also hide real single strong findings.
  - Deliver the eval mails to `reader@gmail.com`: realistic for a personal account, but then the own-domain check never runs in the eval. A reserved Workspace-like domain keeps it running.
- **Trade-off:** A Workspace user whose company really owns its name on several TLDs (`acme.com` and `acme.org`) gets a strong lookalike finding on mail from the second one. The card names the domain, and the user can trust it (D-36), which skips only links and wording, not the sender checks. This stays a known limitation in the README.

## D-60: One strong finding makes the verdict at least Suspicious
- **Decision:** A third override rule, next to D-4's two: if exactly one category has a strong finding and the total is below 30, the verdict is "Suspicious". The card says "Verdict raised to Suspicious by rule: one finding is strong on its own." Weights and thresholds are unchanged.
- **Why:**
  - D-8 designed the thresholds so that "one strong finding alone is Suspicious". D-12 and D-23 later made three findings strong at exactly 25 points: a DMARC failure under `p=none` with SPF and DKIM both failing, a link whose text shows another domain, and a link to a raw IP address. Alone, each scored 25 and showed "No strong indicators" while the card listed a strong finding. The verdict contradicted its own name.
  - Calibration (spec 5) found it at scale. In the phishing_pot sample, with the topmost authentication header read as if Gmail had written it, 38 of 115 phishing mails had a strong finding and still showed "No strong indicators".
  - Before → after, AI off, no lookups:
    - phishing_pot, 115 mails, header as received: 11 → 11 flagged (none of them had a lone strong finding);
    - phishing_pot, simulated Gmail header: 13 → 51 flagged;
    - SpamAssassin hard ham, 251 mails: 5 → 8 flagged (the three new ones are 2002 newsletters: a link to a raw IP, and two links through ad servers that are not on today's tracker list);
    - SpamAssassin easy ham, 2,501 mails: 0 → 0;
    - crafted eval and fixtures: no change.
- **Alternatives:**
  - Lower the Suspicious threshold to 25: also fixes it, but then weak findings alone reach Suspicious (text keywords 15 + AI 10 = 25), against D-1's rule that wording never sets the verdict by itself.
  - Raise those three findings to 30 points: same verdicts, but it changes three weights and the total, and the next 25-point rule would bring the gap back.
  - Rename the verdict to "No strong indicators found in total": wordy, and the contradiction stays.
- **Trade-off:** Old-style newsletters that link through an unlisted ad server, or to a raw IP address, now show "Suspicious" instead of a low score. The card shows the one finding and its evidence, so the user can see why.

## D-61: Combining marks are removed before brand and lookalike matching
- **Decision:** `skeleton()` (D-22) removes every combining mark (Unicode category M) left after NFKC, before mapping confusables. It is used for display-name keywords and for lookalike labels.
- **Why:**
  - Calibration found two phishing_pot mails (samples 10706 and 10806) whose display names put U+073F, a Syriac combining mark, after every letter: "A̿m̿a̿z̿o̿n̿.c̿o̿m". It renders as "Amazon.com" with a small mark, but no keyword matched, so both scored 0 for impersonation.
  - After NFKC, an ordinary accent such as "é" is one precomposed letter, so only leftover marks are removed. Names in Latin scripts are unchanged.
  - Before → after: phishing_pot, header as received, 11 → 13 flagged. Hard ham 8 → 8, easy ham 0 → 0.
- **Alternatives:**
  - Remove marks only from the Syriac and other rare blocks: harder to explain, and the next attack picks another block.
  - Also remove them from the text rules' input: the rules are English phrases, and removing vowel signs would garble evidence in scripts that need them.
- **Trade-off:** A display name in a script that writes vowels as combining marks (Hebrew with niqqud, Devanagari) is compared without them. That only matters if a brand keyword appears after removal, which is the attack.

## D-62: A DMARC failure with an unaligned SPF pass still scores 0
- **Decision:** D-12 stays as written: `dmarc=fail` under `p=none` scores 25 only when SPF and DKIM both did not pass. When SPF (or DKIM) passed for another domain, the card shows Gmail's results ("SPF pass, DKIM pass, DMARC fail") as information, with 0 points. This closes the spec 1 report's documentation gap 10.
- **Why:**
  - That pattern is what mailing lists and forwarders produce for legitimate mail: the list's server passes SPF for its own domain, but not for the author's domain. An attacker sending from their own server produces the same headers. The add-on cannot tell them apart with the current-message scope.
  - Under `p=reject` or `quarantine` a failure already scores 40 (D-8), whatever SPF says. The open case is `p=none`, where the domain owner has asked for no action.
  - In the phishing_pot sample, 7 of 115 mails failed DMARC and none had an unaligned SPF or DKIM pass. The data gives no reason to add a noisy rule.
- **Alternatives:**
  - Score any `dmarc=fail` 25 (strong): it catches a spoofer who sets up SPF for a throwaway domain, but it flags every list message from a `p=none` domain as Suspicious (D-60).
  - A weak 10-point finding for the pattern: smaller noise, but a new rule, and spec 5 adds no detection features.
- **Trade-off:** A spoofer who passes SPF on their own envelope domain, against a `p=none` From domain, gets no authentication points. The other checks (impersonation, links, domain age) still apply.
