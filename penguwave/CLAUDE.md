# PenguWave — agent instructions

This folder is a self-contained project: a secure backend for an existing React frontend (a security operations portal).

## Scope
- Work only inside this folder. Never read, reference, or modify sibling folders in the repository. They are unrelated projects.
- Start every session from this folder, not from the repository root.

## Where things are
- `frontend/` — the provided React + Vite app. It is intentionally insecure; fixing it is part of the work.
- `backend/` — the NestJS backend we build (see `agent-os/standards/tech-stack.md`).
- `frontend/docs/api_contract.md` — the expected API.
- `frontend/data/mock_events.json` — the 50 mock security events.
- `agent-os/product/` — mission and the exact requirements. Source of truth.
- `agent-os/standards/` — rules every change follows. Index in `agent-os/standards/index.md`.
- `agent-os/specs/` — one folder per spec.
- `docs/` — deliverables written for reviewers (threat model, decision log).

## Workflow
`/shape-spec` → `/write-spec` → `/create-tasks` → `/implement-tasks`

## Rules
- Design decisions belong to the user. Propose options with a recommendation, then ask.
- Every decision is recorded in `docs/decisions.md`.
- Never commit or push without explicit approval.
- Keep it simple. The assignment explicitly warns against over-engineering.
