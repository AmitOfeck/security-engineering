# Roadmap

The add-on was built in five specs, in this order. All five are built. Each spec has its own folder in `agent-os/specs/`.

| # | Spec | Decisions | Adds |
|---|------|-----------|------|
| 1 | Foundation and core analysis | D-1 to D-8, D-11, D-12, D-17 to D-31 | Project setup and the seven local checks. Also the scoring engine, the card, and the homepage. Only the two narrow Gmail scopes. |
| 2 | External enrichment | D-9, D-13, D-42 to D-48 | Domain age through RDAP and the URLhaus reputation lookup. Adds `script.external_request` and `urlFetchWhitelist`. Built (`specs/2026-12-09-external-enrichment/`). |
| 3 | User controls | D-15, D-36 to D-41 | Blocklist, allowlist, scan history, and the settings screen. Adds `script.storage`. Built: `specs/2026-12-09-user-controls/`. |
| 4 | AI layer | D-10, D-51 to D-58 | Bounded evidence extraction with checked quotes, opt-in per user. Its on/off switch lives in spec 3's settings screen. Uses the free Gemini API for test builds (D-58). Adds `https://generativelanguage.googleapis.com/v1beta/models/` to `urlFetchWhitelist`. Built: `specs/2026-12-09-ai-layer/`. |
| 5 | Calibration and delivery | D-8, D-12, D-59 to D-62 | False-positive fix, calibration on public samples (local only), the end-to-end Gmail check, the final README and the independent-review mapping. Built: `specs/2026-12-09-calibration-delivery/`. |

User controls come before the AI layer on purpose: they are named in the assignment, and the AI layer is the most complex part.
