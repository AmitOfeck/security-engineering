# Research: which signals to check

Evidence behind decisions D-1, D-2 and D-3 in `../decisions.md`. For a plain-language walkthrough of how each check works physically, see `../../../docs/how-detection-works.md`.

## How this research was done
1. The agent proposed a signal list from general knowledge, without searching.
2. A second, "blind" research agent was given only the context and constraints (Gmail add-on, Apps Script, least privilege, never open links), not the proposal. It searched the web and returned a ranked list with sources.
3. The two lists matched closely. The research added sources, numbers and several refinements, and corrected one proposal (VirusTotal, see "Enrichment findings").
4. A follow-up search checked how Microsoft and Gmail describe their own filtering.

Sources were found by the research agent and are listed per claim. Not every link was opened and re-verified by hand.

## Anatomy of an email
An email has three parts:
- **Headers:** technical lines at the top. The user sees only a few of them (From, Subject).
- **Body:** the text, usually also as HTML.
- **Attachments:** each with a file name and a content type.

A spoofed email's headers, used as the running example below:

```
Received: from mail.evil.example (203.0.113.5)
        by mx.google.com
Authentication-Results: mx.google.com;
       spf=fail smtp.mailfrom=evil.example;
       dkim=none;
       dmarc=fail (p=REJECT) header.from=paypal.com
From: "PayPal Support" <service@paypal.com>
Reply-To: billing.team@gmail.com
Subject: Your account will be suspended in 24 hours
```

## The six signals we chose

### 1. Sender authentication
**Where in the email:** the `Authentication-Results` header that Gmail's receiving server (`mx.google.com`) adds on arrival.

**What we check:**
```
spf=   pass / fail / softfail / none   is the sending server allowed to send for this domain?
dkim=  pass / fail / none              is the mail digitally signed by the domain, unchanged?
dmarc= pass / fail + p=REJECT / QUARANTINE / NONE
                                       the domain owner's policy for mail that fails the two checks
```

