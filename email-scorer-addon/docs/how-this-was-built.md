# How this was built


- **Spec workflow.** The add-on was built in five specs (core checks, outside lookups, user controls, AI layer, calibration and delivery). Each spec was shaped, written, split into tasks, implemented, code-reviewed, checked in Gmail, and closed with a report. The reports are in [`agent-os/specs/`](../agent-os/specs/); the project rules are in [`agent-os/standards/`](../agent-os/standards/).
- **Decision log.** Every choice with real alternatives has an entry: what we chose, why, what we rejected, and what we gave up ([decisions.md](../agent-os/product/decisions.md), D-1 to D-62). Choosing what *not* to build is in there too.
- **Independent review.** A separate AI agent designed the same assignment without seeing our work. Comparing the two changed our allowlist so it never silences attachments or hidden text (D-50), brought the DMARC citations up to RFC 9989, and made calibration a deliverable. Details: [independent-review.md](independent-review.md).
- **Spike before building.** [`spikes/scope-test/`](../spikes/scope-test/) is a throwaway add-on that checked, in a real Gmail account, what the narrow current-message scope can and cannot read, before the design relied on it.
- **AI tools** were used for research, code and tests, as the assignment allows. Every platform claim was checked against the primary documentation or in Gmail itself, and each report lists what was not verified.
