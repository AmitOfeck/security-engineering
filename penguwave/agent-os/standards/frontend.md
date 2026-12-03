# Frontend Standard

How code in `frontend/` is written. Complements `security.md` and `tech-stack.md`. It is also the checklist for the spec 5a code review (D-34, D-38). Sources: React documentation, OWASP Cross Site Scripting Prevention and HTML5 Security Cheat Sheets, OWASP ASVS 5.0 (V3 web frontend security).

## Tooling
- Keep the given stack: React 19, Vite, TypeScript, react-router-dom. No new UI framework or state library unless a spec justifies it.
- TypeScript `strict`, plus `noUnusedLocals` and `noUnusedParameters`. No `any`; data from the network is typed at the API boundary.
- `npm run lint` and `npm run build` (which type-checks) pass before every commit.

## Talking to the API
- `src/api.ts` (from spec 5b, `src/api/client.ts`, D-50) is the only place that calls `fetch`. Components call its functions, never `fetch` directly.
- Requests use the relative base path `/api` (D-10). No hard-coded hosts or ports.
- Every call checks the response status. An error response becomes a thrown error carrying the server's `error` message; a 401 triggers one refresh attempt, then logout (D-3).
- Values placed in a URL path are encoded with `encodeURIComponent`.
- Types in `src/types.ts` mirror `agent-os/product/api-spec.md` exactly. A type never has a field the API does not return (no `password`, no event owner id, D-13).

## Authentication state
- The access token lives in memory only, never in `localStorage`, `sessionStorage` or a readable cookie (D-3).
- Role or permission checks in the UI decide what to show. They are never the protection; the server enforces access.

## Rendering untrusted data
- All data from the API is untrusted, including event text (D-18). Render it through JSX text only.
- Never use `innerHTML`, `dangerouslySetInnerHTML`, `eval`, or string-built HTML.
- Never put API data into `href`, `src` or `style` without validating it first (for example, reject `javascript:` URLs).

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
