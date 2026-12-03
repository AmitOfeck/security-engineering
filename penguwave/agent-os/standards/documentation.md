# Documentation Standard

The audience is a software engineer who is not a security specialist.

## Writing
- Plain language. Define a security term the first time it appears.
- Lead with the conclusion, then the reasoning.
- Be honest about limitations and what was intentionally left out.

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
- State prerequisites and versions up front.
- Explain how to verify the system works, including at least one security check.
