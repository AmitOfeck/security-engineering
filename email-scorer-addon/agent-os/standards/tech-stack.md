# Tech stack

## Add-on
- Google Apps Script, V8 runtime, with the card-based Google Workspace add-on framework (required by the assignment).
- Apps Script only, no backend (D-14).
- Source in TypeScript 6.0. esbuild bundles it into one file, lowered to ES2019 (D-17).
- `clasp` 3.4 pushes the bundle. Node 22 for local tools.
- Runtime libraries: `tldts`, `htmlparser2`, `punycode` (D-18). Dev only: Vitest, ESLint with `typescript-eslint`, `postal-mime`.
- Platform limits to respect:
  - 30 seconds per add-on execution;
  - 100 widgets per card;
  - `UrlFetchApp` quotas (from spec 2);
  - `PropertiesService` size limits (from spec 3).

## Decided elsewhere
- External enrichment: RDAP (D-9), URLhaus (D-13), the AI layer (D-10). Built in specs 2 and 4.
- Storage for user settings and scan history: `UserProperties` (D-15). Built in spec 3.
- OAuth scopes: D-16. Spec 1 uses only the two narrow Gmail scopes.
