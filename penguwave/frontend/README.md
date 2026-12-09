# PenguWave Frontend

The PenguWave web app, built with React 19, Vite and TypeScript. It has a login page, an events page and a user management page.

- The data comes from the backend API. The mock events now live in `backend/data/mock_events.json`, and the backend loads them into its database (D-33).
- API contract: `docs/api_contract.md`.

## Run

To run the whole project (backend and frontend together), follow [`../README.md`](../README.md). It takes one command: `npm run dev` from `penguwave/`.

To run only the frontend, the backend must already run. The `/api` proxy targets port 3001, or `PORT` from the environment or `backend/.env` when it is set:

1. Install Node.js 22.23.4 (`nvm use` reads `.nvmrc`). On an older version, `npm ci` stops with `EBADENGINE`.
2. Install the dependencies from the lock file:
   ```bash
   npm ci
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```

The app runs at http://localhost:5173. Calls to `/api` go to the backend through Vite's proxy.

## Other commands
- `npm run lint`: checks the code style and rules.
- `npm run build`: type-checks and builds to `dist/`.
- `npm test`: runs the component tests.
- `npm run preview`: serves the built `dist/` with the production Content Security Policy (D-145).
