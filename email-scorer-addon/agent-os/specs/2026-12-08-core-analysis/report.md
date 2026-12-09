# Report: Add-on spec 1, foundation and core analysis

Date: 2026-12-08. Branch: `spec/addon-1-core-analysis`.

## Summary

- **Built:** all seven local checks (sender authentication, impersonation, Reply-To, links, attachments, hidden text, text rules), the scoring engine, the card, the Gmail adapter, the build, the tests and the CI workflow.
- **Result:** all 43 acceptance criteria pass with test or Gmail evidence. Three pass with a stated difference from the spec: AC-19 (narrowed by D-33), AC-41 (consent screen seen by the user, not by me) and AC-42 (9 MB instead of a larger file). None fails.
- **Code review:** it found 6 problems, and all 6 are fixed. Three were security bugs: ways an attacker could hide a deceptive link. Each has its own commit and test.
- **Not verified:** see "What was not verified" below.

## QA run (final)

| Check | Result |
|---|---|
| `npm run check` (ESLint, `tsc --noEmit`, Vitest, build) | Pass. 81 tests in 13 files. |
| `npm audit` | 0 vulnerabilities. clasp runs through `npx`, not as a dependency (D-17). |
| Bundle size | `dist/Code.js` 334 KB (unminified, esbuild IIFE, ES2019). |
| `/code-review` (high) on `main...HEAD` | 6 findings, all fixed (see "Code review"). |
| Gmail, test deployment | High-scoring card, clean card, homepage card and large-attachment card all checked (see AC-40 to AC-42). |

## Acceptance criteria

T = automated test, M = manual check in Gmail.

