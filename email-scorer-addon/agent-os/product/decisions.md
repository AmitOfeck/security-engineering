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

## D-2: Trust only the authentication header that Gmail itself added
- **Decision:** Read the raw message and use only the topmost `Authentication-Results` header stamped by `mx.google.com`. Ignore any other copy.
- **Why:** An attacker can insert their own `Authentication-Results` header claiming "pass". RFC 8601 says to trust the header only when it was added by your own receiving server. Apps Script's `getHeader()` returns a single value, so we parse the raw content to see every copy. Sources: `research/signals.md`, signal 1.
- **Alternatives:** `getHeader('Authentication-Results')`; rejected because it may return the forged copy.
- **Trade-off:** We parse raw headers ourselves, which is more code. Two things are unconfirmed and must be tested before implementation: that reading the raw content works with only the current-message scope (the docs list the full-mailbox scope; a public add-on shows it working without it), and that Gmail's server id is always exactly `mx.google.com`.

## D-3: Signals we deliberately do not implement
- **Decision:** We do not build:
  - **Opening, following or scanning links** (sandboxes, redirect unshortening, URL scanners that visit the page). It breaks mission principle 3, can tell the attacker the mailbox is live, and can use up one-time password-reset links.
  - **Analysis of the mail's server hops and sender IP location.** Every hop below Google's own is attacker-writable, and the result is hard to explain.
  - **"First-time sender" checks.** Microsoft uses this signal, but it needs a search of the whole mailbox, which means a Restricted full-mailbox scope.
  - **Domain age lookups.** A useful signal, but it costs an extra third-party call per domain and reveals the sender's domain. Listed as future work.
  - **ML or LLM classification of the text.** Hard to explain, sends the whole email to a third party, and open to prompt injection written by the attacker.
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
  - A machine-learning model: rejected in D-3.
- **Trade-off:** Two extra rules to explain and test. The overrides can disagree with the number shown (for example 65 points with a "Likely malicious" verdict); the card states which rule applied.

## D-5: No negative points
- **Decision:** Signals only add points. A check that passes (for example authentication passing) adds 0 and is shown to the user as information only.
- **Why:** A lookalike domain the attacker registered passes SPF, DKIM and DMARC. If a pass subtracted points, the attacker could "buy down" the score with signals they control.
- **Alternatives:** Small negative weights for passes, as SpamAssassin uses; fewer false alarms on legitimate mail, but rejected for the reason above.
- **Trade-off:** Legitimate mail that trips one noisy signal gets no credit for passing authentication. Low weights on noisy signals (D-8) compensate.

## D-6: The card shows the score, the verdict, and the reasons
- **Decision:** The card shows a number from 0 to 100, a verdict in words, and the list of contributing reasons sorted by points, each with the evidence that triggered it. If an override rule set the verdict, the card says so.
- **Why:** The assignment asks for a score, a clear verdict, and an explanation of contributing signals (R-2, R-3, R-4).
- **Alternatives:** Verdict and reasons without a number; avoids false precision, but the assignment asks for a score explicitly.
- **Trade-off:** A number can look more precise than a heuristic is. The README states the weights are estimates.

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
