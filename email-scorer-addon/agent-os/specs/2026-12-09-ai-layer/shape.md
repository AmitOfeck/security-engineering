# Shape: Add-on spec 4, the bounded AI layer

## Summary
An optional AI step reads the visible text of the open email and reports two closed lists of evidence: what the sender **asks** the reader to do, and what **pressure** the sender applies. Each item carries a verbatim quote. Code then checks every quote against the text that was sent, drops what it cannot find, and turns what is left into at most two weak findings in the existing category `text` (cap 25). The model never outputs a score, a verdict or prose.

The AI layer has two jobs:
- read the reworded requests that keyword rules miss;
- stay safe against the attacker who wrote the email.

It is off by default. When it is on, the card says that cleaned text was sent to the AI provider, and how many characters. The provider is the free Gemini API for test builds (D-58); the shaping below was first done for Anthropic's Claude API, as D-10 named.

## What this spec covers
All ten safeguards of D-10:
1. opt-in;
2. instruction/data separation;
3. structured output;
4. quote verification;
5. capped, weak influence;
6. the keyword rules always run;
7. hidden text removed;
8. masking;
9. fixed card text;
10. secrets, egress and reliability.

It also covers an evaluation set run against the real API, and the docs.

## What it must not cover
- Any change to how the score is computed, beyond adding AI findings to category `text`.
- Other AI providers, a backend, or weight calibration (spec 5).
- A model-reported overall intent. It changes D-10, so it was put to the user, who rejected it on 2026-12-09 (D-51).
- Images, attachments and headers. They are never sent.

## Decisions served
- D-10, this spec's contract.
- D-11: hidden text is removed before sending.
- D-12, category 6: AI findings sit in `text`, capped at 25, always weak.
- D-14: no backend; the key is in Script Properties.
- D-16: `script.external_request` and the outbound allowlist.

## Requirements covered
| ID | How |
|----|-----|
| R-4 | Each AI finding is a fixed reason plus verified quotes, labelled "AI reading (Gemini), quote checked". |
| R-6, X-1 | Content analysis that catches reworded requests. |
| X-4 | The AI switch is a user setting. |
| T-3 | A threat table with a test for each threat; prompt injection is bounded by design, not by prompt wording. |
| G-1, G-5 | D-51 to D-57, the eval table in the report. |

