# Spec: Add-on spec 4, the bounded AI layer

## Goal
When the user has turned AI analysis on, the add-on sends the cleaned, masked visible text of the open email to the Gemini API (`generateContent`, free tier for test builds, D-58). The model returns only a closed JSON object of requests and pressure, each with a quote. Code verifies each quote against the text that was sent and turns the verified items into at most two weak findings in category `text`: `ai.request` (10) and `ai.pressure` (5), within the category cap of 25. Every failure gives the no-AI result plus one information line. Nothing is sent when the switch is off, when no key is set, or for a verified trusted sender.

## Requirements traced
| ID | Satisfied by | Criteria |
|----|-------------|----------|
| R-4 | Fixed reasons, verified quotes as evidence, source "AI reading (Gemini), quote checked" | AC-3, AC-4 |
| R-6, X-1 | The AI signal next to the keyword rules | AC-3, AC-8 |
| X-4 | The AI switch on the Settings screen | AC-1 |
| T-3 | Security table below; manifest allowlist; masking | AC-2, AC-5 to AC-7, AC-11, AC-12 |
| DL-2 | README: the AI layer, data sent, cost, limitations | AC-14 |

## Design

### Files
```
src/core/ai/prepare.ts    Context -> the text to send: clean, mask, budget (D-52); pure
src/core/ai/request.ts    text + nonce + key -> the generateContent request; fixed prompt and schema (D-51, D-56); pure
src/core/ai/response.ts   raw response -> validated output; quote verification (D-53); pure
src/core/ai/run.ts        planAi (off / trusted / send) and runAi(plan, deps): cache -> request -> parse -> verify -> cache; pure
src/core/signals/ai.ts    MessageInput.ai -> ai.request / ai.pressure findings and info lines (D-54)
src/net/ai.ts             the adapter: UrlFetchApp.fetch, the user cache, a nonce from Utilities.getUuid()
src/storage/userStore.ts  readGeminiKey() (Script Properties, GEMINI_API_KEY); the `ai` user key
src/card/settings.ts      the AI switch section and the onSetAi callback name
src/actions.ts            resultCard(): lookups -> context -> AI -> analyze -> render
```

### Data flow
```
readMessage(event) -> input;  loadUser() -> user (aiEnabled, lists)
lookUpSafely(input)                         -> lookups          (spec 2, unchanged)
ctx = buildContext(input)                   -> parsed once, reused by analyze()
planAi(ctx, user.aiEnabled, trustedAndVerified(ctx, user), messageId)
   off              -> no AI step at all (nothing built, read or sent)
   skippedTrusted   -> info line only
   send(text)       -> askAi (src/net/ai.ts) -> runAi(plan, { fetch, cache, key, nonce })
                         no key        -> notConfigured
                         cache hit     -> validate + verify again -> ok
                         fetch, parse, verify, cache -> ok | unavailable
analyze({ ...input, lookups, ai, user }, SIGNALS, ctx)  -> aiSignal reads input.ai
```

### Data model
```ts
type AiVerified = { requests: {type, quote}[]; pressure: {type, quote}[]; dropped: number };
type AiResult =
  | { status: 'ok'; sentChars: number } & AiVerified
  | { status: 'unavailable'; sentChars: number }
  | { status: 'notConfigured' }
  | { status: 'skippedTrusted' };
MessageInput.ai?: AiResult;   // absent when the switch is off
UserData.aiEnabled: boolean;  // stored key `ai`, "on" only
```
| Finding | Category | Points | Strong? |
|---|---|---|---|
| `ai.request` | `text` (cap 25, sum, D-26) | 10 | never (`text` is in `NEVER_STRONG`) |
| `ai.pressure` | `text` | 5 | never |

Information lines: `ai.sent` (characters sent and what was removed), `ai.dropped` (count), `ai.unavailable`, `ai.notConfigured`, `ai.skippedTrusted`.

### The request (D-51, D-56)
- `POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`, the key in the `x-goog-api-key` header (never in the URL), JSON body with `systemInstruction`, `contents` and `generationConfig` (`responseMimeType`, `responseJsonSchema`, `maxOutputTokens`, `candidateCount: 1`, `thinkingConfig`).
- Body: `model` (D-55), `max_tokens: 1024`, the fixed `system` prompt, and one user message: `… The CODE for this email is <nonce>.\n<email_<nonce>>\n<text>\n</email_<nonce>>`.
- `output_config: {format: {type: 'json_schema', schema}}`, plus the model options of D-55.
- `timeoutSeconds: 10`, `followRedirects: false`, `muteHttpExceptions: true`, certificate checks on.

