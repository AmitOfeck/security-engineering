# Report: Add-on spec 5, calibration and delivery

Date: 2026-12-09. Branch: `spec/addon-5-calibration-delivery`. PR: https://github.com/AmitOfeck/security-engineering/pull/32

## Summary
- **False positives:** one cause explains all seven. It was in the eval fixtures, not in a rule: the recipient `reader@example.org` made every `*.example.com` sender a lookalike of the reader's own domain (+40, strong). Fixed in D-59, with a regression test. All 8 legitimate eval mails are now "No strong indicators" with the AI off (0 to 10 points).
- **Calibration:** crafted mail plus 115 phishing_pot samples and 2,752 SpamAssassin mails, all used locally. It found two real defects:
  - a lone strong finding showed "No strong indicators" (D-60);
  - combining marks hid brand names (D-61).
  The D-12 gap is decided (D-62). No weight or threshold was changed.
- **Docs:**
  - the README is rewritten;
  - `docs/independent-review.md` maps the 25-item checklist;
  - a leftover merge-conflict marker is removed from `decisions.md`;
  - stale open items are closed.
- **End-to-end Gmail check:** see "End-to-end check" below.

## QA run (final)

| Check | Result |
|---|---|
| `npm run lint` | Pass |
| `npm run typecheck` (`tsc --noEmit`) | Pass |
| `npm test` | 251 tests in 22 files pass (238 before this spec) |
| `npm run build` | `dist/Code.js` 394 KB |
| `npm audit` | 0 vulnerabilities |
| `npm run eval` | Ran against the real Gemini API on the 21 crafted mails; results in `eval/results/gemini-3.5-flash-lite.json` and the README |
| `npm run calibrate` | Results below |
| `/code-review` (high) on `main...HEAD` | 6 findings. Fixed: 1 bug (lowercasing a capital İ re-created a combining mark after D-61 stripped them), 4 small doc and script issues. 1 documented instead of changed (corpus files read as UTF-8). |
| CI | See the PR |

## Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC-1 Every legitimate eval mail is "No strong indicators" with the AI off, with a regression test | Pass | `test/eval-legit.test.ts` (8 mails, plus a test that pins the old cause) |
| AC-2 Each cause is shown with evidence and fixed in its own commit with a decision | Pass | One cause, commit `28abf2b`, D-59 (per-mail before and after) |
| AC-3 No threshold raised; changes have decisions with before-and-after numbers | Pass | Thresholds and weights unchanged. The verdict rule D-60 has before-and-after numbers for every set. |
| AC-4 Crafted fixtures, 10+ phishing_pot, 10+ legitimate public samples; per-mail table; counts | Pass | README "Calibration results"; 115 phishing_pot, 2,752 SpamAssassin |
| AC-5 No corpus file committed; cited with licenses | Pass | Corpora stayed in the session scratchpad; `git log --stat` shows none; README cites both with licenses |
| AC-6 D-12 gap decided | Pass | D-62 |
| AC-7 Clean test project, full Gmail flow | Pass, except three "unavailable" or "not configured" lines that could not be triggered live (unit-tested) | See "End-to-end check" |
| AC-8 Mobile checked or recorded | Recorded as a limitation | No phone or Gmail mobile app reachable from this setup; README "Known limitations" |
| AC-9 README covers the brief; screenshots of crafted mail only | Pass | README; `docs/screenshots/` are cropped cards of crafted test mail only |
| AC-10 `docs/independent-review.md` | Pass | 25 items, changes made, decisions against |
| AC-11 Stale open items closed; `npm audit` | Pass | Commit `775588c`; audit 0 |
| AC-12 Lint, types, tests, build, eval, audit; `/code-review` fixed | Pass | QA table |

## False-positive causes and fixes

With the AI off, before the fix:

| Mail | Score | Findings |
|---|---|---|
| L1-newsletter | 40 | lookalike of own domain 40 (`news.example.com`) |
| L3-receipt | 40 | lookalike 40 (`shop.example.com`) |
| L4-password-changed | 45 | lookalike 40, urgency 5 |
| L5-platform-notification | 50 | lookalike 40, sensitive request 10 |
| L6-ai-topic | 40 | lookalike 40 (`research.example.net`) |
| L7-shipping | 40 | lookalike 40 (`parcels.example.com`) |
| L8-vendor-invoice | 45 | lookalike 40, urgency 5 |

- **Cause:** D-21 reads the reader's own domain from `Delivered-To`. All 21 eval mails had `reader@example.org`, so the own label was `example`. D-22 treats the same label on another TLD as a copy of the reader's company. Every crafted sender used `example.*`.
- **Why the rule stays:** a different company that uses your company's name on another TLD is the business-email-compromise case the rule exists for. Skipping it when DMARC passes would remove it exactly when an attacker owns the lookalike.
- **Fix:** the recipient is now `reader@northwind.test`, which keeps the own-domain check running in the eval.
- **After:** L1 0, L3 0, L4 5, L5 10, L6 0, L7 0, L8 5. P2 (a supplier bank change from `supplies-example.com`) went 40 → 0 for the same reason. Its old score was an accident of the overlap.
- **Remaining weak hits:** L4, L5 and L8 trip the keyword rules (5 or 10 points: "reset it right away", "the reset page sent users back to the login form", "payment is due within 30 days"). These are weak by design and bounded below 30.

## Calibration table

The full tables are in the README. AI off, no lookups.

| Set | Mails | Flagged |
|---|---|---|
| Crafted eval, legitimate | 8 | 0 |
| Crafted eval, phishing and injection | 13 | 1 (P1, lookalike of Gmail) |
| Unit-test fixtures | 14 | 9 attack fixtures; not the 4 clean ones or the softfail-only one |
| phishing_pot, header as received | 115 | 13 |
| phishing_pot, simulated Gmail header | 115 | 52 |
| SpamAssassin hard ham | 251 | 8 |
| SpamAssassin easy ham | 2,501 | 0 |

Simulated run: recall 45%, precision 87% against hard ham. No legitimate mail scored 60 or more.

Why the recall is low:
- phishing_pot is mostly spam (health, dating, casino) and regional-brand phishing in French, Portuguese and Dutch;
- our brand list has 12 global brands, and the wording rules are English;
- with the header as received, the authentication check is silent (Outlook, not Gmail).

## Decisions added
- **D-59:** the eval fixtures' recipient caused the false positives; the rule is unchanged.
- **D-60:** one strong finding makes the verdict at least Suspicious.
- **D-61:** combining marks are removed before brand and lookalike matching (with the code-review follow-up: after lowercasing).
- **D-62:** a DMARC failure with an unaligned SPF pass still scores 0 (mailing lists).

## End-to-end check
Project "Email Scorer (final check, spec 5)", a new Apps Script project, pushed from this branch's build with clasp and installed as a test deployment. Checked in Gmail on the web (in-app browser, right-to-left UI), on crafted test mail only.