## Research (primary sources, checked 2026-12-09)
- **OWASP Top 10 for LLM Applications 2025:**
  - LLM01 Prompt Injection (https://genai.owasp.org/llmrisk/llm01-prompt-injection/): constrain model behavior, define and validate output formats, segregate and identify external content, least privilege, adversarial testing. *Used:* closed schema, code validation, delimited untrusted content, no tools, the eval's injection set.
  - LLM02 Sensitive Information Disclosure (https://genai.owasp.org/llmrisk/llm022025-sensitive-information-disclosure/): sanitize and redact before data reaches the model, and be transparent with users. *Used:* masking (D-52) and the "sent" line on the card.
  - LLM05 Improper Output Handling (https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/): zero-trust output validation, context-aware encoding. *Used:* strict shape check, quote verification, `displayText`.
- **Anthropic, mitigating jailbreaks and prompt injection** (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks):
  - It treats an inbound email as indirect injection.
  - It recommends stating an untrusted-content policy in the system prompt, saying where the content came from, least privilege, and red-teaming.
  - It also suggests carrying untrusted content in `tool_result` blocks or as JSON-encoded strings. We keep plain text between nonce tags: the quotes must be copied verbatim, and JSON escaping would make the model quote `\"` sequences that never appear in the mail. The bound comes from the schema and the verification, not from the delimiters.
- **Anthropic, structured outputs** (https://platform.claude.com/docs/en/build-with-claude/structured-outputs):
  - Use `output_config.format = {type: "json_schema", schema}`; it is stable on current models.
  - `minLength`, `maxLength` and array limits are not supported (a 400), so the limits are in code.
  - A `refusal` or `max_tokens` stop can break the schema, so the code checks the stop reason.
- **Apps Script** (https://developers.google.com/apps-script/guides/services/quotas, https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app):
  - 20,000 URL fetches a day on a consumer account; 50 MB per response.
  - Add-on executions are limited to 30 s.
  - `UrlFetchApp.fetch` documents a `timeoutSeconds` option (default 360 s); we set 10.
- **Anthropic data retention** (https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data; https://www.anthropic.com/legal/commercial-terms):
  - API inputs and outputs are deleted within 30 days.
  - Content flagged for usage-policy violations is kept up to 2 years.
  - Commercial terms: no training on customer content.
  - Zero data retention exists per organization, through sales.
  - The API data-retention docs page describes the default differently. We cite the Privacy Center (documentation gap 5).
- **Jev (TypeSafe AI)** (https://typesafe.ai, https://docs.typesafe.ai/introduction, https://typesafe.ai/pricing, https://typesafe.ai/legal/privacy-policy):
  - A hosted model that returns only typed values with probabilities, and no text or quotes.
  - Plain HTTPS, so Apps Script could call it.
  - Early access since September 2026; no SOC 2 page found.
  - Compared and rejected in D-51.

## Threats specific to this spec
The table with mitigations, enforcement points and tests is in `spec.md`, section Security.

| # | Threat |
|---|---|
| TH-22 | The email tells the model to ignore its rules or report nothing. |
| TH-23 | The email tells the model to invent findings in legitimate mail (a bounded false positive). |
| TH-24 | Quote forgery: a paraphrase, or text that exists only in hidden content. |
| TH-25 | Exfiltration through the output. |
| TH-26 | Token or one-time-code leakage to the provider. |
| TH-27 | A delimiter or nonce break-out. |
| TH-28 | Oversized or malformed responses. |
| TH-29 | A slow API that eats the time budget. |
| TH-30 | Key exposure through logs, errors or the card. |
| TH-31 | Cost abuse by reopening the same mail. |

## Decisions made
The user authorized the agent to take its own recommendation on each choice and to stop only if a choice contradicts an earlier decision, plus one named question (overall intent).

| D | Choice |
|---|---|
| D-51 | The output shape: D-10's starting schema unchanged; overall intent (rejected by the user) and Jev rejected |
| D-52 | Visible body only, no subject; masks for links, addresses, codes, digit runs; 6,000-character budget |
| D-53 | Quote verification: normalized substring of the sent text, 8 to 200 characters, 5 per list |
| D-54 | Scoring: `ai.request` 10 and `ai.pressure` 5 in category `text`, never strong |
| D-55 | Model and thinking, from measured latency |
| D-56 | The call: raw HTTPS, 10 s, 64 KB cap, per-message cache, failure lines, no fallback |
| D-57 | The switch: per user, off unless exactly "on"; verified trusted senders are not sent |
| D-58 | The provider: the free Gemini API for test builds (user's decision), instead of Claude |

## Documentation gaps found
1. D-10 says "no headers are sent" but D-1 signal 6 reads the subject. Strictly, the subject is a header, so it is not sent (D-52). The user may want to allow it.
2. D-10 names the provider's retention only implicitly. The README now states it.
3. D-12 says AI findings are "added on top up to the cap" but not how many points each one adds. D-54 settles it.
4. D-16 names "the Anthropic endpoint" for the allowlist. Allowlist entries are prefixes ending in `/`, so the entry was `https://api.anthropic.com/v1/`; after D-58 it is `https://generativelanguage.googleapis.com/v1beta/models/`.
5. Anthropic's two retention pages describe the API default differently (Privacy Center: deleted within 30 days; API data-retention docs: "not retained by default" outside covered models). The README cited the Privacy Center, the more conservative of the two. No longer relevant after D-58.

## Provider change: Gemini (D-58)

On 2026-12-09 the user decided against an Anthropic key and asked for a free provider. Research for the switch (Gemini API docs, now served from aistudio.google.com):
- **Endpoint:** `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`. The documented example passes the key as `?key=`; we send it in the `x-goog-api-key` header instead, so it never appears in a URL.
- **Structured output:** `generationConfig.responseMimeType: application/json` with `responseJsonSchema`. `enum`, `additionalProperties` and `maxItems` are supported; `maxLength` is ignored by the server, so the limits stay in code (D-53).
- **Response:** `candidates[].content.parts[].text`, with `thought: true` on thought parts; `finishReason` (`STOP`, `MAX_TOKENS`, `SAFETY` and others); `promptFeedback.blockReason` when the prompt is blocked.
- **Models:** `gemini-3.5-flash-lite` (stable, free tier, thinking "minimal" at the lowest) and `gemini-4-hydrogen` (free tier). `gemini-2.5-flash` is no longer offered.
- **Data use (https://ai.google.dev/gemini-api/terms):** on unpaid services Google uses submitted content to improve its products, and "human reviewers may read, annotate, and process your API input and output"; the terms say not to send sensitive or personal information. Paid services (a Cloud project with billing) do not use prompts to improve products. EEA, Swiss and UK users require paid services.
- **Documentation gap 6:** the generateContent reference describes `responseJsonSchema` only as "an internal detail", and does not show the `x-goog-api-key` header for this method. Both are checked by the eval run against the real API.