| AC | Result | Evidence |
|---|---|---|
| 1 | Pass | `parse.test.ts`: "cuts at the first blank line, CRLF or LF", "unfolds continuation lines and keeps every copy in order", "cuts a 25 MB message quickly". |
| 2 | Pass | `parse.test.ts`: "extracts links from unquoted, entity-encoded and nested markup". |
| 3 | Pass | `auth.test.ts`: "a pass gives 0 points and Gmail-labelled info (AC-3)". Seen in Gmail too: "Gmail checked the sender: SPF pass, DKIM pass, DMARC pass (policy reject)". |
| 4 | Pass | `auth.test.ts`: "ignores a forged header below Gmail's (AC-4)". |
| 5 | Pass | `auth.test.ts`: "never searches below a topmost header from another server (AC-5)". |
| 6 | Pass | `auth.test.ts`: "no header gives 0 points and "could not verify sender" (AC-6)". |
| 7 | Pass | `auth.test.ts`: "DMARC fail under p=none with SPF and DKIM not passing gives 25, strong (AC-7)". |
| 8 | Pass | `auth.test.ts`: "SPF softfail alone gives 5, weak; ARC headers are never read (AC-8)". |
| 9 | Pass | `impersonation.test.ts`: "flags digit, Cyrillic (punycode) and brand-plus-word lookalikes (AC-9)". |
| 10 | Pass | `impersonation.test.ts`: "flags a brand display name on an unrelated address (AC-10)". |
| 11 | Pass | `impersonation.test.ts`: "does not flag the real brand when Gmail says DMARC passed for its domain (AC-11, D-5)". |
| 12 | Pass | `impersonation.test.ts`: "gives 15 for a punycode sender that is not a lookalike (AC-12)". |
| 13 | Pass | `impersonation.test.ts`: "leaves unrelated domains and brand subdomains alone (AC-13)". |
| 14 | Pass | `impersonation.test.ts`: "flags a lookalike of the user's own domain from Delivered-To, but skips free mail (AC-14)". |
| 15 | Pass | `impersonation.test.ts`: "flags a lookalike of the From domain with 30 (AC-15)". |
| 16 | Pass | `impersonation.test.ts`: "flags free mail from a company with 15 (AC-16)". |
| 17 | Pass | `impersonation.test.ts`: "ignores related domains and notes unrelated companies without points (AC-17)". |
| 18 | Pass | `links.test.ts`: "flags text-vs-target mismatches ... (AC-18 to AC-20)". |
| 19 | Pass, narrowed | Same test. Since D-33, the sender-domain exclusion no longer covers text that shows a listed brand's domain: `links.test.ts` "flags a brand domain in the text even when the target is the sender's own domain (D-33)". |
| 20 | Pass | `links.test.ts` (AC-18 to AC-20) and "does not compare "Click here" text"; `parse.test.ts` "detects IP hosts in dotted, hex and IPv6 form". Seen in Gmail too: the IP link in the crafted mail was flagged, after D-32. |
| 21 | Pass | `links.test.ts`: "caps three distinct findings at 30 (AC-21)"; `scoring.test.ts`: "adds 5 per extra distinct link finding (AC-21)". |
| 22 | Pass | ESLint `no-restricted-syntax` forbids `UrlFetchApp`; `lint-guards.test.ts` "never uses UrlFetchApp"; `manifest.test.ts` "requests exactly the two narrow Gmail scopes" and "has no outbound URL allowlist in spec 1". |
| 23 | Pass | `attachments.test.ts`: "flags double extensions, reversed names, SVG and macro files; not a PDF (AC-23, AC-24)". Seen in Gmail: `invoice.pdf.html` +35 strong. |
| 24 | Pass | Same test, and "uses the declared type too, and ignores plain files". |
| 25 | Pass | ESLint rule plus `lint-guards.test.ts` ("never uses .getBytes(", ".getDataAsString(", ".copyBlob(", ".getBlob("). |
| 26 | Pass | `hidden.test.ts`: "flags hidden text addressed to an AI as strong (AC-26)". Seen in Gmail: +30 strong. |
| 27 | Pass | `hidden.test.ts`: "ignores a short preheader, flags a later hidden block and zero-width word splits (AC-27)". |
| 28 | Pass | `text.test.ts`: "finds requests and urgency with the sentence as evidence ... (AC-28, AC-29)". |
| 29 | Pass | `text.test.ts`: "does not treat a password-change notice as a request (AC-29)" and the zero-width case above. |
| 30 | Pass | `scoring.test.ts`: "caps each category and the total (AC-30)". |
| 31 | Pass | `scoring.test.ts`: "marks 25+ as strong except never-strong categories (AC-31)". |
| 32 | Pass | `scoring.test.ts` and `messages.test.ts`: "two strong findings ... (AC-32)". |
| 33 | Pass | `scoring.test.ts`: "weak findings only stop at Suspicious (AC-33)". |
| 34 | Pass | `scoring.test.ts`: "two strong findings in the same category do not trigger the override (AC-34)". |
| 35 | Pass | `scoring.test.ts`: "applies the thresholds (AC-35)". |
| 36 | Pass | `view.test.ts`: "shows the top reasons by points with source labels, then "and N more"", "includes the override line, next steps and the not-checked line". |
| 37 | Pass | `view.test.ts`: "escapes markup from the email", "escapes and defangs evidence inside the reason text". |
| 38 | Pass | `view.test.ts`: "truncates before escaping, so an entity is never cut", "makes bidi and zero-width characters visible", "defangs domains and URLs" (now including IP addresses). |
| 39 | Pass | `guard.test.ts`: "returns the error card and logs only the stage and error class". |
| 40 | Pass (M) | Gmail, test deployment, account used for testing. Crafted mail: **100/100 "Likely malicious"**. Its reasons: disguised name `invoice.pdf.html` +35, hidden text to an AI +30, raw IP link +25, link mismatch +25, hidden block +15, password request +10. It was re-checked after the review fixes: same result, with the IP fully defanged (`hxxp://203[.]0[.]113[.]5/login`). Normal mail: **0/100 "No strong indicators"**, with the Gmail authentication info line, the not-checked line and the footer. Screenshots are kept outside git, because they show inbox content. |
| 41 | Pass (T); M partly | `manifest.test.ts` checks the two scopes. The Apps Script project's Overview page lists exactly `gmail.addons.execute` and `gmail.addons.current.message.readonly`. The consent screen was approved by the user. I did not see it myself, so "the consent screen shows only those two" rests on the project's scope list. |
| 42 | Pass (M), smaller file | A test mail with a **9 MB** attachment of random bytes took **2.23 s** (Apps Script Executions page, `onGmailMessage`, status Completed). The limit is 30 s. The Gmail connector refuses attachments over 10 MB, so the planned 15 MB file was not sent. The adapter never reads attachment bytes. `parse.test.ts` "cuts a 25 MB message quickly" covers header cutting on a 25 MB string. All 8 recorded runs took 0.8 to 2.2 s. |
| 43 | Pass | `npm run check` passes, `npm audit` reports 0 vulnerabilities, and the bundle is 334 KB. |

## Code review

`/code-review` at high effort on the whole branch found 6 problems. I confirmed the first ones with a probe test before fixing. Every fix has a test.

| # | Problem | Severity | Fix (commit) |
|---|---|---|---|
| 1 | Any host starting with `google.` (`google.evil.com/url?q=...`) was unwrapped as Gmail's redirector, so the attacker chose the target that got checked. | Security | Unwrap only `google.com` and `www.google.com`; D-32 updated (`3f041fa`). |
| 2 | Hidden text inside a link was added to the link text, so a link showing `paypal.com` could avoid the mismatch check. | Security | The link text now holds only visible text (`45c105c`). |
| 3 | A link showing `paypal.com` that went to the sender's own domain was never flagged, and the attacker controls the sender domain. | Security | The exclusion no longer covers text showing a listed brand's domain; D-33 (`cbb3c6d`). |
| 4 | Link text such as `invoice.zip` was read as a domain, giving a strong false positive on file sharing. | Minor | D-34 (`4219a7e`). |
| 5 | White button text on a gradient or image background was treated as hidden. | Minor | D-35 (`4219a7e`). |
| 6 | IP addresses in evidence were not fully defanged. | Minor | `defang` breaks every dot between digits (`4219a7e`). |

## Decision and standard changes

- **New decisions:**
  - D-17 to D-31 are recorded in `shape.md`.
  - D-32 to D-35 were added during implementation and review:
    - D-32: unwrap Gmail's Google redirect links, only on Google's own host.
    - D-33: the sender-domain link exclusion does not cover brand domains.
    - D-34: file-name link text is not an address.
    - D-35: an image or gradient background makes the background unknown.
