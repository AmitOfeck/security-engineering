$ARGUMENTS

# Implement tasks

Goal: implement approved tasks one at a time, following the standards.

1. Read `tasks.md` and `spec.md` in the spec folder (from the arguments, or the most recent folder in `agent-os/specs/`), and every standard in `agent-os/standards/`.
2. Pick the next unchecked task (or the ones named in the arguments).
3. For each task:
   - Implement the smallest change that satisfies it.
   - Run its **Verify** step and report the actual result.
   - Mark it `- [x]` in `tasks.md`.
   - Propose a commit message following `agent-os/standards/git-and-commits.md`. Do not commit until the user approves.
4. If you hit a decision the spec did not cover, stop and ask the user. Record the answer in `agent-os/product/decisions.md`.
5. When all tasks are done, check every acceptance criterion in `spec.md` and report which pass, which fail, and what was not verified.

Do not read or modify anything outside this project folder.
