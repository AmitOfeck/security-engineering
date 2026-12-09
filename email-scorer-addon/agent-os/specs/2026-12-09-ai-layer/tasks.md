# Tasks: Add-on spec 4, the bounded AI layer

The add-on stays deployable after every group. `npm run check` means lint, `tsc --noEmit`, tests and build.

## Group 1: Pure AI core (no network yet)
- [x] T1: `ai/prepare.ts` (D-52), `ai/request.ts` (D-51, D-56), `ai/response.ts` (D-53), `ai/run.ts` (D-56, D-57), with tests on a crafted fixture and recorded-shape responses (AC-1, AC-2, AC-4, AC-7, AC-10, AC-11, AC-13).
- **Verify:** `npm run check`.

## Group 2: Signal, scoring and card
- [x] T2: Types, the `ai` source, `aiSignal`, `REASONS`, `INFO`; `NEVER_STRONG` covers AI through `text` (AC-3, AC-5, AC-6).
- **Verify:** `npm run check`.

## Group 3: Switch, adapter, manifest (deployable)
- [x] T3: The `ai` user key, `readGeminiKey`, the settings switch and `onSetAi`, `src/net/ai.ts`, wiring in `actions.ts`, the allowlist entry and its test (AC-1, AC-12, AC-13).
- **Verify:** `npm run check`; `dist/appsscript.json` has the new prefix.

## Group 4: Evaluation
- [x] T4: Crafted eval emails and a runner that scores each with AI off and on against the real API; measure latency for gemini-3.5-flash-lite (gemini-4-hydrogen could not be measured: free-tier limits); record D-55 (AC-8, AC-9).
- **Verify:** the results table in `report.md`.

## Group 5: Documents
- [x] T5: README (the AI layer, data sent and to whom, cost, the D-14 production note, limitations, key setup), `docs/how-detection-works.md`, roadmap row, tech-stack standard (AC-14).
- **Verify:** read through; links resolve.

## Group 6: Verification
- [ ] T6: Deploy to the separate test project; the user adds the key; Gmail check with the switch off and on, one reworded phishing mail, one injection mail, and the key removed.
- [ ] T7: `npm audit`, bundle size, `/code-review` and fixes (each security fix its own commit), then `report.md`.
- **Verify:** `report.md` lists pass, fail or not verified for AC-1 to AC-14.
- [x] T3b: Switch the provider to the free Gemini API after the user's decision (D-58).
