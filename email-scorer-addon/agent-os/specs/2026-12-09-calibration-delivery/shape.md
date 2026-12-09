# Shape: Add-on spec 5, calibration and delivery

## Summary
The last spec of Part 1. It makes the submission correct, complete and easy to grade. It has five parts, in priority order:
1. **False positives on legitimate mail.** The spec 4 eval scored seven crafted legitimate mails as "Suspicious" with the AI off (40 to 50 points). Find the cause and fix it at the root.
2. **Calibration** (D-8, D-12): run the scorer on crafted mail and on public phishing and legitimate samples; publish a results table; tune only where the data shows a problem; settle the D-12 gap from the spec 1 report.
3. **End-to-end check** of `main` as one product, in one clean Apps Script test project, in Gmail.
4. **The final README**, for a software engineer who is not a security specialist.
5. **The independent-review mapping** (`docs/independent-review.md`), then cleanup.

## What this spec covers
- Root-cause fixes for false positives, each with a regression test and its own decision.
- A local calibration script, and results from public corpora that stay outside the repository.
- Docs: README, `docs/independent-review.md`, the D-60 change in `docs/how-detection-works.md`, stale "open" items.

## What it must not cover
- New detection features, Safe Browsing, an external-lookups switch, any new external source, or a backend. Missing items are documented, not built.
- Weight or threshold changes without data and a decision of their own.
- Running the AI on corpus mail from real people: the free Gemini tier may use what it receives (D-58). The AI runs only on crafted mail.

## Decisions served
- D-8 and D-12: the weights were estimates "to be checked against samples before submission".
- D-29: corpora are used locally only and cited, never committed.
- D-14, D-58: the README's production note.

## Requirements covered
| ID | How |
|----|-----|
| G-3, G-5 | D-59 to D-62 with before-and-after numbers; the independent-review mapping. |
| G-4 | The README rewritten for a non-specialist, with a glossary and a worked example. |
| DL-2 | Architecture, APIs, features mapped to X-1 to X-5, known limitations. |
| R-2 to R-4, X-3 | Calibration results table. |

## Sources and licenses (checked 2026-12-09)
- `phishing_pot` (github.com/rf-peixoto/phishing_pot): its LICENSE file is CC BY-NC 4.0. Used locally, cited, not redistributed.
- SpamAssassin public corpus (spamassassin.apache.org/old/publiccorpus/): no formal license; copyright stays with the senders. Used locally, cited.
- No other corpus was used.

## Risks
- phishing_pot mail was received by Outlook, so the add-on sees no Gmail header. Mitigation: a second run that reads the topmost header as if Gmail wrote it, clearly labelled as an approximation.
- The legitimate corpus is from 2002 and predates DMARC and modern email services. Mitigation: the crafted legitimate set is the modern ham; the README says the sample is a sanity check, not a statistical evaluation.
