# Add-on code standard

Applies to all code under `src/` and `test/`. Background: D-17, D-19, D-28, D-29.

## Layout
- `src/core/` is pure TypeScript: no `GmailApp`, `CardService`, `Logger`, `console` or other Apps Script globals. Everything that decides a score or shapes card text lives here.
- `src/gmail/adapter.ts` is the only file that calls `GmailApp`. It returns a plain `MessageInput` and contains no analysis.
- `src/card/render.ts` is the only file that calls `CardService`. It maps a view-model to widgets one to one and contains no decisions, no string building from email data, and no escaping (the view-model already did it).
- `src/net/adapter.ts` is the only file that calls `UrlFetchApp` and `CacheService`; the URLhaus key comes from `src/storage/`. Request building and response parsing live in `src/core/lookup/` as pure functions; the adapter passes the network, cache, key and clock in. Responses are untrusted: status, size, JSON shape and dates are checked before use (D-46).
- `src/net/ai.ts` is the only file that calls the Anthropic API. Request building, response parsing and quote checks live in `src/core/ai/` as pure functions. The key is read only in `src/storage/` and never logged or shown. AI output reaches the card only as a fixed label plus a quote that was found in the sent text (D-52).
- `src/main.ts` holds the trigger entry points and the top-level error handling. `build.mjs` adds the global stubs.
- No abstraction without a second use. Later specs add a category or a screen; they do not need a plugin system now.

## Signals and findings
- A signal is a function `(ctx: Context) => { findings, info }` (`src/core/context.ts`). The message is parsed once into the context. A signal never throws on odd input; it returns no finding instead. `info` holds 0-point notes such as "Gmail verified".
- A finding has: category, rule id, points, a reason template id, raw evidence, and a source label. Strong or weak is decided in one place in scoring, never in a signal.
- Reason text is a fixed template. Email data appears only as evidence.

## Card output
- Every value that came from the email goes through `displayText()` in `src/core/view/text.ts`. It works in a fixed order:
  1. truncate;
  2. make bidi and zero-width characters visible;
  3. escape `& < > " '`.
- Domains and URLs shown as evidence are defanged.
- No email-derived value is ever used in `setOpenLink`, `setOnClickAction` or any other action.
- The card stays under 100 widgets. Lists from the email are capped, with "and N more".

## Errors
- Each trigger entry point catches every exception and returns the error card "Could not analyze this email". It never returns a score after an error.
- The log line is a stage name and the error's `name` only. Never log message content, addresses, subjects or the error message, because it may quote content.

## Tests and fixtures
- Vitest. Tests sit next to what they test in `test/`, and are written together with the code.
- Every acceptance criterion has a test, including the negative case.
- Fixtures are crafted `.eml` files in `test/fixtures/`, starting with an `X-Fixture-Note:` header that says what they test and that they are crafted.
- Fixtures use reserved names (`example.com`, `*.test`, RFC 5737 IPs) or the brand domain under test.
- Never commit real mail, public corpus samples, or screenshots of a real inbox.
- `npm run check` (lint, type-check, tests, build) passes before every commit.
