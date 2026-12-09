# Documentation Standard

The audience is a software engineer who is not a security specialist.

## Writing
- Write for a junior engineer: someone who knows how to code but has never set up this project and is not a security specialist (D-149). If they would have to ask "what does that mean?" or "what do I type?", the text is not done.
- Short sentences, one idea each. Common words over jargon. Steps are numbered and each step is one action.
- Plain language. Define a security term the first time it appears, in one sentence, before using it.
- Show, then explain: the exact command or setting first, then one line on why.
- Lead with the conclusion, then the reasoning.
- Be honest about limitations and what was intentionally left out.
- Reviewer documents (`README.md`, `docs/`) hold no interview or preparation notes; they read as project documentation (D-153).

## Decision log (`agent-os/product/decisions.md`)
Every non-trivial decision gets an entry. Decisions are made by the user; the agent proposes options and records the outcome.

```markdown
## D-<n>: <short title>
- **Decision:** what we chose
- **Why:** the requirement or threat that drove it
- **Alternatives:** what we considered and rejected, and why
- **Trade-off:** what we gave up
```

## README
- Instructions must be copy-pasteable and tested on a clean checkout.
- Every security claim names the file or test that proves it; nothing is described that the code does not do (D-147).
- State prerequisites and versions up front.
- Explain how to verify the system works, including at least one security check.
