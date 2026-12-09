# Tasks: Add-on spec 3, user controls

The add-on stays deployable after every group. `npm run check` means lint, `tsc --noEmit`, tests and build.

## Group 1: Shape and decisions
- [x] T1: `shape.md`, `spec.md`, `tasks.md`; D-36 to D-41 in `decisions.md`.
- **Verify:** every choice in `shape.md` has its D-n entry.

## Group 2: Pure core (lists, history, stored data, analysis effect)
- [ ] T2: `user/lists.ts`: normalize and validate entries, add, remove by index, match, sender entry (AC-5, AC-7, AC-8, AC-10, AC-11, AC-12).
- [ ] T3: `user/history.ts` and `user/stored.ts`: parse stored JSON, record a scan, collapse repeats (AC-13, AC-14, AC-18).
- [ ] T4: `user/apply.ts`, the `user` category and the new templates; `analyze()` applies the lists (AC-1 to AC-6, AC-16).
- **Verify:** `npm run check`.

## Group 3: Storage adapter, screens and callbacks (deployable)
- [ ] T5: `storage/userStore.ts` with the user lock; lint rule and guard test scoped to `src/storage/` (AC-19).
- [ ] T6: `view/settingsView.ts` and `card/settings.ts`: settings, list and history screens; escaped values (AC-9).
- [ ] T7: `actions.ts`, `main.ts`, `build.mjs` stubs, result-card buttons; manifest `script.storage` and the universal action (AC-17, AC-20).
- **Verify:** `npm run check`; deploy and open Settings in Gmail.

## Group 4: Verification and documents
- [ ] T8: Gmail checks: block, trust with DMARC pass, spoofed trusted domain, history fill and clear, HTML entry (AC-1, AC-3, AC-4, AC-9, AC-11, AC-15, AC-17, AC-20).
- [ ] T9: README, `docs/how-detection-works.md`, roadmap row.
- [ ] T10: `npm audit`, bundle size, `/code-review` and fixes, `report.md`.
- **Verify:** `report.md` lists pass, fail or not verified for AC-1 to AC-21.
