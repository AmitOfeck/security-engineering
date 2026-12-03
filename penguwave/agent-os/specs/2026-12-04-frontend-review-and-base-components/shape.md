# Shape: Spec 5a — Frontend review, fixes and base components

## Summary
A review of the whole frontend against `agent-os/standards/frontend.md` found twelve new issues, numbered K22 to K33, plus one more (K34) found while writing this document. This spec fixes, one commit each, every known issue that needs no API: K2, K4, K5, K8, K16, K18, K19, K20, K22, K23, K28 and K32. It also builds the first base components in `frontend/src/components/ui/`, with design tokens, CSS Modules and component tests, and switches the current pages onto each component as it is built. The app keeps running on the mock data: the events JSON import (K6), login, tokens and every API call stay as they are until spec 5b.

## Requirements covered
B-8.1 (review and fix), F2 (colored severity), F10 (empty states), F11 (search term shown as text), and the styling part of B-8.2.
Decisions served: D-10, D-16, D-18, D-34, D-38 to D-41, and new D-46 to D-49.

## Review findings (K22 to K34)
Added to the known-issues table in `requirements.md`, each with the spec that fixes it.

| # | Finding | Fixed in |
|---|---|---|
| K22 | `npm run lint` fails: `setState` called inside an effect in `App.tsx` | 5a |
| K23 | `tsconfig.app.json` turns off `noUnusedLocals` and `noUnusedParameters` | 5a |
| K24 | Inline styles with hard-coded colors and pixel sizes on every page | 5a, as pages move onto the base components (the login modal is replaced in 5b) |
| K25 | Labels are not linked to their inputs; the search box and the severity filter have no label | 5a for the pages (`TextField`, `Select`); 5b for the login form (K7) |
| K26 | Event rows open only by mouse click, not by keyboard | 5b, with K30 |
| K27 | The login modal is a plain `div`: no dialog role, no Escape key, no focus handling; "✕" has no accessible name | 5b, with K7 |
| K28 | Contrast below WCAG AA: orange severity text (about 2:1) and `#999` grey text | 5a, through the tokens |
| K29 | `api.ts` returns untyped JSON; `role` and `status` are plain `string` | 5b, with K10 and K11 |
| K30 | `EventsPage` is longer than one screen; the detail view should be its own component | 5b |
| K31 | The navbar works out the active link by hand; `NavLink` also sets `aria-current` | 5b, with K14 and K21 |
| K32 | Export revokes the object URL right after `click()`, so the download can fail in some browsers | 5a |
| K33 | No Content Security Policy for the frontend | 6, in the production deployment notes |
| K34 | The frontend declares no Node.js version; Vite 7 needs 22.12 or later and warns on older versions | 6, with the one-command run |

## Attacker-controlled input
- Event text: title, description, hostname, IPs and tags. Today it comes from the bundled mock file, and after 5b from the API. Security event text often quotes attacker content (D-18).
- The search box, which is reflected on the page (F11).
- The add-user form fields.
- After 5b, a user id from the API placed in a request path (K20).

## Threats and planned mitigations
| Threat | Mitigation |
|---|---|
| Stored XSS through an event description (K4) | Render as JSX text; line breaks kept with `white-space: pre-wrap` (D-18) |
| Reflected XSS through the search term (K5) | JSX text inside `<strong>`; no `dangerouslySetInnerHTML` |
| Passwords in the browser console (K8) | Remove the `console.log` calls; ESLint `no-console` keeps them out |
| Password shoulder-surfing and leak through the table (K2) | No password column; `type="password"`, `autocomplete="new-password"` |
| Path manipulation through a user id (K20) | `encodeURIComponent` on every path value |
| Requests to a fixed host, which blocks the single-origin cookie setup (K16) | Relative `/api` base path; the Vite dev server proxies it to port 3001 (D-10) |
| A future `innerHTML` or inline style slipping back in | Base components render only through JSX and take no HTML props; tests cover hostile text |

## Decisions made in this shape
Approved by the user on 2026-12-04, recorded in `agent-os/product/decisions.md`:
- **D-46** The 5a fix list: the required K items, plus K2, K22, K23, K28 and K32. K1, K10 and K14 stay in 5b.
- **D-47** Pages move onto each base component as soon as it is built (amends D-39). `ConfirmDialog` and the loading and error states wait for 5b, the first spec that uses them.
- **D-48** Tokens keep the current look; only colors that fail WCAG AA contrast change.
- **D-49** Test tools: Vitest, React Testing Library, `user-event`, `jest-dom` and `jsdom`.

## Defaults (no separate decision)
- The branch is based on `spec/1-backend-foundation`, because the standard and D-34 to D-41 exist only there.
- K22 is fixed with a lazy `useState` initializer. Spec 5b replaces the whole modal logic (K7), so the fix stays minimal.
- K19 first becomes a native `<button>` in its own commit, then moves onto `Button` with the other buttons.
- The search box gets a visually hidden label, so the layout does not change.

## New dependencies (dev only)
| Package | Why |
|---|---|
| `vitest` | Test runner, the same as the backend (D-36, D-41) |
| `@testing-library/react` | Renders components the way a user sees them |
| `@testing-library/user-event` | Real keyboard and click events, for the keyboard tests `frontend.md` requires |
| `@testing-library/jest-dom` | Readable checks such as `toBeDisabled` and `toHaveAccessibleName` |
| `jsdom` | Browser environment for the tests |

## Out of scope
- Removing the events JSON import (K6), the login gate and tokens (K7, K9), API calls and status checks (K11, K12), and the hard-coded users (K1, K3, K10, K14, K15, K17). All belong to 5b.
- State management (B-8.2), decided in the 5b shape.
- `ConfirmDialog`, loading and error states: built in 5b, when a page first needs them (D-47).
- Dependency updates (K13), CSP (K33) and the Node.js version (K34): spec 6.
