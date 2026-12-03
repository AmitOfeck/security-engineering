# Requirements

Source of truth for what must be delivered, taken from the assignment document. IDs are used by specs to trace coverage.

## Core (required)
- **R-1** Analyze the currently opened email.
- **R-2** Produce a maliciousness score.
- **R-3** Produce a clear verdict.
- **R-4** Explain the contributing signals.

## Areas to choose from (not all required)
The assignment says we decide what to implement and what to omit; prioritization is evaluated.
- **X-1** Analyze content, headers, metadata, and attachments.
- **X-2** Enrich with external reputation or intelligence data.
- **X-3** User controls such as personal blocklists or configuration options.
- **X-4** Scan history for context.

## Technical constraints
- **T-1** Built with Google Workspace APIs (Apps Script or the card-based add-on framework).
- **T-2** A backend service is allowed if needed.
- **T-3** Focus on security awareness and clean design.

## Deliverables
- **D-1** Source code.
- **D-2** A short README describing: architecture, APIs used, implemented features, known limitations.

Recommended (not required): install/run instructions and screenshots, so a reviewer can see it working without installing.

## Open decisions
To be settled in `/shape-spec` and recorded in `docs/decisions.md`.
- **O1** Which signals to implement, and why those.
- **O2** Scoring model: how signals combine into a score and verdict thresholds.
- **O3** External enrichment: which service(s), how API keys are protected, and the privacy cost of sending email data out.
- **O4** Backend service or Apps Script only.
- **O5** Which of X-3 and X-4 to build, and where that data is stored.
- **O6** OAuth scopes requested.
