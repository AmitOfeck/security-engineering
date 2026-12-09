# Email Scorer: a Gmail add-on that explains how suspicious an email is

Open an email in Gmail, click the add-on, and you get a **score** from 0 to 100, a **verdict** ("No strong indicators", "Suspicious" or "Likely malicious"), and the **reasons**: each with its points, the evidence from the email, and where it came from (Gmail, a built-in check, an outside lookup, or the optional AI). It runs inside Gmail on Google Apps Script, with no backend, and reads only the message you opened.

<!-- Screenshots: crafted test mail in a test account, English Gmail UI, AI analysis on. -->
| A crafted phishing mail (top of the card) | The same card, further down | A normal crafted mail | Settings |
|---|---|---|---|
| ![Likely malicious card: score and reasons](docs/screenshots/high-risk-top.png) | ![Likely malicious card: what to do, what was not checked](docs/screenshots/high-risk-bottom.png) | ![No strong indicators card](docs/screenshots/clean.png) | ![Settings screen](docs/screenshots/settings.png) |

**Key trade-offs**
- **No "Safe" verdict.** These checks cannot prove an email harmless, so the best result is "No strong indicators".
- **Passes never subtract.** An attacker who owns their domain passes SPF, DKIM and DMARC, so a pass must not lower the score.
- **Gmail's own authentication result is the truth** about the sender. The add-on reads only the header Gmail wrote, never one the sender could forge.
- **No backend, narrow access.** Apps Script only, and the "current message" scope: no access to the rest of the mailbox.
- **The AI may only quote; code decides.** The attacker writes the email the model reads, so AI findings are weak, capped and checked word for word.

## Architecture

```mermaid
flowchart LR
  G[Gmail: open message] --> A[gmail/adapter.ts<br/>reads this message only]
  A --> N[net/: RDAP + URLhaus<br/>Gemini if switched on]
  A --> C[core/: checks → score → verdict]
  N --> C
  S[storage/: your lists, history] --> C
  C --> R[card/: CardService card]
```

- **`src/core/` is pure TypeScript** with no Google APIs. It parses the message once, runs one function per check, scores, and builds a view in which every value from the email is truncated, escaped and defanged (written so it cannot be clicked, like `paypal[.]com`). Tests run it in Node on crafted `.eml` files.
- **Thin adapters** are the only code that touches Google (`gmail/`, `net/`, `storage/`, `card/`). Lint rules enforce the split.
- **Failure is visible.** An error shows "Could not analyze this email", and a failed lookup shows "unavailable", never a silent 0. Logs hold the stage and error type only, never email content.
- esbuild bundles everything into one file, `dist/Code.js` (394 KB), which clasp uploads to Apps Script.

## APIs, scopes and data sent

