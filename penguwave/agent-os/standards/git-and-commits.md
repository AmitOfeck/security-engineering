# Git and Commits Standard

Reviewers read the commit history. It should tell the story of the work.

- At least one commit per task group in a spec's `tasks.md`, more if a group would be too large to review in one commit (D-59). Each commit is one coherent step and leaves build, lint and tests passing.
- A fix for a specific security issue is its own commit.
- Message format: `<type>: <what changed>` in the imperative, under 72 characters.
  Types: `feat`, `fix`, `security`, `refactor`, `docs`, `test`, `chore`.
  Example: `security: render event descriptions as text to prevent stored XSS`
- The body explains why, not how. A task-group commit lists the tasks it covers.
- Never commit secrets, local databases, build output, or `.env` files.
- Never commit or push without the user's explicit approval.
