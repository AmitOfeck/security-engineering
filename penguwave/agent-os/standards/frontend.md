# Frontend Standard

How code in `frontend/` is written. Complements `security.md` and `tech-stack.md`. It is also the checklist for the spec 5a code review (D-34, D-38). Sources: React documentation, OWASP Cross Site Scripting Prevention and HTML5 Security Cheat Sheets, OWASP ASVS 5.0 (V3 web frontend security).

## Tooling
- Keep the given stack: React 19, Vite, TypeScript, react-router-dom, plus TanStack Query from spec 5b (D-52). No other UI framework or state library unless a spec justifies it.
- TypeScript `strict`, plus `noUnusedLocals` and `noUnusedParameters`. No `any`; data from the network is typed at the API boundary.
- `npm run lint` and `npm run build` (which type-checks) pass before every commit. CI runs them and `npm test` on every pull request (D-58).
- Node.js 22.23.4, from `.nvmrc` (D-155), enforced by `engines` and `engine-strict=true` in `.npmrc` (D-144).
- Install scripts run only from the `allowScripts` list, approved by exact version (D-43, D-143). The production audit (`npm audit --omit=dev --audit-level=high`) blocks CI (D-143). New versions are taken only when they are at least 7 days old (D-51).

## Talking to the API
- `src/lib/api/client.ts` (D-50, D-117) is the only place that calls `fetch`. Components call its functions, never `fetch` directly.
- Requests use the relative base path `/api` (D-10). No hard-coded hosts or ports.
- Every call checks the response status. An error response becomes a thrown error carrying the server's `error` message; a 401 triggers one refresh attempt, then logout (D-3).
- Values placed in a URL path are encoded with `encodeURIComponent`.
- The wire types live once, in `penguwave/shared/types/`, imported as `@shared/types` by the frontend and by the backend (D-121). They mirror `agent-os/product/api-spec.md` exactly; narrower shapes are derived with `Pick`, `Omit` or `extends`, never re-listed. No file declares a type, value list or guard that `shared/types` already has. A type never has a field the API does not return (no `password`, no event owner id, D-13).

## Authentication state
- The access token lives in memory only, never in `localStorage`, `sessionStorage` or a readable cookie (D-3).
- Auth state is one typed union: `loading`, `authenticated` (with `user`) or `anonymous` (D-53). The route guard renders nothing protected while the status is `loading`.
- Role or permission checks in the UI decide what to show. They are never the protection; the server enforces access. Links and pages follow `permissions` from `/me`, never the role name (D-104).

