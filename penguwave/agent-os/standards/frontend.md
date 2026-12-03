# Frontend Standard

How code in `frontend/` is written. Complements `security.md` and `tech-stack.md`. It is also the checklist for the spec 5a code review (D-34, D-38). Sources: React documentation, OWASP Cross Site Scripting Prevention and HTML5 Security Cheat Sheets, OWASP ASVS 5.0 (V3 web frontend security).

## Tooling
- Keep the given stack: React 19, Vite, TypeScript, react-router-dom, plus TanStack Query from spec 5b (D-52). No other UI framework or state library unless a spec justifies it.
- TypeScript `strict`, plus `noUnusedLocals` and `noUnusedParameters`. No `any`; data from the network is typed at the API boundary.
- `npm run lint` and `npm run build` (which type-checks) pass before every commit. CI runs them and `npm test` on every pull request (D-58).

## Talking to the API
- `src/api.ts` (from spec 5b, `src/api/client.ts`, D-50) is the only place that calls `fetch`. Components call its functions, never `fetch` directly.
- Requests use the relative base path `/api` (D-10). No hard-coded hosts or ports.
- Every call checks the response status. An error response becomes a thrown error carrying the server's `error` message; a 401 triggers one refresh attempt, then logout (D-3).
- Values placed in a URL path are encoded with `encodeURIComponent`.
- Types in `src/types.ts` mirror `agent-os/product/api-spec.md` exactly. A type never has a field the API does not return (no `password`, no event owner id, D-13).

## Authentication state
- The access token lives in memory only, never in `localStorage`, `sessionStorage` or a readable cookie (D-3).
- Auth state is one typed union: `loading`, `authenticated` (with `user`) or `anonymous` (D-53). The route guard renders nothing protected while the status is `loading`.
- Role or permission checks in the UI decide what to show. They are never the protection; the server enforces access.

## State and data (D-52, D-54, D-56)
- Server data is read and changed through TanStack Query hooks; components never keep their own copy of API data in `useState`.
- Logout, a failed refresh and a login as another user clear the whole query cache. The cache is never persisted to browser storage, and tokens are never put in it.
- After a change, invalidate the affected queries instead of editing cached data by hand.
- Logic (fetching, changes, filtering, computed values, form flows) lives in hooks in the feature folder; components render what hooks return. Visual state like open or closed may stay in the component. One concern per hook.
- Filters and paging that describe what the user is looking at live in the URL query string. Parse and validate every value read from the URL, fall back to the default on an invalid one, and reset the page to 1 when a filter changes.
- A state with more than two flags is a typed union with a `status` field, not separate booleans.

## Rendering untrusted data
- All data from the API is untrusted, including event text (D-18). Render it through JSX text only.
- Never use `innerHTML`, `dangerouslySetInnerHTML`, `eval`, or string-built HTML.
- Never put API data into `href`, `src` or `style` without validating it first (for example, reject `javascript:` URLs).
- Timestamps are formatted only by `formatTimestamp`, in UTC with a `UTC` label (D-55). No `toLocaleString()` in components.

## Secrets and logging
- Nothing secret in client code: everything in the bundle, including `VITE_` variables, is public.
- No `console.log` in committed code. Never log passwords, tokens or user data.

## Base components and tokens (D-39 to D-41)
- Buttons, form fields, selects, badges, tables, dialogs and loading, error and empty states come from `src/components/ui/`. Pages compose them and do not restyle them.
- Each base component has typed variants (`variant`, `size`) with defaults, mapped to class names through a lookup object. It forwards native attributes and accepts `className`.
- Colors, spacing, radii and font sizes come from tokens in `src/styles/tokens.css` (CSS custom properties). No hard-coded colors or pixel sizes in component styles.
- Component styles use CSS Modules. No Tailwind, class-variance-authority or headless UI library; prefer native elements (`<button>`, `<dialog>`, `<label>`).
- A component joins the library when a page needs it, not in advance.
- Every base component has Vitest and React Testing Library tests for its variants, accessible role and label, and keyboard use. `src/components/ui/README.md` lists the components and their variants.

## Components and UX
- Pages in `src/pages/`, shared pieces in `src/components/`. From spec 5b, code is grouped by feature: `src/api/`, `src/auth/`, `src/features/<name>/`, with `src/components/ui/` unchanged; no barrel files (D-50). A component that grows past one screen is split.
- Every data view handles loading, error and empty states (F10).
- Buttons for actions, links for navigation. Form fields have labels; password fields use `type="password"` and suitable `autocomplete` values.
- Destructive actions (delete, disable) ask for confirmation.
- The result of every change is shown to the user: success through `showToast` (`role="status"`), failure through `showToast` (`role="alert"`) or next to the form (D-57). Toast text is plain text.
- Navigation links use `NavLink`, which sets `aria-current="page"` on the active link; no hand-written active-link logic.
- Persistent on/off state is named `selected` or `checked`, never `active` (`:active` means "being pressed").
- Every interactive element shows a visible focus style through `:focus-visible`: a 2px outline in `--color-primary`, as the base components already do. No global outline rule that doubles it, and no `outline: none` without a replacement.
