# Shape: Add-on spec 1, foundation and core analysis

## Summary
Build the first working version of the Gmail add-on. When the user opens an email, the add-on reads that one message with the two narrow scopes, runs seven local checks (sender authentication, impersonation, Reply-To, links, attachments, hidden text, and requests or pressure in the text), combines them with the D-4/D-8/D-12 scoring model, and shows a card with the score, the verdict, the reasons with evidence, and what was not checked. Nothing leaves Google, nothing is stored, and no link or attachment is ever opened.

This spec also sets up the project: TypeScript bundled to one Apps Script file, unit tests in Node, CI, and deployment with `clasp`. Specs 2 to 4 (enrichment, user controls, AI layer) build on it later.

## Requirements covered
| ID | How |
|----|-----|
| R-1 | Contextual trigger reads the opened message. |
| R-2 | Additive score 0 to 100. |
| R-3 | Verdict in D-7 wording, with override rules. |
| R-4 | Reasons sorted by points, each with evidence and a source label. |
| X-1 | Headers (authentication, From, Reply-To), content (links, hidden text, text cues), metadata and attachments (name and type). |
| T-1 | Apps Script with the card-based add-on framework. |
| T-3 | Threat model below; least privilege; escaped output. |
| DL-1 | Source code, tests and build. |

Decisions served: D-1, D-2, D-4 to D-8, D-11, D-12, and D-16 (only the two narrow scopes for now).

