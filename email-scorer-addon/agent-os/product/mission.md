# Mission

A Gmail add-on that, when a user opens an email, shows a maliciousness score, a clear verdict, and the signals that contributed to it.

## Who reads the result
A reviewer who is a software engineer but not necessarily a security specialist. They evaluate prioritization, design decisions, trade-offs, and security awareness. The solution does not need to be production-ready.

## Principles
1. Everything in an email is attacker-controlled. Prefer signals that are hard to forge, and contradictions between signals.
2. Explainable over clever: every point in the score maps to a signal the user can read.
3. The add-on must not create new risk: least-privilege scopes, no secrets in code, never open or fetch links from the email.
4. Build a few signals well rather than many signals poorly.

## Out of scope
- Production hardening and Marketplace publishing.
- Any capability not chosen in a spec. Unchosen capabilities are listed as known limitations.
