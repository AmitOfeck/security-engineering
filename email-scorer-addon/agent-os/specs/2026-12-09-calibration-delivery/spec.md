# Spec: Add-on spec 5, calibration and delivery

## Goal
A grader can open the README, understand the design without a security background, see it working on crafted mail, and see evidence that the weights were checked against real samples. No legitimate crafted mail is "Suspicious" with the AI off.

## Design
1. **False positives.** Score every eval mail with the AI off and list each finding. Fix the cause (signal, lookup handling or fixture), not the thresholds. Each cause gets one commit, one decision and one regression test from the fixture that showed it.
2. **Calibration script** `eval/calibrate.ts` (`npm run calibrate -- phish=<dir> legit=<dir> [--gmail-auth] [--rows <file>]`): AI off, no lookups; prints counts per verdict, rule hits, recall, false positives and precision. `--gmail-auth` relabels an Outlook-style topmost `Authentication-Results` (no server id) as `mx.google.com`, for calibration only.
3. **Samples:** all crafted fixtures and eval mails; 115 newest phishing_pot samples under 300 KB; SpamAssassin `easy_ham` (2,501) and `hard_ham` (251). A per-mail table for a sample chosen before scoring: the 15 newest phishing_pot samples, the first 10 hard-ham and first 5 easy-ham files.
4. **End-to-end check** in a new Apps Script project, "Email Scorer (final check, spec 5)", using crafted test mail already in the test inbox.
5. **README** sections as listed in the spec 5 brief; `docs/independent-review.md` with the 25-item checklist.

## Security
| Threat | Mitigation |
|---|---|
| Corpus mail committed by mistake | Corpora live in the session scratchpad, outside the repository; only the script is committed. |
| Real people's mail sent to the free AI tier | The calibration script never calls the AI; the AI eval reads only `eval/emails/` (crafted). |
| Personal data in screenshots | Screenshots of the add-on card on crafted mail only, cropped to the card. |
| A key typed or shown by the agent | Keys are added by the user in Script Properties; `.env.local` is gitignored and never printed. |

## Acceptance criteria
- **AC-1** Every legitimate eval mail is "No strong indicators" with the AI off, with a regression test.
- **AC-2** Each false-positive cause is shown with evidence and fixed in its own commit with a decision.
- **AC-3** No threshold was raised to hide a false positive; any weight or threshold change has a decision with before-and-after numbers.
- **AC-4** Calibration covers every crafted fixture, 10 or more phishing_pot samples and 10 or more legitimate public samples, with a per-mail table and recall, false-positive and precision counts in the README.
- **AC-5** No corpus file is committed; corpora are cited with their licenses.
- **AC-6** The D-12 gap (DMARC fail with an unaligned SPF pass) is decided and recorded.
- **AC-7** `main` is deployed to one clean test project and checked in Gmail: high-scoring mail, clean mail, blocklist, allowlist (including an unverified trusted sender), history, domain age, AI off and on, and every "unavailable" or "not configured" line that can be produced.
- **AC-8** Mobile is checked, or recorded as a limitation.
- **AC-9** The README covers every item in the spec 5 brief, with screenshots of crafted mail only.
- **AC-10** `docs/independent-review.md` maps all 25 checklist items, the changes made because of the review, and what we decided against.
- **AC-11** Stale "open" items in `requirements.md`, `tech-stack.md` and the roadmap are closed; `npm audit` is run.
- **AC-12** Lint, `tsc --noEmit`, tests, build, eval and audit pass; `/code-review` findings are fixed.

## Out of scope
New detection features, Safe Browsing, an external-lookups switch, new external sources, a backend.