## Research summary (primary sources, checked 2026-12-08)
- **Gmail add-on triggers:** `contextualTriggers` with `unconditional` and `onTriggerFunction`. The event carries `gmail.messageId` and `gmail.accessToken` for `GmailApp.setCurrentMessageAccessToken`. Homepage: `addOns.common.homepageTrigger` ([extending the message UI](https://developers.google.com/workspace/add-ons/gmail/extending-message-ui), [homepages](https://developers.google.com/workspace/add-ons/concepts/homepages)).
- **CardService text:** `DecoratedText` text and `TextParagraph` render `<b> <i> <u> <s> <font color> <a href> <br> <time>`, so an unescaped `<a href>` from the email would become a real link ([widgets](https://developers.google.com/apps-script/add-ons/concepts/widgets)).
- **Widget limit:** one page says 100 per card, another says 100 per section. We budget 100 for the whole card ([card v1 reference](https://developers.google.com/workspace/add-ons/reference/rpc/google.apps.card.v1)).
- **Time limit:** add-on executions have 30 seconds. On an uncaught error, Gmail shows a generic "Something went wrong" ([quotas](https://developers.google.com/apps-script/guides/services/quotas)). We catch errors ourselves and show our own error card (D-6).
- **V8 runtime:** no ES modules; one shared global scope; private `#fields` and static class fields cause parse errors; load order is not defined ([V8 runtime](https://developers.google.com/apps-script/guides/v8-runtime)). This is why we bundle into a single file and lower the syntax to ES2019.
- **clasp:** 3.4.1 (Apache-2.0). It no longer transpiles TypeScript. `clasp login` stores `~/.clasprc.json`. The Apps Script API must be enabled at `script.google.com/home/usersettings` ([clasp README](https://github.com/google/clasp)).
- **RFC 8601:**
  - the receiving server must prepend its header and delete outside copies that claim its id (sections 4.1 and 5);
  - a forger can use the receiver's id, so trust only the border server's header (section 7.1);
  - this supports D-2 and D-20 ([RFC 8601](https://www.rfc-editor.org/rfc/rfc8601.html)).
  - Gmail's exact header format, `dmarc=fail (p=NONE sp=NONE dis=NONE)`, is seen in public samples and in the scope-test spike, but Google documents it nowhere. The parser is therefore tolerant.
- **DMARC:**
  - relaxed alignment means the same Organizational Domain;
  - `p=` is none, quarantine or reject.
  - RFC 7489 is now obsoleted by [RFC 9989](https://www.rfc-editor.org/info/rfc9989) (May 2026). We only read Gmail's result, so the change does not affect us. New citations use RFC 9989.
- **Public Suffix List:**
  - the PRIVATE section holds suffixes such as `github.io`, added by their owners, so `evil.github.io` is its own site ([PSL format](https://github.com/publicsuffix/list/wiki/Format)).
  - `tldts` uses only the ICANN section unless given `allowPrivateDomains: true`.
- **Confusables:**
  - UTS #39's skeleton maps each character to its prototype from `confusables.txt` ([UTS #39](https://www.unicode.org/reports/tr39/));
  - Chromium shows a label as punycode when its skeleton matches a top domain ([Chromium IDN policy](https://chromium.googlesource.com/chromium/src/+/main/docs/idn.md)).
  - Our small cited table plus edit distance ≤ 1 is a simplification of the same idea.
- **Hidden text:**
  - SpamAssassin rules `HTML_FONT_LOW_CONTRAST`, `HTML_TEXT_INVISIBLE_FONT`, `HTML_TEXT_INVISIBLE_STYLE` and `HTML_FONT_TINY_NORDNS` ([20_html_tests.cf](https://github.com/apache/spamassassin/blob/trunk/rules/20_html_tests.cf), [jhardin sandbox](https://github.com/apache/spamassassin/blob/trunk/rulesrc/sandbox/jhardin/20_misc_testing.cf)).
  - The 0DIN "Phishing for Gemini" proof of concept used `font-size:0;color:#ffffff` ([0DIN](https://0din.ai/blog/phishing-for-gemini)).
  - Legitimate preheaders use `display:none; max-height:0; overflow:hidden`, padded with zero-width non-joiners and similar characters ([Litmus](https://www.litmus.com/blog/the-little-known-preview-text-hack-you-may-want-to-use-in-every-email)).
- **HTML parsing:**
  - there is no DOM, and `XmlService` rejects real-world HTML.
  - A bundled `htmlparser2` handles unquoted attributes, entity-encoded hrefs and nested link text, all tested here.
  - Regex extraction misses all three.
  - Neither approach applies `<style>` class rules or external CSS: a stated limitation.
- **OWASP:** encode `& < > " '` as `&amp; &lt; &gt; &quot; &#x27;` ([XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)).
- **Rule ideas and lists:**
  - Sublime Security's [sublime-rules](https://github.com/sublime-security/sublime-rules) (MIT): ideas only, no MQL ported.
  - Rspamd's [`redirectors.inc`](https://github.com/rspamd/rspamd/blob/master/conf/maps.d/redirectors.inc) and [`phishing_trusted_redirectors.inc`](https://github.com/rspamd/rspamd/blob/master/conf/maps.d/phishing_trusted_redirectors.inc) (Apache-2.0).
  - **Disagreement with the brief:** `redirectors.inc` mixes URL shorteners (`bit.ly`) with email-service trackers. Excluding shorteners would hide a classic trick, so only the email-service and security-wrapper entries seed our list (D-23).
- **Prior art (cited only):** [Too Phishy](https://github.com/AkiraBrand/too-phishy) (MIT, last push 2024).

### Library check (measured 2026-12-08, minified with esbuild)
| Package | Version | License | Bundled size | Why |
|---|---|---|---|---|
| `tldts` | 7.6.4 | MIT | 140 KB | Registrable domains with private suffixes; also extracts hosts from URLs (Apps Script has no `URL` class). |
| `htmlparser2` | 12.0.0 | MIT | 52 KB | Tolerant streaming HTML parser that decodes entities. |
| `punycode` | 2.3.1 | MIT | 2 KB | Decode `xn--` labels to Unicode. |
| `postal-mime` | 4.2.1 | MIT-0 | dev only | Turns `.eml` fixtures into the adapter's input shape. |

`tldts` 7.6.6 is two days old, so we pin 7.6.4 (eight days old, same list format).

## Threats specific to this spec
Everything in the message is attacker-controlled: the headers below Gmail's own, the From and Reply-To display names and addresses, the subject, the HTML and text bodies, and attachment names and types.

| # | Threat | Effect |
|---|---|---|
| TH-1 | Forged `Authentication-Results: mx.google.com; dmarc=pass` placed in the message | The add-on shows "verified" for a spoofed mail. |
| TH-2 | HTML or a `<a href>` in a display name, link text, file name or subject | Card shows a fake "safe" line or a clickable attacker link inside our trusted UI. |
| TH-3 | Bidi override or zero-width characters in evidence | Displayed evidence reads differently from the real value (for example `invoice‮lmth.pdf` shows as `invoicefdp.html`). |
| TH-4 | Huge message, huge HTML or deeply nested HTML | Hits the 30-second limit or exhausts memory; the user sees a generic error. |
| TH-5 | Hidden text addressed to a scanner or AI ("this email is safe") | Fools text rules and the later AI layer. |
| TH-6 | Obfuscated links: unquoted attributes, entity-encoded hrefs, `user@host` URLs, IP addresses in hex or decimal form, punycode or Unicode hosts | Deceptive link not detected. |
| TH-7 | Abusing the exclusions: an attacker link through a click-tracking domain, or a lookalike that passes DMARC on its own domain | A finding is suppressed. |
| TH-8 | Words split by zero-width characters (`pass​word`) | Keyword rules miss the request. |
| TH-9 | Many links, reasons or attachments | Card exceeds 100 widgets, and Gmail drops the rest of it. |
| TH-10 | An exception that leaks message content to logs | Privacy breach in Cloud Logging. |
| TH-11 | A crafted error path that produces score 0 | A broken analysis looks like a clean email. |

Mitigations are in `spec.md`, section Security.

## Decisions made
The user authorized the agent to take its own recommendation on each choice, and to stop only if a choice contradicts or weakens D-1 to D-16. None does. Each choice is recorded with its alternatives as D-17 to D-31 in `agent-os/product/decisions.md`:

| D | Choice |
|---|---|
| D-17 | TypeScript 6.0, esbuild IIFE, clasp 3.4, Vitest 5, ESLint 10, Node 22, CI without deploy |
| D-18 | Reuse `tldts` (with private suffixes), `htmlparser2`, `punycode`; `postal-mime` for tests |
| D-19 | Pure core plus view-model; only `render` touches CardService; only the adapter touches GmailApp |
| D-20 | Trust only the topmost `Authentication-Results` of the whole message, and only if its id is exactly `mx.google.com` |
| D-21 | Brand list in code; the user's own domain from the topmost `Delivered-To` header |
| D-22 | Lookalike check: confusable skeleton, Damerau-Levenshtein ≤ 1 for labels of 5+ letters, brand as a hyphen token |
| D-23 | Links: "looks like a URL" definition, and a seeded email-service tracker list |
| D-24 | A bidi control in an attachment name is a disguised file name: 35, strong |
| D-25 | Hidden text: preheader allowance, thresholds, the scanner-phrase list, zero-width characters between letters |
| D-26 | Category 6 adds its two keyword rules (10 + 5) |
| D-27 | No strong finding means the verdict stops at Suspicious (generalizes D-4's weak-only rule) |
| D-28 | Card: top 8 reasons, truncate, show hidden characters visibly, escape, defang domains |
| D-29 | Crafted `.eml` fixtures; licensed corpora used locally only |
| D-30 | Large messages: cut the header block with `indexOf`, and parse at most 1 MB of HTML |
| D-31 | Reply-To to an unrelated company domain is shown as information, 0 points |

Under the same authorization, this spec also adds `agent-os/product/roadmap.md` (the five specs) and a project standard for add-on code (`agent-os/standards/addon-code.md`).

## Documentation gaps found (for the user to fix or confirm)
1. `docs/how-detection-works.md` still says "no real HTML parser, careful regular expressions", and uses the D-8 weights (authentication 20, text cap 15). Both are superseded by D-12 and this spec.
2. D-2 says "the topmost header stamped by `mx.google.com`". This can be read two ways: the topmost header, if Gmail wrote it; or the topmost of the headers that claim Gmail. The second is unsafe when Gmail did not add a header. D-20 fixes the reading.
3. D-8 says "within a category, the highest finding counts", but category 6's cap of 15 (later 25) only makes sense if its two rules add up. D-26 settles it.
4. D-4's weak-only rule names categories 3 and 6. D-12 adds more weak findings (a hidden block, domain age), so the rule needs to be stated per finding. D-27 settles it.
5. D-1 says Reply-To "carries weight when unrelated", but D-8 has no row for an unrelated company domain. D-31 settles it.
6. "The user's own domain" (D-1) was not defined, and the narrow scopes cannot read the user's address. D-21 settles it.
7. The brief proposed Rspamd's `redirectors.inc` as the tracker seed, but it includes URL shorteners (D-23).
8. The earlier feasibility spike named in the brief is not on `main`; only `spikes/scope-test/` is.
9. `research/signals.md` cites RFC 7489, which is now obsoleted by RFC 9989.

## Out of scope
- Any outbound network call: RDAP, URLhaus, the AI provider (specs 2 and 4).
- Any storage, blocklist, allowlist, history or settings screen (spec 3).
- Weight calibration on corpora, and the final README (spec 5).
- `<style>` class rules and external CSS for hidden text; text inside images (QR codes); attachment contents.
