# PenguWave Frontend

React + Vite + TypeScript frontend for the PenguWave security operations portal: a login modal, an events/alerts page and a user management page.

- Mock security events: moved to `backend/data/mock_events.json`; the backend seeds them and the app loads events from the API (D-33).
- API contract: `docs/api_contract.md`

## Run

Requires Node.js 18+.

```bash
npm install
npm run dev
```

The app runs at http://localhost:5173.
