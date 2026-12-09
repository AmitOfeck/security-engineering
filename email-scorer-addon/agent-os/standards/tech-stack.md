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
  - `UrlFetchApp`: 20,000 calls a day on a consumer account; one `fetchAll` per email, 5 s timeout (D-44); plus at most one Gemini call per email when AI analysis is on, 10 s timeout, `maxOutputTokens` 1024 (D-56, D-58);
  - `CacheService`: values up to 100 KB, at most 6 hours (D-45);
  - `PropertiesService`: 9 KB per value, 500 KB per store (D-38, D-40).

## Decided elsewhere
- External enrichment: RDAP (D-9, D-42), URLhaus (D-13, D-47), built in spec 2; the AI layer (D-10), spec 4.
- Storage for user settings and scan history: `UserProperties` (D-15). Built in spec 3.
- OAuth scopes: D-16. Spec 1 uses only the two narrow Gmail scopes.
