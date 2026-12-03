# Tech stack

Decisions behind these choices: `agent-os/product/decisions.md` (D-1, D-3, D-10).

## Frontend (given)
- React 19, Vite, TypeScript, react-router-dom. Located in `frontend/`.
- Keep the existing stack. Do not add a UI framework or state library unless a spec justifies it.
- In development, API calls go to `/api` and Vite proxies them to the backend (single origin).

## Backend
- **Framework:** NestJS, TypeScript (strict mode). Located in `backend/`.
- **Database:** SQLite through TypeORM. Parameterized queries only; never interpolate input into SQL.
- **Validation:** global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`; every request body and query is a DTO with class-validator rules.
- **Auth:** short-lived JWT access token (Bearer) + rotating opaque refresh token in an `httpOnly` cookie, stored hashed.
- **Passwords:** a slow, salted hash (argon2id or bcrypt; pick one in the auth spec and record it).
- **Authorization:** guards check permissions (never role names); one scope function builds ownership conditions for queries.
- **Security middleware:** security headers and rate limiting on auth endpoints.
- **Config:** environment variables via an untracked `.env`; `.env.example` is committed.
- **Tests:** Jest + supertest, including negative authorization tests.

## Running locally
- Backend on port 3001, frontend on port 5173.
- One command to start both is a goal for the README (A-7.1).
