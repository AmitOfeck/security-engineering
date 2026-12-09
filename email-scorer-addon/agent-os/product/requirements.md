# Requirements

Source of truth for what must be delivered, taken from the assignment document (received by email, not in the repo). IDs are used by specs to trace coverage.

## General (assignment guidelines, apply to both parts)
- **G-1** Read carefully, plan before you code, and document your decisions.
- **G-2** Keep the solution clear and focused. Avoid over-engineering.
- **G-3** Thinking, reasoning and approach are evaluated, not just the final output.
- **G-4** Understandable to a software engineer who is not a security specialist.
- **G-5** Documenting decisions and assumptions is appreciated (`agent-os/product/decisions.md`).
- **G-6** Online resources and AI tools are allowed.
- **G-7** Time limit: one week from receiving the assignment.
- **G-8** Submission: one repository link containing all deliverables for both parts.

## Core (required)
- **R-1** Analyze the currently opened email.
- **R-2** Produce a maliciousness score.
- **R-3** Produce a clear verdict.
- **R-4** Explain the contributing signals.
- **R-5** We decide which capabilities to implement and which to omit; prioritization, design decisions and trade-offs are evaluated. It does not need to be production-ready.

## Guidance from the assignment
- **R-6** Consider the signals that distinguish a legitimate email from a malicious one: what data is available in the email itself, what can be learned from external sources, and how to combine signals into a meaningful result.

## Areas worth exploring ("include, but are not limited to")
The list is open: we may choose from it, or add other capabilities.
- **X-1** Analyze content, headers, metadata, and attachments.
- **X-2** Enrich with external reputation or intelligence data.
- **X-3** A risk score with a clear verdict and an explanation of contributing signals (overlaps R-2 to R-4).
- **X-4** User controls such as personal blocklists or configuration options.
- **X-5** Scan history for context.

## Technical constraints
- **T-1** Built with Google Workspace APIs (Apps Script or the card-based add-on framework).
- **T-2** A backend service is allowed if needed.
- **T-3** Focus on security awareness and clean design.

## Deliverables
- **DL-1** Source code.
- **DL-2** A short README describing: architecture, APIs used, implemented features, known limitations.

Recommended (not required): install/run instructions and screenshots, so a reviewer can see it working without installing.

## Decisions that were open at the start
All settled and recorded in `agent-os/product/decisions.md`.
- **O1** Which signals to implement, and why those. **Decided:** D-1, D-2, D-3, revised by D-9 to D-11.
- **O2** Scoring model: how signals combine into a score and verdict thresholds. **Decided:** D-4 to D-8, updated by D-12, D-27 and D-60; checked against samples in spec 5 (D-59 to D-62).
- **O3** External enrichment: which service(s), how API keys are protected, and the privacy cost of sending email data out. **Decided:** D-9, D-10, D-13; the AI provider changed to Gemini in D-58.
- **O4** Backend service or Apps Script only. **Decided:** D-14.
- **O5** Which of X-4 and X-5 to build, and where that data is stored. **Decided:** D-15.
- **O6** OAuth scopes requested (informed by the feasibility spike). **Decided:** D-16; the outbound allowlist is final after D-42 and D-56.