**Evidence:**
- An attacker can add their own `Authentication-Results` header saying "pass". The standard says to trust the header only when your own server added it. This is why D-2 exists. [RFC 8601](https://www.rfc-editor.org/rfc/rfc8601.html)
- DMARC is defined by DMARCbis, published in May 2026, which obsoletes RFC 7489 (the earlier, Informational version). [RFC 9989](https://www.rfc-editor.org/info/rfc9989) is the core protocol (policy, alignment, policy discovery); [RFC 9990](https://www.rfc-editor.org/info/rfc9990) covers aggregate reports and [RFC 9991](https://www.rfc-editor.org/info/rfc9991) failure reports. RFC 9989 says `p=none` "offers no expression of preference" (section 4.7) and that receivers make the final call on failing mail (sections 1, 5.4). We read only Gmail's result, so the new policy-discovery method does not change our checks (D-12).
- Forwarded mail and mailing lists routinely fail SPF and DKIM even when legitimate. [RFC 7960](https://www.rfc-editor.org/rfc/rfc7960.html)
- Microsoft states that an authentication failure alone does not block a message; it is weighed with other evidence. [Microsoft: anti-phishing policies](https://learn.microsoft.com/defender-office-365/anti-phishing-policies-about)

**Conclusion:** a DMARC failure on a domain with a reject or quarantine policy is strong. An SPF softfail alone is weak. A pass does not prove the mail is safe (see signal 2).

### 2. Sender impersonation
**Where in the email:** the `From` header, which has two parts.
```
From: "PayPal Support" <service@paypa1-secure.com>
       ^ display name      ^ real address
```

**What we check:**
- The display name names a well-known brand, but the address domain does not belong to it.
- The domain looks like a brand or the user's own domain: a swapped character (`paypa1`), letters from another alphabet that look identical (a Cyrillic "а"), or a punycode domain (starts with `xn--`, the technical form of a non-Latin domain).

**Evidence:**
- Microsoft documents both cases: lookalike domains and a known person's display name with a different address. It notes that lookalike domains can pass email authentication, because the attacker really owns them. [Microsoft: anti-phishing policies](https://learn.microsoft.com/defender-office-365/anti-phishing-policies-about)
- Chrome's rules for spotting confusable domains (mixed scripts, Unicode confusables, comparing a "skeleton" of the name to top domains). [Chromium IDN policy](https://chromium.googlesource.com/chromium/src/+/main/docs/idn.md)

**Conclusion:** this signal covers the gap that signal 1 leaves.

### 3. Reply-To mismatch
**Where in the email:** the `Reply-To` header.
```
From:     ceo@company.com
Reply-To: ceo.company@gmail.com
```
The user clicks Reply and the answer goes to the attacker.

**Evidence:** vendor case studies of payment-diversion fraud (BEC: impersonating an executive or supplier to redirect a payment) where every link was clean and the only tell was the Reply-To.
- [Ironscales: Reply-To lookalike domain](https://ironscales.com/threat-intelligence/reply-to-lookalike-domain-amazon-ses-manufacturer-impersonation-procurement)
- [Ironscales: Gmail typosquat Reply-To](https://ironscales.com/threat-intelligence/gmail-typosquat-reply-to-bec-payment-diversion-html-mismatch)

**Conclusion:** on its own it is very noisy, since newsletters and ticketing systems set Reply-To legitimately. It counts only when the Reply-To domain is unrelated to, or a lookalike of, the From domain.

### 4. Deceptive links
**Where in the email:** the HTML body.
```html
<a href="http://203.0.113.5/login">
   https://www.paypal.com/account
</a>
```
The user sees a PayPal address; the link goes to a raw IP address.

**What we check:** link text that looks like a URL but whose domain differs from the real target; links to IP addresses; punycode hosts. Parsed from the HTML only, never fetched.

**Evidence:**
- The PILFER study found non-matching link text in 50.6% of phishing mail vs. 0.14% of legitimate mail, and IP-address links in 45% vs. 0.06%. The dataset is from 2007, so the numbers are old; the direction still holds. [PILFER, WWW 2007](https://archives.iw3c2.org/www2007/htmlpapers/paper550/index.html)
- CISA lists links that are "slightly off" as a phishing sign. [CISA: recognize and report phishing](https://www.cisa.gov/secure-our-world/recognize-and-report-phishing)

**Conclusion:** marketing mail routes links through click-tracking domains, so we compare only when the visible text itself looks like a URL.

### 5. Risky attachment types
**Where in the email:** the attachment list (name and content type).
```
invoice.pdf.html     text/html
salary_2026.docm     application/vnd.ms-word.document.macroEnabled.12
```

**Evidence:**
- Gmail already blocks executables and scripts (also inside archives), password-protected archives and documents with known malicious macros, so checking those adds nothing. [Gmail help: blocked file types](https://support.google.com/mail/answer/6590)
- NCSC recommends filtering by attachment type. [NCSC: phishing guidance](https://www.ncsc.gov.uk/guidance/phishing)

**Conclusion:** we flag what still gets through: HTML and SVG files (fake login pages), macro-enabled Office files, disk images, and double extensions. Judged by name and type only; never opened.

### 6. Urgency and requests for credentials or payment
**Where in the email:** subject and body text.
```
Subject: Your account will be suspended in 24 hours
Body:    ...verify your password immediately...
```

**Evidence:** CISA lists urgent or emotional language and requests for sensitive data as phishing signs. It also notes spelling mistakes are no longer reliable, because AI writes clean text. [CISA: recognize and report phishing](https://www.cisa.gov/secure-our-world/recognize-and-report-phishing)

**Conclusion:** trivial to evade, and real invoices use the same words. A low-weight amplifier only.

## What we dropped, and why

**Opening, following or scanning links** (sandboxes, unshortening redirects, URL scanners)
- Breaks mission principle 3 (never fetch links from the email).
- Fetching can confirm to the attacker that the mailbox is live, and can use up one-time links such as password resets.
- Scanners like urlscan visit the URL themselves, so the same problem applies. [urlscan API docs](https://docs.urlscan.io/pages/api-intro)

**Server-hop (`Received` header) analysis and sender IP location**
- Every hop before Google's own server can be written by the attacker.
- Noisy, and hard to explain to a non-specialist.

**"First-time sender" check**
- Microsoft uses it (the "first contact safety tip"), and it is a good signal. [Microsoft: anti-phishing policies](https://learn.microsoft.com/defender-office-365/anti-phishing-policies-about)
- It needs a search of the whole mailbox, which means the Restricted `gmail.readonly` scope instead of access to the current message only. That breaks least privilege. [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)

**Domain age (WHOIS/RDAP lookup)**
- A good signal: in PILFER, young domains appeared in 12.5% of phishing vs. 1% of legitimate mail. [PILFER, WWW 2007](https://archives.iw3c2.org/www2007/htmlpapers/paper550/index.html)
- Costs an extra third-party call per domain, coverage and rate limits vary, and it reveals the sender's domain to a third party. Future work.

**ML or LLM classification of the text**
- Hard to explain why a score was given.
- Sends the whole email to a third party.
- The text is written by the attacker, who can embed instructions that mislead the model (prompt injection).

## Enrichment findings (input for open decision O3, not yet decided)
- **VirusTotal**, first proposed by the agent, does not fit: the public API "must not be used in commercial products or services" and allows 4 requests per minute and 500 per day. [VirusTotal: public vs premium API](https://docs.virustotal.com/reference/public-vs-premium-api)
- **Google Safe Browsing v4** is for non-commercial use only. [Safe Browsing usage limits](https://developers.google.com/safe-browsing/v4/usage-limits)
- **Google Web Risk** Lookup API is commercial-safe and free up to 100,000 calls per month, but sends the plaintext URL. [Web Risk pricing](https://cloud.google.com/web-risk/pricing)
- **URLhaus** (abuse.ch) is free under fair use; commercial users may need a paid plan. [URLhaus API](https://urlhaus.abuse.ch/api/)
- Privacy mitigation from the research: send only the hostname or domain, not the full URL with its tokens; make the lookup opt-in; disclose it on the card.

## How Microsoft and Gmail do it
**Short answer:** our signal *categories* match what both document publicly. Their *scoring* is not public, and both rely on machine learning over data we do not have.

**Microsoft (Defender for Office 365 / Exchange Online Protection):**
- Combines SPF, DKIM and DMARC into one "composite authentication" result (`compauth` header). A failure is weighed with other evidence, not blocking on its own. [Microsoft: anti-spoofing protection](https://learn.microsoft.com/en-za/defender-office-365/anti-phishing-protection-spoofing-about)
- Detects user and domain impersonation, including lookalikes, using a communication graph per user ("mailbox intelligence"). [Microsoft: anti-phishing policies](https://learn.microsoft.com/defender-office-365/anti-phishing-policies-about)
- Maps a spam score to a 0–9 Spam Confidence Level (SCL), written into the `X-Forefront-Antispam-Report` header; 7–9 is high-confidence spam. This is the closest public analogue to our score with thresholds. [Microsoft: SCL](https://learn.microsoft.com/en-us/defender-office-365/anti-spam-spam-confidence-level-scl-about), [Microsoft: anti-spam headers](https://learn.microsoft.com/defender-office-365/message-headers-eop-mdo)

**Gmail:**
- Lists its factors as sender IP, domain, sender authentication and user feedback, combined with machine learning including a neural network. [Google: Gmail's spam filters](https://workspace.google.com/blog/identity-and-security/an-overview-of-gmails-spam-filters)
- Checks links against Safe Browsing, and runs a dedicated phishing model that can briefly delay a small share of messages for deeper analysis. [Google Security Blog, 2017](https://security.googleblog.com/2017/05/new-built-in-gmail-protections-to.html), [Google: Gmail security updates](https://blog.google/products/g-suite/keeping-your-company-data-safe-new-security-updates-gmail/)

**What they have that we do not:** reputation built from billions of messages, real-time user reports, a per-organization communication graph, and the ability to delay delivery for analysis. This is why they can use ML and we use transparent rules.

**What our scoring model rests on:** SpamAssassin, the long-standing open-source filter. Each rule adds or subtracts points, and the sum is compared to a threshold (default 5). Its rules and weights are public. [SpamAssassin configuration](https://spamassassin.apache.org/full/3.4.x/doc/Mail_SpamAssassin_Conf.html)

**Where the add-on fits:** it runs after Gmail's filters, so every mail it sees has already passed them. It does not compete with Gmail; it adds what Gmail does not give: a specific, readable explanation of what looks suspicious and why.

## Threats no static check here catches
- QR codes inside images.
- Links inside attachments.
- Phishing pages hosted on legitimate services (Google Docs, SharePoint).
- Mail sent from a real account that was compromised: it passes authentication and has no impersonation.

These go in the README's known limitations.

## Open questions
1. Do `getRawContent()` and `getHeader()` work with only the `gmail.addons.current.message.readonly` scope plus the add-on's access token? The reference docs list the full-mailbox scope; a public add-on does it with the narrow scope. [Apps Script GmailMessage](https://developers.google.com/apps-script/reference/gmail/gmail-message), [kosborn/Gmail-Phish-Addon](https://github.com/kosborn/Gmail-Phish-Addon). Needs a short test.
2. Is Gmail's server id in `Authentication-Results` always exactly `mx.google.com`? Examples show it; no official statement was found.
