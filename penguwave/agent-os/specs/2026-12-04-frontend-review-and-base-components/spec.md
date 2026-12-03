# Spec 5a — Frontend review, fixes and base components

Shape: `shape.md`. Standards: `frontend.md`, `security.md`, `tech-stack.md`, `git-and-commits.md`.

## Goal
Remove every frontend security flaw and bad pattern that can be fixed without the API, and give the pages a small, tested set of base components built on design tokens. When this spec ends, lint, build and tests pass, untrusted text is rendered only as text, the app calls `/api` through the Vite proxy, and the events and users pages are built from `src/components/ui/`. The app still runs on the mock data.

## Requirements traced
| ID | How this spec satisfies it |
|---|---|
| B-8.1 | Review against `frontend.md` (K22 to K34); fixes K2, K4, K5, K8, K16, K18, K19, K20, K22, K23, K28, K32 (D-46) |
| F2 | `Badge` shows severity with a color per level that passes AA contrast (AC-14) |
| F10 | `EmptyState` shows "No events found." and "No users." (AC-16) |
| F11 | "Showing results for: <term>" with the count, rendered as text (AC-3) |
| B-8.2 | Tokens and base components replace the inline styles (D-39, D-47, D-48) |

## Design

### Fixes (no new behavior)
- **K4** The description is a `<p>` with the text as a JSX child and `white-space: pre-wrap` (D-18).
- **K5** `Showing results for: <strong>{search}</strong> ({n} events)` as JSX.
- **K8** The two `console.log` calls go. ESLint `no-console: error` enforces the rule from `frontend.md`.
- **K2** The password column goes. The add-user password field is `type="password"` with `autocomplete="new-password"`.
- **K16** `api.ts` uses `const API_BASE = "/api"`. `LoginModal` calls `/api/auth/login`. `vite.config.ts` proxies `/api` to `http://localhost:3001` (D-10). Login still fails without a backend, as it does today.
- **K20** `deleteUser` puts `encodeURIComponent(id)` into the path.
- **K19** Delete becomes `<button type="button">`.
- **K32** The export revokes the object URL in a `setTimeout(…, 0)` after `click()`.
- **K18** `WelcomeBanner.tsx` and its CSS are removed (D-16).
- **K22** `showLogin` starts from a lazy `useState` initializer that reads `sessionStorage`; the effect goes.
- **K23** `noUnusedLocals` and `noUnusedParameters` are on in `tsconfig.app.json`.

### Tokens (`src/styles/tokens.css`, D-48)
CSS custom properties on `:root`, imported once in `main.tsx`:
- Colors: text, muted text, background, surface, border, primary, danger, and the severity colors `--color-severity-high`, `-medium`, `-low`. Every text color reaches 4.5:1 on its background (K28).
- Spacing scale (`--space-1` … `--space-6`), radii, font sizes, and the monospace font family.

`App.css` keeps the global layout (body, navbar, container, modal) and switches to the tokens. Component styles live in each component's `*.module.css`.

### Base components (`src/components/ui/`, D-39, D-40, D-47)
Each component is a function component with typed props that extend the native element's attributes, a `variant` or `size` (or both) with defaults, a lookup object from variant to class name, and `className` merged last.

| Component | Variants | Native element | Used in 5a by |
|---|---|---|---|
| `Button` | `variant`: `primary`, `secondary`, `danger`; `size`: `md`, `sm` | `<button>`, `type="button"` by default | every button on the events and users pages |
| `TextField` | `size`: `md`, `sm`; `hideLabel` | `<label>` + `<input>`, linked through `useId` | search box, add-user email and password |
| `Select` | `size`: `md`, `sm`; `hideLabel` | `<label>` + `<select>` | severity filter, add-user role |
| `Badge` | `tone`: `high`, `medium`, `low`, `success`, `neutral` | `<span>` | event severity (table and detail), user status |
| `Table` | `density`: `normal`, `compact` | `<table>` with a `<caption>` (visually hidden when not shown) | events table, users table |
| `EmptyState` | none | `<p role="status">` | "No events found.", "No users." |