- **Refined during implementation:**
  - D-17: clasp runs through `npx` because of its audit findings.
  - D-22: the first letter must match, and lookalike labels are a short distinctive list per brand.
- **Standards:**
  - New: `standards/addon-code.md` (layout, signal output, card output, errors, tests). It is listed in `standards/index.md`.
  - Rewritten: `standards/tech-stack.md`.
- **Product:** new `product/roadmap.md`.
- **Enforced by tools:**
  - ESLint forbids `UrlFetchApp`, the attachment byte readers, `setOpenLink` and `PropertiesService`, and limits `GmailApp`, `CardService` and `console` to their folders.
  - Tests check the manifest scopes and the forbidden APIs.

## Documentation gaps

The nine gaps listed in `shape.md` (items 1 to 9) still apply. Item 1 is now fixed: `docs/how-detection-works.md` was updated. Found during implementation:

10. **DMARC fail with an unaligned SPF pass:** D-12 gives 0 points for `dmarc=fail` under `p=none` when SPF passed for a different domain than the From domain. The rule requires "SPF and DKIM both not pass" and does not check alignment. This is tested as written (`auth.test.ts`, "a DMARC fail with an unaligned SPF pass scores 0, as D-12 is written"). The user should decide whether alignment should matter.
11. **Gmail link wrapping:** nowhere in the docs did it say that `getBody()` returns links rewritten to `https://www.google.com/url?q=...`. It was found only in the Gmail test (D-32).
12. **AC-42 size:** the spec asked for a "large attachment" but gave no size. 9 MB was used, because of the connector limit.

## Notes for specs 2 to 4

- **New categories:**
  - Add `domainAge` (cap 20, D-12) and a reputation category (URLhaus, 35, D-13) to `Category` in `src/core/types.ts` and to `CATEGORIES` in `src/core/scoring.ts`.
  - Add the new `Source` values (`rdap`, `urlhaus`, `ai`) and their labels in `view/viewModel.ts`.
- **Strong or weak:**
  - `NEVER_STRONG` in `scoring.ts` already lists `text`, `domainAge` and `ai`.
  - The reputation category must stay out of it, because D-13 makes a URLhaus hit strong.
  - AI findings go into category `text` (D-12: "added on top up to the cap", sum mode per D-26). Category `text` is in `NEVER_STRONG`, so they can never be strong.
- **Where external lookups plug in:**
  - `analyze()` is pure and synchronous.
  - Fetch in a new adapter folder (for example `src/net/`), called from `main.ts` before `analyze`, under a time budget well inside the 30 s limit.
  - Pass the results into `MessageInput`, then write pure signals that read them.
  - Keep "unavailable" as an info line, never as points.
- **Lint and manifest:**
  - Scope the `UrlFetchApp` and `PropertiesService` lint rules to the new adapter folders. Do not delete them.
  - Add `script.external_request`, `script.storage` and `urlFetchWhitelist` to `appsscript.json` (D-16).
  - Update `manifest.test.ts`: it currently asserts exactly two scopes and no allowlist.
- **Settings (spec 3, D-15):**
  - Read the blocklist and allowlist in `main.ts` (a `PropertiesService` adapter) before `analyze`, and pass them as input.
  - The allowlist skips content checks only when `ctx.gmailAuth.dmarc === 'pass'` for that domain, the same test as `verifiedAs` in `signals/impersonation.ts`.
- **Card:** new reasons need a fixed template in `REASONS`. Email data and API data go only into evidence, through `displayText`.

## README

The README now has: architecture, APIs used, scopes, how to run the checks, how to deploy a test deployment, and limitations. The limitations cover the Spam folder, security gateways, QR codes and images, compromised accounts, attachment contents, CSS-class hiding, large messages and phishing on trusted hosts. Still missing, for later specs: the D-12 calibration results table, and the production note from D-14 (move keys behind a backend).

## What was not verified

- **The consent screen itself:** I did not see it. The user approved it, and the project's scope list shows the two scopes.
- **A 15 MB or 25 MB attachment in Gmail:** only 9 MB was tested in Gmail, and 25 MB only as a header-cutting unit test.
- **Real-world mail:** no corpus of real phishing or legitimate mail was run. Weights are pre-calibration (D-12).
- **Google Workspace:** no Workspace account was tested, so the own-domain lookalike check (AC-14) was checked by unit tests only.
- **Mobile Gmail:** the card was checked only in Gmail on the web.
- **Spam folder:** the crafted mail first landed in Spam, and Gmail showed that add-ons can't be used there. This confirms the limitation, but nothing can be scored there.

## Left in the test account

- **"Not spam" on the crafted test mail:** marking it caused Gmail to say future mail from that sender will go to the inbox. To undo it, mark the message as spam again, or delete it.
- **Leftover add-on:** an older test add-on, "Email Scorer Spike", is still installed. Remove it under Apps Script → Deploy → Test deployments, in that project.
- **Test emails:** the test emails, including the 9 MB one, are in the inbox and can be deleted.
