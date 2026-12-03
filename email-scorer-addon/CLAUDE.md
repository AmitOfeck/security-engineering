# Email Scorer Add-on — agent instructions

This folder is a self-contained project: a Gmail add-on that analyzes an opened email and produces an explainable maliciousness score.

## Scope
- Work only inside this folder. Never read, reference, or modify sibling folders in the repository. They are unrelated projects.
- Start every session from this folder, not from the repository root.

## Where things are
- `agent-os/product/` — mission, exact requirements, and the decision log. Source of truth.
- `agent-os/standards/` — rules every change follows. Index in `agent-os/standards/index.md`.
- `agent-os/specs/` — one folder per spec.
- `agent-os/product/decisions.md` — the decision log.

## Workflow
`/shape-spec` → `/write-spec` → `/create-tasks` → `/implement-tasks`

## Rules
- Design decisions belong to the user. Propose options with a recommendation, then ask.
- Every decision is recorded in `agent-os/product/decisions.md`.
- Never commit or push without explicit approval.
- Prioritization is part of the evaluation: choosing what NOT to build matters as much as what we build.