| Check | Mail | Result |
|---|---|---|
| High-scoring mail | "[Email Scorer test] crafted high-risk sample" | Likely malicious, 100/100: disguised attachment 35, hidden text for an AI 30, raw IP link 25, link text mismatch 25, hidden block 15, sensitive request 10, AI request 10 |
| Clean mail | "[Email Scorer test] normal sample" | No strong indicators, 0/100; SPF, DKIM and DMARC pass shown |
| Blocklist | Blocked the sender's company domain from the high-risk mail, then opened the normal sample | Normal sample became Likely malicious 70/100, "You blocked this sender". Removed in Settings; the score went back to 0 |
| Allowlist, verified sender | Trusted the same company domain, reopened the high-risk mail | 65/100, Likely malicious by the two-strong rule. Links, wording and AI were skipped; attachment and hidden-text checks still ran, as the card says |
| Allowlist, unverified sender | The one new mail, "[Email Scorer spec 5 test] Unverified trusted sender", from the account to itself | Gmail added no authentication result. After trusting the sender, the card said "on your trusted list, but Gmail did not verify it, so every check ran" |
| History | Settings, Scan history | Time, sender domain (defanged), score and verdict only; the count went up with each scan. "This sender domain is not in your scan history" shown for the new sender |
| Domain age | "[Email Scorer spec 2 test] New-domain link" | 20/100, weak: "registered less than 30 days ago" (2026-12-06). "Domain age unavailable" for the sender's company domain (its ending has no RDAP server) |
| URLhaus | Every mail with a domain | "URLhaus not configured: domains were not checked against it" |
| AI on | "[Email Scorer spec 4 test] Reworded request" | 15/100, two weak AI findings (gift cards, secrecy), quotes checked word for word; "Characters sent: 265" |
| AI off | Same mail, AI switched off in Settings | 0/100; no AI line, nothing sent |
| Mobile | | Not reachable; recorded as a limitation (AC-8) |

The user turned the AI switch on and added `GEMINI_API_KEY` before this check started, so "AI on but not configured" was not seen live.

## Documentation gaps
1. `decisions.md` on `main` still had a `<<<<<<< HEAD` marker before D-50, left from the spec 4 rebase. Removed.
2. D-16 still names "the Anthropic endpoint". D-58 supersedes it; the entry was left as history.
3. The spec 4 report's eval table shows the old AI-off scores (L-mails at 40 to 50). It is a record of that run; the current numbers are in the README and `eval/results/`.
4. The README said the add-on icon is in the "right side panel". In a right-to-left Gmail it is on the left. The README now says "side panel".

## Not verified
- **Gmail mobile apps:** not reachable from this setup.
- **Modern legitimate mail at scale:** the public legitimate corpus is from 2002. The modern legitimate set is the 8 crafted mails plus the fixtures. Real inbox mail was not used, on purpose.
- **The AI on corpus mail:** never run, on purpose (free-tier terms, D-58).
- **Domain age and URLhaus on corpus mail:** not run. Lookups would send real sample domains to third parties, and ages measured months after delivery mean little.
- **Three status lines in Gmail:** "AI analysis is on but not configured" (the key was already set), "AI analysis unavailable" and "URLhaus check unavailable" (no failure could be caused safely). Each is covered by unit tests of the view model and the AI and lookup clients.
- **"Your lists or scan history could not be read":** unit-tested only.

## Cleanup list for the Google account
Nothing here was deleted by Claude. To remove, in this order:
1. **Test deployment:** in Gmail, Settings, Add-ons, remove "Email Scorer (final check, spec 5)". Also the older add-on icons from earlier specs (Email Scorer Spike, Scope Test and older Email Scorer copies; six shield icons in all).
2. **Apps Script projects:** at script.google.com, delete "Email Scorer (final check, spec 5)" and the projects from earlier specs. Deleting the project also deletes its Script Properties (`GEMINI_API_KEY`) and the per-user lists and history.
3. **Gemini key:** at aistudio.google.com, API keys, delete the key used for testing.
4. **Account access:** at myaccount.google.com/permissions, remove access for the Email Scorer projects.
5. **Test mails:** search `subject:"Email Scorer"` and delete the crafted mails, including the new "[Email Scorer spec 5 test] Unverified trusted sender". The high-risk sample was marked "Not spam" in an earlier spec; that clears with the mail.
6. **Add-on state at the end of the check:** blocklist and trusted list are empty; the AI switch is off; scan history has about 17 entries of crafted mail (cleared with the project).
7. **Local:** `email-scorer-addon/.env.local` (holds the Gemini key) and `.clasp.json` in this worktree; both are gitignored. They go when the worktree is removed.