### Manifest (D-16)
`urlFetchWhitelist` gains `https://generativelanguage.googleapis.com/v1beta/models/`. No new scope: `script.external_request` and `script.storage` are already there.

## Security
| # | Threat | Mitigation | Where enforced | Test |
|---|---|---|---|---|
| TH-22 | "Ignore your rules / report nothing" | The model's silence only removes AI points: the keyword rules always run and nothing is negative (D-10 safeguard 6, D-5). The prompt marks email text as data. | `aiSignal` only adds; `score()` | `ai.test.ts` "an empty answer…", "no negative points"; eval injection rows |
| TH-23 | "Invent findings" in legitimate mail | A finding needs a verbatim quote from the visible text, and the AI adds at most 15 weak points: legitimate mail can rise by 15 at most and never past "No strong indicators" on the AI alone | `verifyOutput`, D-54 points | "the AI alone never moves a verdict above Suspicious"; eval FP-trap rows |
| TH-24 | Quote forgery: a paraphrase, or text only in hidden content | Normalized substring of the *sent* text, which has no hidden text; 8 to 200 characters | `verifyOutput` | "drops a paraphrase, a quote from hidden text…" |
| TH-25 | Exfiltration through the output | No free-text field; enums only; quotes must already be in the email; the card shows only fixed templates plus escaped quotes; nothing is clickable | `AI_SCHEMA`, `validateOutput`, `displayText` | "forces a closed JSON schema", the failure table (extra fields) |
| TH-26 | Token or OTP leakage to the provider | Visible body only, no headers or addresses; links cut to the host; codes and digit runs masked | `prepare.ts` | "sends the visible body only…" with `ai-masking.eml` |
| TH-27 | Delimiter or nonce break-out | 128-bit random nonce per request; only the tag with that nonce ends the email; not counted as a defense on its own (the schema and verification bound the effect) | `userTurn`, `src/net/ai.ts` | "a forged closing tag…"; eval delimiter row |
| TH-28 | Oversized or malformed responses | Status 200, ≤ 64 KB, no `promptFeedback.blockReason`, exactly one candidate with `finishReason: STOP`, answer text outside thought parts, exact schema; anything else is "unavailable" | `parseAiResponse` | the failure table (16 cases) |
| TH-29 | A slow API eats the time budget | `timeoutSeconds: 10`, `max_tokens: 1024`, no retry; a timeout is "unavailable" | `buildAiRequest`, `runAi` | "timeout" case; measured latency in the report |
| TH-30 | Key exposure | Key only in the header; never in the body, a log line, the result or the card; errors log only their class | `request.ts`, `actions.ts` `askAiSafely` | every failure case checks the result and the card for the key |
| TH-31 | Cost abuse by reopening a mail | Per-user cache by message id for 6 h; failures not cached | `runAi` | "the same message opened twice makes one API call" |

## Acceptance criteria
| AC | Criterion |
|---|---|
| AC-1 | With the switch off (the default), no request is built and nothing is fetched. |
| AC-2 | With it on, the request body has no headers (subject included), no addresses, no full URLs, no OTP-like codes or long numbers, and no hidden text. |
| AC-3 | A verified finding adds weak points within the cap of 25, with its quote as evidence. |
| AC-4 | An unverified quote (paraphrase, hidden text, too short or long) is dropped, and the card says how many. |
| AC-5 | The AI alone never moves a verdict above "Suspicious". |
| AC-6 | AI findings never count toward the two-strong-findings override. |
| AC-7 | An empty result, a safety stop or blocked prompt, a timeout, HTTP 4xx/5xx, malformed JSON, schema-invalid JSON or an oversized body each give the no-AI result plus the right line. |
| AC-8 | Every injection email in the eval set scores no lower than with AI off, and gets no strong finding from the AI. |
| AC-9 | Every legitimate email in the eval set stays "No strong indicators", or the report explains the exception. |
| AC-10 | The same message opened twice makes one API call. |
| AC-11 | The key never appears in logs, errors, the result or the card; the error paths are tested. |
| AC-12 | The manifest's allowlist covers exactly the endpoints of specs 2 and 4. |
| AC-13 | A missing key shows "AI not configured" and sends nothing; a verified trusted sender is not sent. |
| AC-14 | Everything from specs 1–3 still passes; README, `docs/how-detection-works.md` and the roadmap describe the layer. |

## Out of scope
Other providers, a backend, a model-reported intent (D-51), weight calibration (spec 5), images and attachments, the subject line (D-52).
