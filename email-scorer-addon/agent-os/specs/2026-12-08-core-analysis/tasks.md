# Tasks: Add-on spec 1, foundation and core analysis

The add-on stays deployable after every group. `npm run check` means lint, `tsc --noEmit`, tests and build.

## Group 1: Project setup (deployable: homepage and a placeholder card)
- [x] T1: `package.json` with pinned versions, `.nvmrc`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, and `.gitignore` entries for `dist/` and `.clasp.json`.
- [x] T2: `build.mjs` (esbuild IIFE `App`, ES2019, global stubs, copies the manifest into `dist/`), plus `appsscript.json` with the two scopes and the contextual and homepage triggers. A test checks the scopes (AC-41).
- [x] T3: `src/main.ts` with `onHomepage` and a placeholder `onGmailMessage`, both behind the top-level error handling (AC-39 shape).
- [x] T4: GitHub Actions workflow `addon-ci.yml`: path-filtered, read-only token, pinned actions, check plus audit, no deploy.
- **Verify:** `npm run check` passes, and `dist/Code.js` contains `function onGmailMessage`.

## Group 2: Parsing and domain helpers
- [ ] T5: `parse/headers.ts`: cut at the first blank line, unfold, list every copy (AC-1).
- [ ] T6: `parse/address.ts`: display name and address from `getFrom()`-style strings.
- [ ] T7: `domain.ts`: registrable domain (private suffixes), host from URL, IP, punycode (AC-20 support).
- [ ] T8: `parse/html.ts`: links, visible text and hidden text in one htmlparser2 pass (AC-2).
- [ ] T9: `test/eml.ts`: postal-mime to `MessageInput`, plus the first fixtures.
- **Verify:** `npm run check`.

## Group 3: Scoring, view-model, card and adapter (deployable: a real card with no signals yet)
- [ ] T10: `types.ts` and `scoring.ts`: caps, strong or weak, `NEVER_STRONG`, both overrides, thresholds (AC-30 to AC-35).
- [ ] T11: `view/text.ts`: `displayText` (truncate, make visible, escape) and `defang` (AC-37, AC-38).
- [ ] T12: `view/viewModel.ts`: sort, top 8, override line, info lines, next steps, not-checked line (AC-36).
- [ ] T13: `card/render.ts`, `gmail/adapter.ts` (header cut, 1 MB HTML cap, names and types only), and `analyze.ts` wired into `main.ts`. A lint rule forbids `UrlFetchApp`, `getBytes`, `getDataAsString` and `copyBlob` (AC-22, AC-25).
- **Verify:** `npm run check`; a test that `analyze()` throwing yields the error card view (AC-39).

## Group 4: Signals (one commit each)
- [ ] T14: Sender authentication (AC-3 to AC-8).
- [ ] T15: Brands, confusables, the lookalike function, impersonation, and Reply-To (AC-9 to AC-17, AC-14).
- [ ] T16: Links, with the tracker list (AC-18 to AC-21).
- [ ] T17: Attachments (AC-23, AC-24).
- [ ] T18: Hidden text (AC-26, AC-27).
- [ ] T19: Text rules (AC-28, AC-29).
- **Verify:** `npm run check` after each task. After T19, deploy with clasp and open a crafted email and a normal email in Gmail (AC-40).

## Group 5: Verification and documents
- [ ] T20: Deploy, test in Gmail, measure a large message (AC-40 to AC-42).
- [ ] T21: Update `docs/how-detection-works.md` for D-12 and D-17 to D-31. Add a run-and-deploy section to the add-on README.
- [ ] T22: `npm audit`, bundle size, `/code-review` and fixes, then `report.md` with every acceptance criterion and its evidence.
- **Verify:** `report.md` lists pass, fail or not verified for AC-1 to AC-43.
