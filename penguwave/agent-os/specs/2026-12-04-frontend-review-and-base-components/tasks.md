# Tasks — Spec 5a: Frontend review, fixes and base components

One task = one commit. Commands run in `frontend/`. After every task `npm run lint` and `npm run build` pass (from T1), `npm test` passes (from T3), and `npm run dev` shows a working app on the mock data. Every test name starts with its AC id.

## Tooling

- [x] **T1: Fix the lint error in the login-modal state (K22)**
  Replace the effect with a lazy `useState` initializer that reads `sessionStorage`.
  ACs: AC-1 (partial).
  Verify: `npm run lint` passes; on a new browser session the modal opens once, and after closing it stays closed on reload.
  Commit: `fix: initialize login modal state without an effect`

- [x] **T2: Turn on unused-code checks (K23)**
  `noUnusedLocals` and `noUnusedParameters` in `tsconfig.app.json`; remove anything they flag.
  ACs: AC-1 (partial).
  Verify: `npm run build` passes.
  Commit: `chore: enable unused-code checks in the frontend`

- [x] **T3: Test setup**
  Dev dependencies from D-49; `test` block in `vite.config.ts` (`jsdom`, setup file); `src/test/setup.ts`; `"test": "vitest run"`. One smoke test that renders `NotFound`.
  ACs: AC-1 (partial).
  Verify: `npm test` passes; `npm audit` shows no new findings from these packages.
  Commit: `test: add Vitest and React Testing Library to the frontend`

## Security fixes

- [x] **T4: Render event descriptions as text (K4)**
  ACs: AC-2, AC-4 (partial).
  Verify: test with a mocked event whose description holds an `img onerror` payload; manual check that multi-line text keeps its line breaks.
  Commit: `security: render event descriptions as text to prevent stored XSS`

- [x] **T5: Render the search term as text (K5)**
  ACs: AC-3, AC-4.
  Verify: test typing `<b>x</b>`.
  Commit: `security: render the search term as text to prevent XSS`

- [x] **T6: Stop logging passwords (K8)**
  Remove both `console.log` calls; ESLint `no-console: error`.
  ACs: AC-1 (partial), AC-4.
  Verify: `npm run lint` passes; adding a `console.log` makes it fail (checked locally, not committed).
  Commit: `security: stop writing passwords to the browser console`

- [x] **T7: Hide passwords on the users page (K2)**
  ACs: AC-5.
  Verify: test for the column headers and the field attributes.
  Commit: `security: remove the password column and mask the password field`

- [x] **T8: Relative API base path and Vite proxy (K16)**
  ACs: AC-6.
  Verify: test that `login` and `getUsers` call `/api/…` (mocked `fetch`); with the backend running, `curl localhost:5173/api/health` returns `{"status":"ok"}`.
  Commit: `fix: call the API through a relative /api path and the Vite proxy`

- [x] **T9: Encode the user id in request paths (K20)**
  ACs: AC-7.
  Verify: test with `a/b?c`.
  Commit: `security: encode user ids placed in request paths`

## Bugs and cleanup

- [x] **T10: Make delete a button (K19)**
  ACs: AC-8.
  Verify: test with `user-event`: Tab to Delete, press Enter, the row is gone.
  Commit: `fix: make delete a button instead of a link`

- [x] **T11: Revoke the export URL after the download starts (K32)**
  ACs: AC-9.
  Verify: test with mocked `URL.createObjectURL` and `revokeObjectURL` and fake timers; manual export in Firefox and Chrome.
  Commit: `fix: revoke the export URL only after the download starts`

- [x] **T12: Remove the welcome banner (K18)**
  Delete `WelcomeBanner.tsx` and the `.welcome-banner` styles (D-16).
  ACs: AC-10.
  Verify: `grep -ri welcome src` finds nothing; the app shows no banner.
  Commit: `chore: remove the assignment banner from the product`

## Tokens and base components

- [x] **T13: Design tokens and contrast (K28)**
  `src/styles/tokens.css` from the values in `App.css` (D-48); `App.css` uses the tokens; orange and `#999` replaced with AA-passing values. Contrast ratios noted in the commit body.
  ACs: AC-14.
  Verify: no hex colors left in `App.css` outside `tokens.css`; visual check that the app looks the same apart from the two colors.
  Commit: `feat: add design tokens and fix low-contrast colors`

- [x] **T14: `Button`, used on both pages**
  ACs: AC-11, AC-12, AC-13 (for `Button`).
  Verify: component tests; pages use `Button` for every button.
  Commit: `feat: add Button base component`

- [x] **T15: `TextField`, used for search and the add-user form (K25)**
  ACs: AC-11 to AC-13 (for `TextField`), AC-15 (partial).
  Verify: component tests; page tests find the search box by its label.
  Commit: `feat: add TextField base component with linked labels`

- [x] **T16: `Select`, used for the severity filter and the role (K25)**
  ACs: AC-11 to AC-13 (for `Select`), AC-15 (partial).
  Verify: component tests; filtering by severity still works.
  Commit: `feat: add Select base component`

- [x] **T17: `Badge`, used for severity and user status (F2)**
  ACs: AC-11 to AC-13 (for `Badge`), AC-14.
  Verify: component tests; severity colors in the table and the detail view.
  Commit: `feat: add Badge base component for severity and status`

- [x] **T18: `Table`, used for events and users**
  ACs: AC-11 to AC-13 (for `Table`), AC-15 (partial).
  Verify: component tests; clicking an event row still opens the detail view.
  Commit: `feat: add Table base component`

- [x] **T19: `EmptyState`, last inline styles removed (F10, K24)**
  `EmptyState` for "No events found." and "No users."; remaining inline styles on the events and users pages move to CSS Modules with tokens.
  ACs: AC-11 to AC-13 (for `EmptyState`), AC-15, AC-16.
  Verify: component tests; `grep -n "style={{" src/pages/EventsPage.tsx src/pages/UsersPage.tsx` finds nothing.
  Commit: `feat: add EmptyState and remove inline styles from the pages`

- [x] **T20: Component library README and final check**
  `src/components/ui/README.md` (components, variants, one example each). Walk through AC-17 by hand on the mock data. Run `npm audit` and note the result (K13 is fixed in spec 6).
  ACs: AC-17.
  Verify: every AC above checked; all three commands pass.
  Commit: `docs: list the base components and their variants`