## Sessions in the browser (D-3, D-62, D-106, D-107)
- Every refresh goes through one function: one promise in flight per tab, `navigator.locks` across tabs. The refresh on page load starts once from module code, never from an effect (StrictMode runs effects twice).
- A request that gets 401 waits for that refresh and is retried once. If the refresh fails, the app signs out.
- Signing out (logout, failed refresh) clears the token and the whole query cache first, then calls the API; it works even when the request fails (ASVS 14.3.1). Other tabs are told through `BroadcastChannel`; messages carry only a type from a closed list, never a token or user data.
- The return target after login comes from router state only, and is used only if it is an internal path: one leading `/`, not followed by `/` or `\`, no control characters, same origin when parsed. Otherwise go to the default page (D-105).
- Values read from the URL (filters, ids) are validated or encoded before they go into a request. The method and path of every request are fixed in code.

## Errors and messages (D-112)
- The API client turns every failed response into an `ApiError` with `status`, the server's `error` string and `retryAfter`. One function maps it to the text the user sees; components never build messages from a response.
- Queries retry only network failures and 5xx, at most twice. A 4xx is never retried.
- A 401 at login shows one fixed message for every cause, so it never hints whether an account exists. A 429 shows the wait time from `Retry-After`.
- A 403 means the user lost access: refetch `/me` and leave the page. A 404 for an event says "not found" and nothing more (D-5).
- Server text is rendered as JSX text only, like all API data.

## Passwords in forms
- A password goes only into a POST body. Never into a URL, the query cache, browser storage or a log.
- After the request, successful or not, the password field is emptied and the mutation is reset, so no copy stays in memory.
- Password fields use `type="password"` and `autocomplete` (`current-password` at login, `new-password` when creating a user), and show the length rule (15-128 characters, D-60) next to the field.

## State and data (D-52, D-54, D-56)
- Server data is read and changed through TanStack Query hooks; components never keep their own copy of API data in `useState`.
- Logout, a failed refresh and a login as another user clear the whole query cache. The cache is never persisted to browser storage, and tokens are never put in it.
- After a change, invalidate the affected queries instead of editing cached data by hand.
- Logic (fetching, changes, filtering, computed values, form flows) lives in hooks in the feature folder; components render what hooks return. Visual state like open or closed may stay in the component. One concern per hook.
- Filters and paging that describe what the user is looking at live in the URL query string. Parse and validate every value read from the URL, fall back to the default on an invalid one, and reset the page to 1 when a filter changes. A valid value that is out of range (a page past the last one) is corrected once the server's answer shows the range, with `replace`, so Back does not return to it (D-141).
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
- Buttons, form fields, selects, badges, tables, dialogs and loading, error and empty states come from `src/shared/components/` (D-117). Pages compose them and do not restyle them.
- Each base component has typed variants (`variant`, `size`) with defaults, mapped to class names through a lookup object. It forwards native attributes and accepts `className`.
- Colors, spacing, radii and font sizes come from tokens in `src/styles/tokens.css` (CSS custom properties). No hard-coded colors or pixel sizes in component styles.
- Look (D-132 to D-137): shadows, radii, motion durations, z-index layers and control heights are tokens too. Every text color keeps 4.5:1 and every control border or focus indicator 3:1, with the measured numbers next to the token. Animations run only under `prefers-reduced-motion: no-preference` and never loop; `global.css` turns motion off under `reduce`. Layout reflows below 720px (the one literal breakpoint): tables scroll inside their card, never the page. Links get their focus ring from `global.css`.
- Component styles use CSS Modules. No Tailwind, class-variance-authority or headless UI library; prefer native elements (`<button>`, `<dialog>`, `<label>`).
- A component joins the library when a page needs it, not in advance.
- Every base component has Vitest and React Testing Library tests for its variants, accessible role and label, and keyboard use. `src/shared/components/README.md` lists the components and their variants.

## Components and UX
- Layout (D-117): `src/pages/<Name>/` per page area (page components at the root, then `api/`, `hooks/`, `components/`, `tests/`); `src/shared/components/<kebab-name>/` per base component; `src/shared/utils/` and `src/shared/hooks/`; `src/lib/api/` (the client and error mapping) and `src/lib/auth/` (session, provider, guards); `src/app/` (root, routes, `layout/`); `src/test/` helpers; `src/styles/`. Imports use `@/…`, never `../../` (D-119). Barrel `index.ts` only in `shared/components/<name>/` and `lib/auth/` (D-120). A component that grows past one screen is split.
- Tables (D-123): every table is a `DataTable` with columns defined in the page's own `<name>Columns.tsx`; it shows the empty state, `QueryBoundary` the loading and error states. No `<table>`, `<tr>`, `<th>` or `<td>` outside `src/shared/components/`; ESLint refuses them.
- Query states (D-125): a page renders every query through `QueryBoundary`, which shows loading, the `messageFor` error with Retry, and a fixed 404 text when given. Pages never import `LoadingState` or give `ErrorState` an `onRetry`; ESLint refuses both. Mutation errors and fixed messages use `ErrorState` directly.
- Details and titles (D-126, D-127): label–value details are a `DetailList` with fields defined in the page's own `<name>Fields.tsx`; every page title is a `PageHeader`. No `<dl>`, `<dt>`, `<dd>` or `<h1>` outside `src/shared/components/`; ESLint refuses them.
- Forms (D-128): every form is a `Form`, which stacks the fields, shows the title and the submit error (`role="alert"`, text only); a field's rule text is `TextField`'s `hint`. No `<form>` or `role="alert"` outside `src/shared/components/`; ESLint refuses them.
- Placement (D-129): a component under `pages/<Name>/components/` uses its page (hooks, constants, api) or `@shared/types`; one that uses neither is generic and lives in `src/shared/components/`. `sourceRules.spec.ts` fails otherwise. Layout repeated by two shared components goes in `shared.module.css`.
- Shared styles (D-130): field styles come from `shared/components/field.module.css`; small styles used in more than one place (`mutedText`, `buttonRow`, `statusText`, `inlineRow`) from `shared.module.css`. `sourceRules.spec.ts` fails when two CSS rules hold the same declarations.
- Text (D-131): every text a page shows comes from its `<PAGE>_TEXT` in `constants.ts` (`src/app/constants.ts` for the frame); text with values is a function there. ESLint refuses text written in JSX, in a text prop, or in a `header`/`label`/`text`/`title`/`message` key outside `constants.ts`. Shared components keep their own defaults.
- Selects (D-124): `Select` gets `options` built from the shared lists, with labels from the page's `constants.ts` (`Record<Role, string>` and the like). No `<option>` outside `src/shared/components/`; ESLint refuses it.
- Components (D-122): `const Name = ({ … }: NameProps) => …` with a named `interface NameProps`; `export const`, or `export default` for a page. Handlers and helpers are arrow functions. No `export function`, no inline prop types. ESLint enforces both (`func-style`, and a `no-restricted-syntax` rule on component props); `ErrorBoundary` stays a class.
- Checked automatically: ESLint refuses `../../` imports (D-119) and deep imports into `@/shared/components/<name>/…` or `@/lib/auth/…` (D-120); `src/app/tests/sourceRules.spec.ts` fails on a `.test` file or a spec outside `tests/` (D-118), and on any declaration of a name `@shared/types` already exports (D-121).
- Inside a feature (D-116): page components at the root; `api/<name>Api.ts` for its API calls; `hooks/` for hooks and the pure logic behind them; `components/` for components only this feature uses, each with its CSS Module.
- Boundaries (D-111): a page folder never imports another page folder; only `src/lib/api/client.ts` calls `fetch`; components render and hooks hold the logic (D-56). ESLint checks the first two.
- Every data view handles loading, error and empty states (F10).
- Buttons for actions, links for navigation. Form fields have labels; password fields use `type="password"` and suitable `autocomplete` values.
- Destructive actions (delete, disable) ask for confirmation.
- The result of every change is shown to the user: success through `showToast` (`role="status"`), failure through `showToast` (`role="alert"`) or next to the form (D-57). Toast text is plain text.
- Navigation links use `NavLink`, which sets `aria-current="page"` on the active link; no hand-written active-link logic.
- Persistent on/off state is named `selected` or `checked`, never `active` (`:active` means "being pressed").
- Every interactive element shows a visible focus style through `:focus-visible`: a 2px outline in `--color-primary`, as the base components already do. No global outline rule that doubles it, and no `outline: none` without a replacement.
