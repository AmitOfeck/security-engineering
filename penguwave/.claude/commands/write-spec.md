$ARGUMENTS

# Write a spec

Goal: turn a shaped feature into a precise, reviewable spec.

1. Find the spec folder (from the arguments, or the most recent folder in `agent-os/specs/`). Read its `shape.md`, the product docs, and the standards listed in `agent-os/standards/index.md`.
2. Write `spec.md` in that folder with these sections:
   - **Goal** — one paragraph.
   - **Requirements traced** — each requirement ID and how this spec satisfies it.
   - **Design** — components, data flow, data model, API shapes. Only what is needed.
   - **Security** — a table of threat → mitigation → where it is enforced.
   - **Acceptance criteria** — numbered, testable statements, including negative cases (e.g. "a non-admin gets 403 on DELETE /api/users/:id").
   - **Out of scope** — what we deliberately do not build.
3. Keep it short. If a section grows past a screen, the spec is too big: propose splitting it.
4. Show the user the spec and ask for approval before moving on.

Do not write code.
