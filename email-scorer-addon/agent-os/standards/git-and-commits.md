# Git and Commits Standard

Reviewers read the commit history. It should tell the story of the work.

- One logical change per commit. A fix for a security issue is its own commit.
- Message format: `<type>: <what changed>` in the imperative, under 72 characters.
  Types: `feat`, `fix`, `security`, `refactor`, `docs`, `test`, `chore`.
  Example: `security: render event descriptions as text to prevent stored XSS`
- The body (optional) explains why, not how.
- Never commit secrets, local databases, build output, or `.env` files.
- Never commit or push without the user's explicit approval.
