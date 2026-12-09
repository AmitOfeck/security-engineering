# Tech stack

Decisions behind these choices: `agent-os/product/decisions.md` (D-1, D-3, D-10, D-39 to D-41, D-52).

## Frontend (given)
- React 19, Vite, TypeScript, react-router-dom. Located in `frontend/`.
- Keep the existing stack. Do not add a UI framework or state library unless a spec justifies it.
- State: TanStack Query for server data, one React Context for authentication (D-52). No Redux.
- Styling: plain CSS. Design tokens are CSS custom properties; base components in `src/components/ui/` use CSS Modules and typed variants (D-39, D-40).
- Tests: Vitest and React Testing Library for the base components (D-41).
- In development, API calls go to `/api` and Vite proxies them to the backend (single origin).

## Backend
- **Framework:** NestJS 12, TypeScript (strict mode), ES modules, Node.js 22 LTS (22.23.4, D-155). Located in `backend/` (D-35, D-36).
- **Database:** SQLite through TypeORM, without Docker. Parameterized queries only; never interpolate input into SQL.
- **Database portability (D-1):** the same code must run on SQLite and Postgres. Database choice lives only in the database config module. Services use repositories, never drivers. Portable types only (string ids, app-generated UUIDs for new records, UTC timestamps, string enums validated in code). No raw SQL; case-insensitive search via `LOWER(...) LIKE LOWER(...)`. Migrations written with TypeORM's schema API.
- **Validation:** global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`; every request body and query is a DTO with class-validator rules.
- **Auth:** short-lived JWT access token (Bearer) + rotating opaque refresh token in an `httpOnly` cookie, stored hashed.
- **Passwords:** argon2id (D-17).
- **Authorization:** guards check permissions (never role names); one scope function builds ownership conditions for queries.
- **Security middleware:** security headers and rate limiting on auth endpoints.
- **Config:** environment variables via an untracked `.env`; `.env.example` is committed.
- **Tests:** Vitest + supertest, including negative authorization tests (D-36).

## Running locally
- Backend on port 3001, frontend on port 5173.
- `npm run setup` then `npm run dev` from `penguwave/` installs and starts both (D-142). Node.js 22.23.4 for both apps (D-144, D-155).
