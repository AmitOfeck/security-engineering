# Tasks: Add-on spec 5, calibration and delivery

`npm run check` means lint, `tsc --noEmit`, tests and build.

## Group 1: False positives
- [x] T1: Score the eval set with the AI off and list each finding; find the cause (all seven: own-domain lookalike from the test recipient, D-59); fix the fixtures; add `test/eval-legit.test.ts` (AC-1, AC-2).
- **Verify:** `npm run check`; every L-mail is "No strong indicators".

## Group 2: Calibration
- [x] T2: `eval/calibrate.ts` and `npm run calibrate` (AC-4).
- [x] T3: Download the corpora outside the repository; run them; read the misses and false positives (AC-4, AC-5).
- [x] T4: Fix what the data shows: one strong finding is at least Suspicious (D-60); combining marks hide brands (D-61); decide the D-12 gap (D-62). Each with tests (AC-3, AC-6).
- [x] T5: Rerun the AI eval on the fixed fixtures.
- **Verify:** before-and-after numbers in each decision.

## Group 3: End-to-end check
- [ ] T6: Create "Email Scorer (final check, spec 5)", push, install the test deployment; the user approves consent and adds `GEMINI_API_KEY`; run the Gmail flow; take card screenshots of crafted mail (AC-7, AC-8).

## Group 4: Documents
- [x] T7: README rewrite (AC-9); `docs/independent-review.md` (AC-10); D-60 in `docs/how-detection-works.md`.
- [ ] T8: Stale "open" items, consistent tone, `npm audit` (AC-11).

## Group 5: Verification
- [ ] T9: QA run, `/code-review` and fixes, `report.md` (AC-12).
