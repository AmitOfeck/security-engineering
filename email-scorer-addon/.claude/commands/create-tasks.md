$ARGUMENTS

# Create tasks

Goal: break an approved spec into small, ordered tasks.

1. Read `spec.md` in the spec folder (from the arguments, or the most recent folder in `agent-os/specs/`).
2. Write `tasks.md` in the same folder:
   - Group tasks by area (e.g. data, API, frontend, docs).
   - Each task is small enough to be one commit and names the acceptance criteria it satisfies.
   - Each task has a **Verify** line: the command or manual check that proves it works.
   - Security fixes are separate tasks, so each gets its own commit.
   - Order tasks so the system stays runnable after each one.
   - Use checkboxes: `- [ ] T1: ...`
3. Show the user the task list and ask for approval.

Do not write code.