Rules for every component: text props are rendered as JSX children only; no prop accepts HTML; no inline `style`. `src/components/ui/README.md` lists the components, their variants and an example.

### Tests (D-41, D-49)
Vitest with `jsdom`, set up in `vite.config.ts` (`test` block) and `src/test/setup.ts` (loads `jest-dom`). Script `npm test` runs once (`vitest run`). Tests sit next to the code as `*.test.tsx`, and their names start with the AC id.

## Security
| Threat | Mitigation | Enforced in |
|---|---|---|
| Stored XSS via event description (K4) | JSX text, `pre-wrap` | `EventsPage`; test AC-2 |
| Reflected XSS via search term (K5) | JSX text | `EventsPage`; test AC-3 |
| Passwords in the console (K8) | Calls removed | `api.ts`, `LoginModal`; ESLint `no-console` |
| Password shown on screen (K2) | No column; masked field | `UsersPage`; test AC-5 |
| Path manipulation via id (K20) | `encodeURIComponent` | `api.ts`; test AC-7 |
| Fixed cross-origin host (K16) | Relative `/api`, Vite proxy | `api.ts`, `LoginModal`, `vite.config.ts`; test AC-6 |
| HTML injected through a base component | Children as text only, no HTML props | `components/ui/*`; test AC-13 |

## Acceptance criteria
**Tooling**
- **AC-1** `npm run lint`, `npm run build` and `npm test` pass in `frontend/`. `tsconfig.app.json` has `noUnusedLocals` and `noUnusedParameters` on. ESLint reports `console.log` as an error. (K8, K22, K23)

**Fixes**
- **AC-2** An event whose description is `<img src=x onerror=alert(1)>` shows that string as text in the detail view, and no `img` element is created. (K4)
- **AC-3** Typing `<b>x</b>` into the search box shows "Showing results for:" followed by the literal `<b>x</b>`, and no `b` element is created. (K5, F11)
- **AC-4** No file in `frontend/src` contains `innerHTML`, `dangerouslySetInnerHTML` or `console.log`.
- **AC-5** The users table has no password column. The add-user password field has `type="password"` and `autocomplete="new-password"`. (K2)
- **AC-6** `api.ts` and `LoginModal` request paths starting with `/api/`; no file in `frontend/src` contains `localhost`. `vite.config.ts` proxies `/api` to port 3001. (K16)
- **AC-7** `deleteUser("a/b?c")` requests `/api/users/a%2Fb%3Fc`. (K20)
- **AC-8** Delete is a `button`, reachable with Tab and triggered with Enter. (K19)
- **AC-9** Export creates the file, and the object URL is revoked only after `click()` returns. (K32)
- **AC-10** The welcome banner no longer exists in the app or in the source. (K18)

**Base components**
- **AC-11** Each component renders its default and every variant with the matching class, forwards native attributes (for example `disabled`, `aria-*`), and merges `className`.
- **AC-12** `Button` has role `button`, defaults to `type="button"`, and is triggered by Enter and Space. `TextField` and `Select` are found by their label text, including when the label is visually hidden. `Table` is found by its caption. `EmptyState` has role `status`.
- **AC-13** A component given `<script>` or `<img onerror>` as its text renders it as literal text.
- **AC-14** Each severity color and the muted text color reach 4.5:1 contrast on their backgrounds (values listed in `tokens.css`, checked once and noted in the commit). (K28)
- **AC-15** The events and users pages contain no inline `style` attributes and no hard-coded colors; their buttons, fields, selects, badges and tables come from `components/ui/`. (K24, K25)
- **AC-16** With no matching events, the page shows "No events found."; with no users, "No users." (F10)
- **AC-17** Everything that worked before still works on the mock data: search, severity filter, detail view, export, add and delete user, 404 page (F1 to F6, F9).

## Out of scope
Everything that needs the API, and the items `shape.md` assigns to 5b and 6: K1, K3, K6, K7, K9 to K15, K17, K21, K26, K27, K29 to K31, K33, K34. `ConfirmDialog` and the loading and error states (D-47). The login modal keeps its current markup until 5b replaces it.