| API or service | Used for |
|---|---|
| **CardService**, Gmail add-on framework | The side-panel cards and Settings (30 s per run) |
| **GmailApp**, current message only | From, Reply-To, subject, HTML body, attachment names and types. The raw message is loaded once with `getRawContent()` (attachments included) to read the headers. Attachment contents are never parsed or sent. |
| **UrlFetchApp** | One batch per email for RDAP and URLhaus, and one Gemini call when AI is on. Redirects off. |
| **PropertiesService**, **CacheService**, **LockService** | Your lists, history and AI switch; API keys; a per-user cache (6 h RDAP, 1 h URLhaus, 6 h AI) |
| **RDAP** (the registries' own servers) | When a domain was registered. Free, no key. 34 domain endings mapped. |
| **URLhaus** (abuse.ch) | Is a domain a known malware site. Needs a free key. |
| **Gemini API** (`gemini-3.5-flash-lite`), optional | Find and quote requests and pressure in the text. Off by default. |

Four scopes (`appsscript.json`): `gmail.addons.execute`, `gmail.addons.current.message.readonly`, `script.external_request` (the manifest's `urlFetchWhitelist` allows only RDAP, URLhaus and Gemini, and a test checks it), and `script.storage`.

**What leaves Google's mail servers, and to whom:**
- **RDAP registries and abuse.ch** get the registrable domain (for example `example.com`) of the sender and of up to 8 link domains. Never full links, addresses, subject, body or attachments. Your own domain, free mail, the listed brands, click-trackers and big shared platforms are skipped.
- **Gemini**, only with AI analysis on, gets the visible body text, at most 6,000 characters, with email addresses, link paths, codes and long numbers masked. Never headers, hidden text or attachments. The key goes in a header, not the URL.
- The card lists every domain that was sent and how many characters went to the AI. The add-on never opens the links in the email.

## Features, by assignment area

| Assignment area | What was built |
|---|---|
| Content, headers, metadata, attachments | Sender authentication (Gmail's SPF, DKIM and DMARC result), impersonation (a brand name on an unrelated address, lookalikes like `paypa1.com`), Reply-To mismatch, deceptive links, risky attachment names and types (`invoice.pdf.html`, HTML, SVG, macros), hidden text, requests and pressure in the wording |
| External reputation and intelligence | Domain age (RDAP, under 30 days), URLhaus, and the optional Gemini reading |
| Score, verdict, explanation | 0 to 100, three verdicts, the top 8 reasons with points and evidence, the rule that set the verdict, what to do next, and what was *not* checked |
| User controls | Blocklist (+70, strong), trusted senders (honored only when Gmail verified them), AI switch (off by default). Up to 50 entries per list. |
| Scan history | The last 20 scans (time, sender domain, score, verdict only), viewable and clearable, and a hint when a sender's domain is not in it |

Each check is explained in plain language in [docs/how-detection-works.md](docs/how-detection-works.md).

## How the score works

1. Each check adds points for what it found, up to a cap per category (authentication 40, impersonation 40, Reply-To 30, links 30, attachments 35, hidden text 30, wording 25, domain age 20, URLhaus 35, blocklist 70). The total is capped at 100.
2. A finding worth 25 points or more is **strong**. Wording, domain age and AI findings are always weak.
3. The total sets the verdict: 0 to 29 "No strong indicators", 30 to 69 "Suspicious", 70 and above "Likely malicious".
4. Three overrides, named on the card: two strong findings in different categories → "Likely malicious"; one strong finding → at least "Suspicious"; no strong finding → at most "Suspicious".

**Example.** "PayPal Support" `<service@paypal.com>`, Gmail says `dmarc=fail` (policy none) with SPF and DKIM not passing, Reply-To on a Gmail address, a link whose text shows `paypal.com` but goes to `203.0.113.5`, and "verify your password within 24 hours": DMARC fail 25 (strong) + PayPal not verified 35 (strong) + Reply-To 15 + raw-IP and mismatched link 30 (strong) + password and deadline 15 = 120, capped at **100, "Likely malicious"**.

The weights are informed estimates checked against samples, not fitted by a model. Results: [docs/calibration.md](docs/calibration.md).

## Known limitations

- **Spam folder:** Gmail does not run add-ons there.
- **Filtering gateways:** if mail passes another filter before Gmail, the top authentication header may not be Gmail's, and the card says "Could not verify sender".
- **Hacked real accounts** pass authentication and impersonate nobody. For a **trusted sender**, the deceptive-link, wording and AI checks are skipped, but the link domains are still looked up (domain age, URLhaus) and attachments and hidden text are still checked.
- **Attachments:** only names and types. Links and macros inside files are not seen. QR codes in images are not read.
- **Hidden text** is found only in inline styles, not in `<style>` blocks or stylesheets.
- **Coverage:** 12 global brands plus your own domain; English wording rules. Calibration recall was 11% on real phishing as received (45% with a simulated Gmail header); regional brands and other languages were the main misses.
- **URLhaus** needs a key and lists malware sites, not most phishing pages. No phishing-URL reputation feed (Safe Browsing / Web Risk would be the first addition).
- **Domain age** is unavailable for endings without RDAP (`.io`, `.co`, `.de`, `.il` and others). Only 8 domains per email are looked up.
- **Timeouts not observed live:** the 5 s lookup timeout and the 10 s AI timeout are covered by unit tests only. Neither was seen firing on Apps Script.
- **The free Gemini tier** may use what it receives, so AI analysis is for crafted test mail only. It is sometimes slow or overloaded.
- **Very large messages:** only the first 1,000,000 characters of HTML are checked.
- **Mobile:** checked only in Gmail on the web.

Assumptions, what was left out on purpose (VirusTotal, Spamhaus, a backend, opening links) and the production path: [docs/design-choices.md](docs/design-choices.md).

## Install, test and deploy

You need **Node 22.23.4** (from `.nvmrc`; at least 22.12) and npm. `.npmrc` sets `engine-strict`, so an older Node stops at `npm ci` with an `EBADENGINE` error. The steps use nvm; with another version manager, switch to 22.23.4 and check `node -v`. From the repository root:

```bash
cd email-scorer-addon
```

```bash
nvm install && nvm use
```

```bash
npm ci
```

```bash
npm run check
```

`npm run check` runs ESLint, `tsc --noEmit`, the 255 Vitest tests and the build. CI (`.github/workflows/addon-ci.yml` at the repository root) runs the same, plus `npm audit`.

Optional: `npm run calibrate -- phish=<folder> legit=<folder>` scores your own local `.eml` files, and `npm run eval` sends the crafted mails in `eval/emails/` to Gemini (put `GEMINI_API_KEY=<key>` in `.env.local` first; it is gitignored).

**Deploy to your own Gmail** (a test deployment):
1. Turn on the Apps Script API at https://script.google.com/home/usersettings.
2. `npx --yes @google/clasp@3.4.1 login`
3. `npm run build`, then `npx --yes @google/clasp@3.4.1 create --type standalone --title "Email Scorer" --rootDir dist`
4. `npm run push`. If clasp prints "Skipping push", run `npx --yes @google/clasp@3.4.1 push --force`.
5. In the Apps Script editor: **Deploy** → **Test deployments** → **Install**. Refresh Gmail, open an email, click the Email Scorer icon in the side panel, and approve the four permissions.
6. Optional, in **Project Settings** → **Script Properties**: `URLHAUS_AUTH_KEY` (free from https://auth.abuse.ch/) and `GEMINI_API_KEY` (from https://aistudio.google.com), then switch **AI analysis** on in Settings. Never put a key in code, git or a screenshot.

**A security check you can run:** send yourself a mail whose link text shows `www.paypal.com` but points to `http://203.0.113.5/`. The card shows a strong deceptive-link finding, and the address is defanged (`hxxp://203[.]0[.]113[.]5`), not clickable.

## Repository layout

- `src/` the add-on, `test/` the tests and crafted `.eml` fixtures, `appsscript.json` the manifest.
- `docs/` the deeper reading: [how detection works](docs/how-detection-works.md), [calibration and AI eval](docs/calibration.md), [design choices](docs/design-choices.md), [glossary](docs/glossary.md), [how this was built](docs/how-this-was-built.md), [independent review](docs/independent-review.md).
- `eval/` the AI eval and calibration scripts, the crafted eval mails and the last results.

These show the process and are not needed to run or grade the add-on:
- `agent-os/` product docs (mission, requirements, research), the **decision log** [agent-os/product/decisions.md](agent-os/product/decisions.md) (every choice with its alternatives), the project standards, and one folder per spec with its tasks and final report.
- [`spikes/scope-test/`](spikes/scope-test/) a throwaway add-on that proved in real Gmail what the narrow scope can read, before the design relied on it.
- `CLAUDE.md` and `.claude/commands/` the instructions and workflow commands for the AI coding agent used to build this (see [how this was built](docs/how-this-was-built.md)).
